
module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const BASE = 'https://jkanime.net'

  const HDR = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    'Referer': BASE + '/',
    'Cache-Control': 'no-cache'
  }

  const absolute = url => {
    if (!url) return null
    try {
      return new URL(url, BASE).href
    } catch {
      return null
    }
  }

  const clean = text => String(text || '').replace(/\s+/g, ' ').trim()

  async function request(url) {
    const response = await axios.get(url, {
      headers: HDR,
      timeout: 20000,
      maxRedirects: 5,
      responseType: 'text'
    })

    return response.data
  }

  function parseSearch(html) {
    const $ = cheerio.load(html)
    const results = []

    $('.page_directorio .anime__item').each((_, el) => {
      const item = $(el)
      const parent = item.closest('[data-g]')
      const link = item.find('.anime__item__text h5 a').first()
      const image = item.find('.anime__item__pic').first()

      const href = link.attr('href') ||
        item.find('a[href]').first().attr('href')

      const title = clean(link.text()) ||
        clean(image.attr('title'))

      const status = clean(
        item.find('.anime__item__text ul li').first().text()
      )

      const type = clean(
        item.find('.anime__item__text ul li.anime').text()
      )

      const img = image.attr('data-setbg') ||
        image.find('img').attr('data-src') ||
        image.find('img').attr('src') ||
        image.css('background-image')?.match(/url\(["']?(.*?)["']?\)/)?.[1]

      if (!href || !title) return

      results.push({
        id: parent.attr('data-g') || null,
        title,
        slug: new URL(href, BASE).pathname.replace(/^\/|\/$/g, ''),
        url: absolute(href),
        image: absolute(img),
        status: status || null,
        type: type || null
      })
    })

    return results
  }

  // SEARCH
  app.get('/anime/search/jkanime', async (req, res) => {
    try {
      const { q, page } = req.query

      if (!q) {
        return res.json({
          status: false,
          message: 'Falta el parámetro ?q='
        })
      }

      const target = `${BASE}/buscar/${encodeURIComponent(q)}${page ? `/${encodeURIComponent(page)}` : ''}`
      const html = await request(target)
      const $ = cheerio.load(html)
      const results = parseSearch(html)

      return res.json({
        status: true,
        query: q,
        source: target,
        title: clean($('title').text()),
        total: results.length,
        results
      })
    } catch (e) {
      return res.json({
        status: false,
        message: e.response?.status
          ? `HTTP ${e.response.status}`
          : e.message
      })
    }
  })
}
