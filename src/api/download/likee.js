/*
  Create: t.me/AwasPhpJir
  RestApis: api.ikyyxd.my.id
  Note: Likee Video Downloader
*/

const axios = require('axios')
const cheerio = require('cheerio')
const FormData = require('form-data')

class StepToDownScraper {
  constructor() {
    this.baseUrl = 'https://steptodown.com'
    this.apiUrl = `${this.baseUrl}/wp-json/aio-dl/video-data/`
    this.client = axios.create({
      headers: {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36',
        'Referer': `${this.baseUrl}/likee-video-downloader/`,
        'Origin': this.baseUrl,
        'Accept': 'application/json'
      }
    })

    this.token = null
  }

  async initToken() {
    if (this.token) return this.token

    const res = await this.client.get(`${this.baseUrl}/likee-video-downloader/`)
    const $ = cheerio.load(res.data)

    const tokenValue = $('#token').val()

    if (!tokenValue || tokenValue.length < 10) {
      throw new Error('Token no encontrado en input#token. La estructura del sitio pudo haber cambiado.')
    }

    this.token = tokenValue
    return this.token
  }

  async downloadVideo(videoUrl) {
    await this.initToken()

    const form = new FormData()
    form.append('url', videoUrl)
    form.append('token', this.token)

    const res = await this.client.post(this.apiUrl, form, {
      headers: form.getHeaders()
    })

    if (res.data?.error) {
      throw new Error(`Error del servidor: ${res.data.error}`)
    }

    if (!res.data?.medias || res.data.medias.length === 0) {
      throw new Error('No se encontro ningun media. Verifica que la URL de Likee sea valida y publica.')
    }

    return res.data
  }
}

module.exports = function (app) {
  const scraper = new StepToDownScraper()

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

  // GET /download/likee?url=...
  app.get('/download/likee', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const cached = getCache(url)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const result = await scraper.downloadVideo(url)

      const data = {
        title: result.title,
        thumbnail: result.thumbnail,
        source: result.source,
        medias: result.medias.map(m => ({
          quality: m.quality,
          url: m.url,
          size: m.formattedSize,
          extension: m.extension
        }))
      }

      setCache(url, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
