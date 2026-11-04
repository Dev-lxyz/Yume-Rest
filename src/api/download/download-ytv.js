module.exports = function (app) {
  const axios = require('axios')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36'

  // ← Pon tu apikey de NeoXR aquí o en process.env.NEOXR_KEY
  const NEOXR_KEY = process.env.NEOXR_KEY || 'russellxz'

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
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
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
      const { data: raw } = await client.get(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`
      )
      const data = safeJson(raw) || raw
      return {
        title: data.title,
        author: data.author_name || null,
        thumbnail: data.thumbnail_url,
        width: data.width || null,
        height: data.height || null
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
      const conv = safeJson(convRaw) || convRaw

      if (!conv?.statusUrl) return null

      for (let i = 0; i < 25; i++) {
        await sleep(1500)
        const { data: statusRaw } = await client.get(conv.statusUrl, {
          headers, timeout: 15000
        })
        const data = safeJson(statusRaw) || statusRaw

        if (data?.status === 'completed' && data?.downloadUrl) {
          return {
            url: data.downloadUrl,
            quality: conv.selectedQuality || quality,
            filename: data.filename || null,
            size: data.filesize || data.size || null,
            extension: 'mp4'
          }
        }

        if (['failed', 'error'].includes(data?.status)) break
      }
      return null
    } catch {
      return null
    }
  }

  // ═══════════════════════════════════════════
  //  FUENTE 2: NeoXR (misma que usa aio/v3)
  // ═══════════════════════════════════════════
  async function convertViaNeoxr(url, quality) {
    try {
      const { data: raw } = await client.get(
        'https://api.neoxr.eu/api/ytmp4',
        {
          params: { url, quality, apikey: NEOXR_KEY },
          headers: { 'User-Agent': UA, 'Accept': 'application/json' },
          timeout: 45000
        }
      )
      const data = safeJson(raw) || raw

      if (!data?.status || !data?.data?.url) return null

      return {
        url: data.data.url,
        quality: data.data.quality || quality,
        filename: data.data.filename || null,
        size: data.data.size || null,
        extension: data.data.extension || 'mp4',
        raw: data.data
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
      result = await convertViaNeoxr(url, quality)
      source = 'neoxr'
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
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const id = extractVideoId(url)
      if (!id) {
        return res.json({
          status: false,
          message: '❀ URL de YouTube inválida'
        })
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

      // Metadata + descarga en paralelo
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
        platform: 'youtube',
        id,
        title: metadata.title,
        author: metadata.author,
        thumbnail: metadata.thumbnail,
        type: 'video',
        format: 'mp4',
        quality: download.quality || q,
        url: download.url,
        source: download.source,
        raw: {
          filename: download.filename || metadata.title,
          quality: download.quality || q,
          size: download.size || null,
          extension: download.extension || 'mp4',
          url: download.url
        }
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