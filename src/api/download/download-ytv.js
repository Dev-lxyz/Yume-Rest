/*
 * YouTube Video Downloader
 * Base  : https://p.savenow.to
 * Route : GET /download/ytv
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const BASE_URL = 'https://p.savenow.to'

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
    'Accept': '*/*',
    'Accept-Language': 'en-US,en;q=0.5',
    'Referer': 'https://y2down.cc/',
    'Origin': 'https://y2down.cc',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'cross-site',
    'Priority': 'u=4',
    'Pragma': 'no-cache',
    'Cache-Control': 'no-cache'
  }

  const VIDEO_FORMATS = ['4k', '1440', '1080', '720', '480', '320', '240', '144']

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5
  })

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

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms))
  }

  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  function formatSize(bytes) {
    if (!bytes || isNaN(bytes)) return 'Unknown'
    const sizes = ['B', 'KB', 'MB', 'GB']
    let i = 0
    let val = Number(bytes)
    while (val >= 1024 && i < sizes.length - 1) { val /= 1024; i++ }
    return `${val.toFixed(2)} ${sizes[i]}`
  }

  async function getFileSize(url) {
    try {
      const res = await axios.head(url, {
        timeout: 10000,
        maxRedirects: 5,
        validateStatus: () => true,
        headers: { 'User-Agent': HEADERS['User-Agent'] }
      })
      const len = res.headers['content-length']
      if (len) {
        const bytes = Number(len)
        return { bytes, mb: toMB(bytes), formatted: formatSize(bytes) }
      }
    } catch {}
    return { bytes: null, mb: null, formatted: 'Unknown' }
  }

  async function requestDownload(youtubeUrl, format) {
    const params = {
      copyright: '0',
      format,
      url: youtubeUrl,
      api: 'dfcb6d76f2f6a9894gjkege8a4ab232222'
    }

    const res = await client.get(`${BASE_URL}/ajax/download.php`, {
      params,
      headers: HEADERS
    })

    const data = safeJson(res.data)
    if (!data) return null

    if (data.progress_url) {
      return {
        progress_url: data.progress_url,
        title: data.info?.title || null,
        image: data.info?.image || null
      }
    }
    return null
  }

  async function checkProgress(progressUrl, maxAttempts = 60, delay = 2000) {
    for (let i = 0; i < maxAttempts; i++) {
      try {
        const res = await client.get(progressUrl, { headers: HEADERS })
        const data = safeJson(res.data)
        if (!data) { await sleep(delay); continue }

        const downloadUrl = String(data.download_url || '').trim()
        if (downloadUrl) return { download_url: downloadUrl }

        if (data.error || (data.success === 0 && String(data.text || '').toLowerCase().includes('error'))) {
          throw new Error(data.message || 'Error en progreso')
        }
      } catch {}

      await sleep(delay)
    }
    return null
  }

  async function ytvDownload(youtubeUrl, format) {
    const progressData = await requestDownload(youtubeUrl, format)
    if (!progressData) throw new Error('No se pudo iniciar la descarga')

    const downloadData = await checkProgress(progressData.progress_url)
    if (!downloadData) throw new Error('Timeout: no se pudo obtener URL de descarga')

    const size = await getFileSize(downloadData.download_url)

    return {
      title: progressData.title,
      image: progressData.image,
      format,
      quality: format,
      download_url: downloadData.download_url,
      size: size.bytes,
      size_mb: size.mb,
      size_formatted: size.formatted
    }
  }

  // ============================
  //  GET /download/ytv
  // ============================
  app.get('/download/ytv', async (req, res) => {
    try {
      const { url, quality, format } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url=',
          available_qualities: VIDEO_FORMATS
        })
      }

      const q = String(quality || format || '').toLowerCase().trim()

      // ─── Quality OBLIGATORIA ───
      if (!q) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?quality= (obligatorio para video)',
          available_qualities: VIDEO_FORMATS,
          example: '/download/ytv?url=https://youtu.be/xxx&quality=720'
        })
      }

      if (!VIDEO_FORMATS.includes(q)) {
        return res.json({
          status: false,
          message: `❀ Calidad "${q}" no disponible`,
          available_qualities: VIDEO_FORMATS
        })
      }

      const cacheKey = `ytv::${url}::${q}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await ytvDownload(url, q)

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