module.exports = function (app) {

  const axios = require('axios')
  const cheerio = require('cheerio')

  async function downloadYoutubeKol(videoUrl) {
    const { data: html, headers } = await axios.get("https://kol.id/download-video/youtube")
    const match = html.match(/_token:\s*['"]([^'"]+)['"]/)
    const token = match ? match[1] : null
    if (!token) throw new Error("Token not found")

    const setCookie = headers['set-cookie'] || []
    const cookieHeader = setCookie
      .map(c => c.split(';')[0])
      .join('; ')

    const response = await axios.post(
      'https://kol.id/download-video/youtube',
      new URLSearchParams({
        url: videoUrl,
        _token: token
      }),
      {
        headers: {
          'accept': '*/*',
          'accept-language': 'ms-MY',
          'cache-control': 'no-cache',
          'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'origin': 'https://kol.id',
          'pragma': 'no-cache',
          cookie: cookieHeader,
          'referer': 'https://kol.id/download-video/youtube',
          'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Mobile Safari/537.36',
          'x-requested-with': 'XMLHttpRequest'
        }
      }
    )

    const $ = cheerio.load(response.data.html)

    const title = $('#title-content-here h2').text().trim()
    const thumbnail = $('#popupCover').attr('src')

    const channelText = $('.channel-info').clone().children().remove().end().text().trim()
    const avatar = $('.channel-info img').attr('src')
    const subscribers = $('.subscriber-info').text().replace(/[()]/g, '').trim()

    const duration = $('.time-details span')
      .filter((i, el) => $(el).text().includes('Duration'))
      .text()
      .replace('Duration:', '')
      .trim()

    const downloads = []

    $('.dropdown-menu a, .growth-btn').each((i, el) => {
      const label = $(el).text().trim()
      const url = $(el).attr('href')
      if (!url) return

      const itagMatch = url.match(/itag=(\d+)/)
      const mimeMatch = url.match(/mime=([^&]+)/)

      downloads.push({
        label,
        url: url.replace(/&amp;/g, '&'),
        itag: itagMatch ? itagMatch[1] : null,
        mime: mimeMatch ? decodeURIComponent(mimeMatch[1]) : null
      })
    })

    return {
      title,
      thumbnail,
      channel: {
        name: channelText,
        avatar,
        subscribers
      },
      duration,
      downloads
    }
  }

  app.get('/kol', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: "Falta parametro ?url="
        })
      }

      const result = await downloadYoutubeKol(url)

      if (!result.downloads.length) {
        return res.json({
          status: false,
          error: "No se encontraron links de descarga"
        })
      }

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
