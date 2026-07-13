const axios = require('axios')
const cheerio = require('cheerio')

class Kaminoater {
  constructor() {
    this.baseUrl = 'https://dl.kaminoater.top'
    this.headers = {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'accept': 'application/json, text/plain, */*',
      'referer': 'https://dl.kaminoater.top/',
      'origin': 'https://dl.kaminoater.top',
    }
    this.appToken = ''
  }

  async getAppToken() {
    const { data } = await axios.get(this.baseUrl, {
      headers: this.headers,
      timeout: 15000,
    })
    const $ = cheerio.load(data)
    this.appToken = $('meta[name="app-token"]').attr('content') || ''
    if (!this.appToken) throw new Error('App token no encontrado en meta tags')
    return this.appToken
  }

  async preview(url) {
    if (!this.appToken) await this.getAppToken()
    const { data } = await axios.get(`${this.baseUrl}/api/preview`, {
      params: { url },
      headers: { ...this.headers, 'X-App-Token': this.appToken },
      timeout: 20000,
    })
    return data
  }

  async download(url) {
    if (!this.appToken) await this.getAppToken()
    const { data } = await axios.get(`${this.baseUrl}/api/download`, {
      params: { url },
      headers: { ...this.headers, 'X-App-Token': this.appToken },
      timeout: 20000,
    })
    return data
  }
}

const kaminoater = new Kaminoater()

module.exports = function (app) {

  // GET /download/kaminoater?url=https://vt.tiktok.com/xxx
  app.get('/download/aio/v3', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const [preview, download] = await Promise.all([
        kaminoater.preview(url).catch(() => null),
        kaminoater.download(url),
      ])

      return res.json({
        status: true,
        preview,
        download,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // GET /download/kaminoater/preview?url=...
  app.get('/download/kaminoater/preview', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const result = await kaminoater.preview(url)
      return res.json({ status: true, result })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}