/*
 * ytmp3
 * Base  : https://id.ytmp3.mobi/mp3
 * Route : GET /download/ytmp3-mobi
 *
 * Creator: IzzXd
 * Saluran: https://whatsapp.com/channel/0029VbCv97v9Bb5tC5cZFl0K
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const BASE_URL = 'https://id.ytmp3.mobi/mp3/'
  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5,
    headers: {
      'User-Agent': USER_AGENT,
      'Referer': BASE_URL,
      'Origin': 'https://id.ytmp3.mobi'
    }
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

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  function extractVideoId(urlOrId) {
    if (!urlOrId) return null
    const str = String(urlOrId).trim()
    if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str

    const match = str.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|shorts\/|watch\?.+&v=))([\w-]{11})/)
    if (match && match[1]) return match[1]
    return null
  }

  async function initSession() {
    const initUrl = `https://a.ymcdn.org/api/v1/init?p=y&23=1llum1n471&_=${Math.random()}`
    const res = await client.get(initUrl)
    const data = safeJson(res.data)
    if (!data || data.error !== 0 || !data.convertURL) {
      throw new Error((data && data.message) || 'Inisialisasi API ytmp3 gagal')
    }
    return data.convertURL
  }

  async function convertVideo(convertUrl, videoId, format = 'mp3') {
    const targetUrl = `${convertUrl}&v=${encodeURIComponent(videoId)}&f=${encodeURIComponent(format)}&_=${Math.random()}`
    const res = await client.get(targetUrl)
    const data = safeJson(res.data)
    if (!data) throw new Error('Respon konversi kosong')

    if (data.error && data.error !== 0) {
      throw new Error(data.message || `Error konversi code: ${data.error}`)
    }

    if (data.redirect === 1 && data.redirectURL) {
      return convertVideo(data.redirectURL, videoId, format)
    }

    return data
  }

  async function pollProgress(progressUrl) {
    const maxAttempts = 40
    let lastData = null

    for (let i = 0; i < maxAttempts; i++) {
      await sleep(1500)
      try {
        const res = await client.get(progressUrl)
        const data = safeJson(res.data)
        lastData = data

        if (data && data.error && data.error !== 0) {
          throw new Error(data.message || `Error progress code: ${data.error}`)
        }

        if (data && typeof data.progress === 'number' && data.progress >= 3) {
          return data
        }
      } catch (err) {
        if (i >= maxAttempts - 1) throw err
      }
    }

    return lastData
  }

  async function ytmp3(videoInput, format = 'mp3', retries = 3) {
    const videoId = extractVideoId(videoInput)
    if (!videoId) throw new Error('URL o Video ID de YouTube inválido')

    const selectedFormat = String(format).toLowerCase() === 'mp4' ? 'mp4' : 'mp3'

    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const convertUrl = await initSession()
        const convertRes = await convertVideo(convertUrl, videoId, selectedFormat)

        let title = convertRes.title || ''
        let finalProgress = 3

        if (convertRes.progressURL) {
          const progRes = await pollProgress(convertRes.progressURL)
          if (progRes && progRes.title) title = progRes.title
          if (progRes && typeof progRes.progress === 'number') finalProgress = progRes.progress
        }

        const downloadUrl = convertRes.downloadURL || `https://ydl.ymcdn.org/api/v1/download/${convertRes.hash}/${videoId}`

        return {
          videoId,
          title,
          format: selectedFormat,
          download: downloadUrl,
          progress: finalProgress
        }
      } catch (err) {
        if (attempt >= retries) throw err
        await sleep(1000)
      }
    }
  }

  // ============================
  //  GET /download/ytmp3-mobi
  // ============================
  app.get('/download/ytdl', async (req, res) => {
    try {
      const { url, q, format = 'mp3' } = req.query
      const input = url || q

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url= o ?q='
        })
      }

      const fmt = String(format).toLowerCase()
      if (!['mp3', 'mp4'].includes(fmt)) {
        return res.json({
          status: false,
          message: '❀ format debe ser mp3 o mp4'
        })
      }

      const cacheKey = `${input}::${fmt}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          data: cached
        })
      }

      const started = Date.now()
      const result = await ytmp3(input, fmt)

      setCache(cacheKey, result)

      res.json({
        status: true,
        cached: false,
        data: result,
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