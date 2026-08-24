/*
module.exports = function (app) {
  const axios = require('axios')
  const { createApiKeyMiddleware } = require('./../../lib/apikey.js')
  const cache = new Map()

  async function ytdown(url, format = 'mp4', quality = '') {

    const cacheKey = `${url}_${format}_${quality}`

    if (cache.has(cacheKey)) {
      return cache.get(cacheKey)
    }

    const { data } = await axios.post(
      'https://app.ytdown.to/proxy.php',
      new URLSearchParams({ url }),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        timeout: 20000
      }
    )

    const api = data.api

    if (api?.status === 'ERROR') {
      throw new Error(api.message)
    }

    const type = format === 'mp3' || format === 'm4a'
      ? 'audio'
      : 'video'

    let mediaList = api?.mediaItems?.filter(
      v => v.type.toLowerCase() === type
    )

    if (!mediaList || !mediaList.length) {
      throw new Error('Format not found')
    }

    if (quality) {

      mediaList = mediaList.filter(v => {
        const q = String(v.mediaQuality || '').toLowerCase()
        const s = String(v.mediaFileSize || '').toLowerCase()
        const e = String(v.mediaExtension || '').toLowerCase()

        return (
          q.includes(quality.toLowerCase()) ||
          s.includes(quality.toLowerCase()) ||
          e.includes(quality.toLowerCase())
        )
      })

      if (!mediaList.length) {
        throw new Error('Quality not found')
      }
    }

    const media = mediaList[0]

    while (true) {

      const { data: res } = await axios.get(media.mediaUrl, {
        timeout: 20000
      })

      if (res?.error === 'METADATA_NOT_FOUND') {
        throw new Error('Metadata not found')
      }

      if (
        res?.percent === 'Completed' &&
        res?.fileUrl !== 'In Processing...'
      ) {

        const qualities = api.mediaItems.map(v => ({
          type: v.type,
          quality: v.mediaQuality,
          ext: v.mediaExtension,
          size: v.mediaFileSize,
          duration: v.mediaDuration
        }))

        const result = {
          title: api.title,
          description: api.description,
          thumbnail: api.imagePreviewUrl,
          uploader: api.userInfo?.name,
          views: api.mediaStats?.viewsCount,
          duration: media.mediaDuration,
          quality: media.mediaQuality,
          ext: media.mediaExtension,
          size: media.mediaFileSize,
          availableQualities: qualities,
          download: res.fileUrl
        }

        cache.set(cacheKey, result)

        setTimeout(() => {
          cache.delete(cacheKey)
        }, 1000 * 60 * 30)

        return result
      }

      await new Promise(r => setTimeout(r, 1500))
    }
  }

  app.get('/download/ytdl/v2', createApiKeyMiddleware(), async (req, res) => {
    try {

      const {
        url,
        format = 'mp4',
        quality = ''
      } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: "Missing parameter 'url'"
        })
      }

      if (!/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url)) {
        return res.status(400).json({
          status: false,
          message: 'Invalid YouTube URL'
        })
      }

      if (!['mp3', 'mp4', 'm4a'].includes(format)) {
        return res.status(400).json({
          status: false,
          message: "Format only mp3, mp4 or m4a"
        })
      }

      const result = await ytdown(url, format, quality)

      res.json({
        status: true,
        format,
        quality,
        result
      })

    } catch (e) {

      res.status(500).json({
        status: false,
        message: e.message
      })

    }
  })
}*/


const axios = require('axios')

class Ytmp3Scraper {
  constructor() {
    this.baseUrl = 'https://a.ymcdn.org/api/v1'
    this.headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/115.0.0.0 Safari/537.36',
      'Accept': 'application/json, text/plain, */*',
      'Referer': 'https://id.ytmp3.mobi/'
    }
  }

  extractVideoId(url) {
    let match
    if (url.includes('youtube.com/shorts/') || url.includes('youtu.be/')) {
      match = /\/([a-zA-Z0-9\-_]{11})/.exec(url)
    } else if (url.includes('youtube.com')) {
      match = /v=([a-zA-Z0-9\-_]{11})/.exec(url)
    }
    return match ? match[1] : null
  }

  async init() {
    const url = `${this.baseUrl}/init?p=y&23=1llum1n471&_=${Math.random()}`
    const response = await axios.get(url, { headers: this.headers, timeout: 15000 })
    return response.data
  }

  async convert(convertURL, videoId, format) {
    const url = `${convertURL}&v=${videoId}&f=${format}&_=${Math.random()}`
    const response = await axios.get(url, { headers: this.headers, timeout: 15000 })
    return response.data
  }

  async checkProgress(progressURL, maxRetries = 60) {
    let retries = 0
    let lastResponse = null
    while (retries < maxRetries) {
      const response = await axios.get(progressURL, { headers: this.headers })
      lastResponse = response.data
      if (lastResponse.error !== 0) throw new Error(`Progress Error: ${lastResponse.error}`)
      if (lastResponse.progress === 3) return lastResponse
      await new Promise((resolve) => setTimeout(resolve, 1000))
      retries++
    }
    throw new Error('Timeout: la conversion tardo demasiado.')
  }

  async scrape(youtubeUrl, format = 'mp3') {
    const startTime = Date.now()

    if (!['mp3', 'mp4'].includes(format)) {
      throw new Error('Formato invalido. Usa "mp3" o "mp4".')
    }

    const videoId = this.extractVideoId(youtubeUrl)
    if (!videoId) throw new Error('URL de YouTube invalida')

    const initResponse = await this.init()
    if (initResponse.error !== 0) throw new Error(`Fallo init. Error: ${initResponse.error}`)

    const convertResponse = await this.convert(initResponse.convertURL, videoId, format)
    if (convertResponse.error !== 0) throw new Error(`Fallo convert. Error: ${convertResponse.error}`)

    await this.checkProgress(convertResponse.progressURL)

    return {
      success: true,
      videoId,
      title: convertResponse.title,
      format,
      downloadUrl: convertResponse.downloadURL,
      duration: `${((Date.now() - startTime) / 1000).toFixed(2)}s`
    }
  }
}

module.exports = function (app) {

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

  // GET /download/ytdl?url=...&format=mp3|mp4
  app.get('/download/ytdl', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })
      if (!['mp3', 'mp4'].includes(format)) return res.json({ status: false, message: '🍡 format debe ser mp3 o mp4' })

      const key = `${url}|${format}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const scraper = new Ytmp3Scraper()
      const result = await scraper.scrape(url, format)

      setCache(key, result)

      res.json({ status: true, data: result })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
