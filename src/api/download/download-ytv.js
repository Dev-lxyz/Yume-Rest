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
      const { data } = await client.get(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`
      )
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

      const { data: conv } = await client.post(
        'https://hub.convert1s.com/api/download',
        {
          url,
          os: 'macos',
          output: {
            type: 'video',
            format: 'mp4',
            quality
          },
          audio: { bitrate: '320k' }
        },
        { headers, timeout: 20000 }
      )

      if (!conv?.statusUrl) return null

      for (let i = 0; i < 25; i++) {
        await sleep(1500)
        const { data } = await client.get(conv.statusUrl, {
          headers,
          timeout: 15000
        })

        if (data?.status === 'completed' && data?.downloadUrl) {
          return {
            url: data.downloadUrl,
            quality: conv.selectedQuality || quality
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
  //  FUENTE 2: ytmp3.mobi (fallback)
  // ═══════════════════════════════════════════
  async function convertViaYtmp3(videoId, quality) {
    try {
      const cl = axios.create({
        headers: {
          'Origin': 'https://ytmp3.mobi',
          'Referer': 'https://ytmp3.mobi/en8/',
          'User-Agent': UA,
          'Accept': '*/*'
        },
        timeout: 15000,
        validateStatus: () => true
      })

      const { data: init } = await cl.get(
        `https://a.ymcdn.org/api/v1/init?p=y&23=1llum1n471&_=${Date.now()}`
      )
      if (!init?.convertURL) return null

      let { data } = await cl.get(
        `${init.convertURL}&v=${videoId}&f=mp4&_=${Date.now()}`
      )

      let redirects = 0
      while (data?.redirect > 0 && data?.redirectURL && redirects < 10) {
        const res = await cl.get(
          `${data.redirectURL}&v=${videoId}&f=mp4&_=${Date.now()}`
        )
        data = res.data
        redirects++
      }

      if (!data || data.error) return null

      let progress = 0
      let downloadUrl = data.downloadURL

      for (let i = 0; i < 20; i++) {
        await sleep(2000)
        if (!data.progressURL) break

        const { data: status } = await cl.get(
          `${data.progressURL}&_=${Date.now()}`
        )
        progress = status?.progress ?? 0
        downloadUrl = status?.downloadURL || downloadUrl
        if (progress >= 3) break
      }

      if (progress < 3 || !downloadUrl) return null

      return {
        url: downloadUrl.startsWith('//') ? `https:${downloadUrl}` : downloadUrl,
        quality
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
      result = await convertViaYtmp3(id, quality)
      source = 'ytmp3'
    }

    if (!result?.url) return null
    return { ...result, source }
  }

  // ═══════════════════════════════════════════
  //  GET /download/ytv-2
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
        return res.json({
          status: true,
          cached: true,
          data: cached
        })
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
        id,
        title: metadata.title,
        author: metadata.author,
        thumbnail: metadata.thumbnail,
        url: `https://www.youtube.com/watch?v=${id}`,
        format: 'mp4',
        type: 'video',
        quality: download.quality || q,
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
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}