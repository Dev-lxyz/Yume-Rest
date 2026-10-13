/*
 * azk.com.pl YouTube Downloader
 * Base: https://azk.com.pl
 * API : https://api.azk.com.pl
 * Route : GET /download/ytdl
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

  const BASE = 'https://azk.com.pl'
  const API_BASE = 'https://api.azk.com.pl'

  const defaultHeaders = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'Origin': BASE,
    'Referer': `${BASE}/`
  }

  function extractVideoId(input) {
    if (!input || typeof input !== 'string') return null
    const trimmed = input.trim()
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed
    const match = trimmed.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|v\/|shorts\/|live\/))([a-zA-Z0-9_-]{11})/)
    return match ? match[1] : null
  }

  async function requestWithRetry(config, maxRetries = 3, retryDelay = 1200) {
    let lastErr
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        return await axios(config)
      } catch (err) {
        lastErr = err
        if (attempt < maxRetries - 1) {
          await new Promise(resolve => setTimeout(resolve, retryDelay * (attempt + 1)))
        }
      }
    }
    throw lastErr
  }

  async function convertFormat(videoId, fmt, authKey, options = {}) {
    const initRes = await requestWithRetry({
      method: 'GET',
      url: `${API_BASE}/api/v1/init?_=${Date.now()}`,
      headers: { ...defaultHeaders, 'Authorization': `Bearer ${authKey}` },
      timeout: options.timeout || 15000
    })

    const convertURL = initRes.data && initRes.data.convertURL
    if (!convertURL) throw new Error(`Failed to obtain convert endpoint for ${fmt}`)

    let fetchUrl = `${convertURL}&v=${videoId}&f=${fmt}&_=${Date.now()}`
    let step = 0
    let convertData = null

    while (step < 10) {
      const fetchRes = await requestWithRetry({
        method: 'GET',
        url: `${API_BASE}/fetch?url=${encodeURIComponent(fetchUrl)}`,
        headers: defaultHeaders,
        timeout: options.timeout || 20000
      })

      convertData = fetchRes.data
      if (convertData && convertData.redirect === 1 && convertData.redirectURL) {
        fetchUrl = `${convertData.redirectURL}&_=${Date.now()}`
        step++
      } else {
        break
      }
    }

    if (!convertData || convertData.error) {
      throw new Error((convertData && convertData.error) || `Conversion initialization failed for ${fmt}`)
    }

    let title = convertData.title || ''
    const progressURL = convertData.progressURL
    const downloadURL = convertData.downloadURL

    if (!downloadURL) throw new Error(`Download URL not found for ${fmt}`)

    if (progressURL) {
      let attempts = 0
      const maxAttempts = options.maxPollingAttempts || 30
      const pollInterval = options.pollInterval || 2000

      while (attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, pollInterval))
        const progressRes = await requestWithRetry({
          method: 'GET',
          url: `${API_BASE}/fetch?url=${encodeURIComponent(progressURL + '&_=' + Date.now())}`,
          headers: defaultHeaders,
          timeout: options.timeout || 15000
        })

        const pData = progressRes.data
        if (pData && pData.error && pData.error !== 0) {
          throw new Error(`Conversion error for ${fmt}: ${pData.error}`)
        }
        if (pData && pData.title) title = pData.title
        if (pData && pData.progress >= 3) break
        attempts++
      }
    }

    const finalDownloadUrl = `${downloadURL}&v=${videoId}&f=${fmt}&r=y2mate.gs`

    return { format: fmt, title, downloadUrl: finalDownloadUrl }
  }

  async function azkDownload(inputUrl, format = 'all', options = {}) {
    const videoId = extractVideoId(inputUrl)
    if (!videoId) throw new Error('Invalid YouTube URL or Video ID')

    const authRes = await requestWithRetry({
      method: 'GET',
      url: `${API_BASE}/api/v1/auth?_=${Date.now()}`,
      headers: defaultHeaders,
      timeout: options.timeout || 15000
    })

    const key = authRes.data && authRes.data.key
    if (!key) throw new Error('Failed to obtain authorization token')

    const requested = String(format).toLowerCase()
    const formatsToConvert = requested === 'mp3' ? ['mp3'] : (requested === 'mp4' ? ['mp4'] : ['mp3', 'mp4'])

    const conversionResults = await Promise.all(
      formatsToConvert.map(fmt => convertFormat(videoId, fmt, key, options))
    )

    let resolvedTitle = ''
    const downloads = []
    const downloadMap = {}

    for (const item of conversionResults) {
      if (!resolvedTitle && item.title) resolvedTitle = item.title
      downloads.push({ format: item.format, downloadUrl: item.downloadUrl })
      downloadMap[item.format] = item.downloadUrl
    }

    if (formatsToConvert.length === 1) {
      return {
        videoId,
        title: resolvedTitle,
        format: formatsToConvert[0],
        downloadUrl: downloadMap[formatsToConvert[0]]
      }
    }

    return {
      videoId,
      title: resolvedTitle,
      downloads,
      mp3: downloadMap.mp3 || null,
      mp4: downloadMap.mp4 || null
    }
  }

  // ─── Cache 5 minutos ───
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

  app.get('/download/ytdl', async (req, res) => {
    try {
      const { url, format = 'all' } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const fmt = String(format).toLowerCase()
      if (!['mp3', 'mp4', 'all'].includes(fmt)) {
        return res.json({ status: false, message: '❀ format debe ser mp3, mp4 o all' })
      }

      const cacheKey = `${url}|${fmt}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await azkDownload(url, fmt)
      data.time = `${((Date.now() - started) / 1000).toFixed(2)}s`

      setCache(cacheKey, data)

      res.json({ status: true, cached: false, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}