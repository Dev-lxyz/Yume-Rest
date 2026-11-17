module.exports = function (app) {
  const axios = require('axios')

  const ENDPOINT = 'https://mediadownloader.web.id/api/download'

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'Content-Type': 'application/json',
    'Referer': 'https://mediadownloader.web.id/',
    'Origin': 'https://mediadownloader.web.id',
    'Sec-Ch-Ua': '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
    'Sec-Ch-Ua-Mobile': '?0',
    'Sec-Ch-Ua-Platform': '"Windows"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    maxRedirects: 5,
    transformResponse: [v => v]
  })

  // ─── Cache 5 min ───
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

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

  // ═══════════════════════════════════════════
  //  SCRAPER
  // ═══════════════════════════════════════════
  async function mediaDownloader(targetUrl) {
    if (!targetUrl) throw new Error('URL target requerida')

    const res = await client.post(ENDPOINT, { url: targetUrl }, { headers: HEADERS })

    if (res.status >= 400) {
      const msg = res.data?.message || res.data?.error || res.statusText || 'Error desconocido'
      throw new Error(`Server Error (${res.status}): ${msg}`)
    }

    const resData = safeJson(res.data)
    if (!resData || !resData.success || !resData.result) {
      throw new Error('Respuesta del servidor vacía o inválida')
    }

    const data = resData.result
    const mediaItems = []

    if (Array.isArray(data.downloads)) {
      for (const dl of data.downloads) {
        mediaItems.push({
          label: dl.label || 'Media',
          url: dl.url,
          quality: dl.quality || 'Default',
          type: dl.type || 'media',
          ext: dl.ext || 'mp4'
        })
      }
    }

    return {
      title: data.title || data.description || 'Sin título',
      platform: data.platform || 'Unknown',
      owner: data.owner || null,
      duration: data.duration || null,
      thumbnail: data.thumbnail || null,
      totalMedia: mediaItems.length,
      medias: mediaItems
    }
  }

  // ============================
  //  GET /download/aio-v4
  // ============================
  app.get('/download/aio', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!/^https?:\/\//i.test(url)) {
        return res.json({
          status: false,
          message: '❀ URL inválida'
        })
      }

      const cached = getCache(url)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          data: cached
        })
      }

      const started = Date.now()
      const data = await mediaDownloader(url)

      setCache(url, data)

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