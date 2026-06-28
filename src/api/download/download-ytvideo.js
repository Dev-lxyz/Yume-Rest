module.exports = function (app) {

  const axios = require('axios')
  const qs = require('qs')
  const cheerio = require('cheerio')

  class YouTubeMP4Downloader {
    constructor() {
      this.baseUrl = 'https://youtubemp4.to'
      this.headers = {
        'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
        'Accept-Language': 'id-ID,id;q=0.9',
        Referer: `${this.baseUrl}/HAOT/`,
        Origin: this.baseUrl
      }
    }

    async fetchCookies() {
      try {
        const res = await axios.head(`${this.baseUrl}/HAOT/`, { headers: this.headers, timeout: 10000 })
        return res.headers['set-cookie'] ? res.headers['set-cookie'].join('; ') : ''
      } catch {
        return ''
      }
    }

    async downloadVideo(url) {
      const cookies = await this.fetchCookies()
      const headers = {
        ...this.headers,
        Cookie: cookies,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest'
      }

      const { data } = await axios.post(
        `${this.baseUrl}/download_ajax/`,
        qs.stringify({ url }),
        { headers, timeout: 20000 }
      )

      return this.parseDownloadPage(data)
    }

    parseDownloadPage(data) {
      const $ = cheerio.load(data?.result || '')
      const title = $('.meta h2').text().trim() || 'Unknown'
      const thumbnail = $('.poster img').attr('src') || ''
      const allFormats = []

      $('.results-other table tbody tr').each((_, el) => {
        const qualityText = $(el).find('td').eq(0).text().trim()
        const sizeText = $(el).find('td').eq(1).text().trim()
        const linkUrl = $(el).find('td a').attr('href') || ''
        if (linkUrl) allFormats.push({ quality: qualityText, size: sizeText, link: linkUrl })
      })

      const audioFormats = allFormats.filter(f => /audio|mp3|kbps|kbit/i.test(f.quality))
      const bestAudio = audioFormats.length > 0 ? audioFormats[0] : null

      const filteredVideos = allFormats.filter(f => {
        if (/audio|mp3|kbps|kbit/i.test(f.quality)) return false
        const match = f.quality.match(/\d+/)
        if (match) return ['480', '720', '1080'].includes(match[0])
        return false
      })

      return { title, thumbnail, audio: bestAudio, video: filteredVideos }
    }
  }

  const downloader = new YouTubeMP4Downloader()

  app.get('/download/youtubemp4', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: 'Falta parametro ?url='
        })
      }

      const result = await downloader.downloadVideo(url)

      if (!result) {
        return res.json({
          status: false,
          error: 'No se pudo obtener los links de descarga'
        })
      }

      res.json({
        status: true,
        data: {
          title    : result.title,
          thumbnail: result.thumbnail,
          audio    : result.audio,
          video    : result.video
        }
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
