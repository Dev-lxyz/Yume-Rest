module.exports = function (app) {
  const axios = require('axios')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 10
  })

  // ─── Cache 10 min ───
  const cache = new Map()
  const CACHE_TTL = 10 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }
  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }
  function safeJson(d) {
    if (typeof d === 'string') { try { return JSON.parse(d) } catch { return null } }
    return d
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms))

  // ═══════════════════════════════════════════
  //  HELPERS
  // ═══════════════════════════════════════════
  function extractVideoId(url) {
    const m = String(url).match(
      /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i
    )
    return m ? m[1] : null
  }

  async function fetchMetadata(id) {
    try {
      const { data } = await client.get(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`
      )
      const parsed = safeJson(data)
      return {
        title: parsed?.title || 'YouTube Video',
        author: parsed?.author_name || null,
        thumbnail: parsed?.thumbnail_url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        width: parsed?.width || null,
        height: parsed?.height || null
      }
    } catch {
      return {
        title: 'YouTube Video',
        author: null,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        width: null,
        height: null
      }
    }
  }

  // ═══════════════════════════════════════════
  //  FUENTE 1: convert1s
  // ═══════════════════════════════════════════
  async function convertViaConvert1s(url, quality) {
    try {
      const headers = {
        'Origin': 'https://media.ytmp3.gg',
        'Referer': 'https://media.ytmp3.gg/',
        'User-Agent': UA,
        'Content-Type': 'application/json'
      }

      const { data: convRaw } = await client.post(
        'https://hub.convert1s.com/api/download',
        {
          url,
          os: 'macos',
          output: { type: 'video', format: 'mp4', quality },
          audio: { bitrate: '320k' }
        },
        { headers, timeout: 20000 }
      )
      const conv = safeJson(convRaw)

      if (!conv?.statusUrl) return null

      for (let i = 0; i < 25; i++) {
        await sleep(1500)
        const { data } = await client.get(conv.statusUrl, { headers, timeout: 15000 })
        const j = safeJson(data)

        if (j?.status === 'completed' && j?.downloadUrl) {
          return { url: j.downloadUrl, quality: conv.selectedQuality || quality }
        }
        if (['failed', 'error'].includes(j?.status)) break
      }
      return null
    } catch {
      return null
    }
  }

  // ═══════════════════════════════════════════
  //  FUENTE 2: y2meta (cnv.cx)
  // ═══════════════════════════════════════════
  async function convertViaY2Meta(videoId, quality) {
    try {
      const CNV = 'https://cnv.cx/v2'
      const FRAME = 'https://frame.y2meta-uk.com'

      const http = axios.create({
        headers: {
          'User-Agent': UA,
          'Referer': FRAME + '/',
          'Origin': FRAME
        },
        timeout: 25000,
        validateStatus: () => true
      })

      const qualityNum = String(quality).replace(/p$/i, '') // "720p" -> "720"

      // 1. Pedir key de sesión
      const keyRes = await http.get(`${CNV}/sanity/key?id=${videoId}`)
      const keyData = safeJson(keyRes.data)
      if (!keyData?.key) return null

      // 2. POST al converter
      const payload = new URLSearchParams({
        link: `https://youtu.be/${videoId}`,
        format: 'mp4',
        videoQuality: qualityNum,
        audioBitrate: '128',
        filenameStyle: 'pretty',
        vCodec: 'h264'
      }).toString()

      const convRes = await http.post(`${CNV}/converter`, payload, {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'key': keyData.key
        }
      })
      const data = safeJson(convRes.data)

      if (!data?.url) return null

      return {
        url: data.url,
        quality,
        filename: data.filename || null
      }
    } catch {
      return null
    }
  }

  // ═══════════════════════════════════════════
  //  GET DOWNLOAD URL (con fallback)
  // ═══════════════════════════════════════════
  async function getDownload(url, id, quality) {
    let result = await convertViaConvert1s(url, quality)
    let source = 'convert1s'

    if (!result?.url) {
      result = await convertViaY2Meta(id, quality)
      source = 'y2meta'
    }

    if (!result?.url) return null
    return { ...result, source }
  }

  // ═══════════════════════════════════════════
  //  GET /download/ytv
  // ═══════════════════════════════════════════
  app.get('/download/ytv', async (req, res) => {
    try {
      const { url, quality = '720p' } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const id = extractVideoId(url)
      if (!id) {
        return res.json({ status: false, message: '❀ URL de YouTube inválida' })
      }

      const q = String(quality).toLowerCase().replace(/p$/, '') + 'p'
      const validQualities = ['360p', '480p', '720p', '1080p', '1440p', '2160p']

      if (!validQualities.includes(q)) {
        return res.json({
          status: false,
          message: `❀ Calidad "${quality}" no válida`,
          available_qualities: validQualities
        })
      }

      const cacheKey = `${id}::${q}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()

      const [metadata, download] = await Promise.all([
        fetchMetadata(id),
        getDownload(url, id, q)
      ])

      if (!download?.url) {
        return res.json({
          status: false,
          message: 'No se pudo obtener el link de descarga de ningún servidor',
          time_ms: Date.now() - started
        })
      }

      const data = {
        id,
        title: metadata.title,
        author: metadata.author,
        thumbnail: metadata.thumbnail,
        url: `https://www.youtube.com/watch?v=${id}`,
        format: 'mp4',
        type: 'video',
        quality: download.quality || q,
        filename: download.filename || null,
        download_url: download.url,
        source: download.source
      }

      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}