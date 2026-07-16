/***
 *** ᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁
 *** - Dev: FongsiDev
 *** - Contact: t.me/dashmodz
 *** - Gmail: fongsiapi@gmail.com & fgsidev@neko2.net
 *** - Group: chat.whatsapp.com/Ke94ex9fNLjE2h8QzhvEiy
 *** - Telegram Group: t.me/fongsidev
 *** - Github: github.com/Fgsi-APIs/RestAPIs/issues/new
 *** - Website: fgsi.koyeb.app
 *** ᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁᠁
 ***/

// Scraper By Fgsi

const axios = require('axios')
const cheerio = require('cheerio')

async function downloadYoutubeKol(videoUrl) {
  const { data: html, headers } = await axios.get('https://kol.id/download-video/youtube')
  const match = html.match(/_token:\s*['"]([^'"]+)['"]/)
  const token = match ? match[1] : null
  if (!token) throw new Error('Token not found')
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

  // GET /download/ytkol?url=...
  app.get('/download/ytkol', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const cached = getCache(url)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const result = await downloadYoutubeKol(url)

      if (!result.title) {
        return res.json({ status: false, message: 'No se pudo obtener informacion del video' })
      }

      setCache(url, result)

      res.json({ status: true, data: result })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
