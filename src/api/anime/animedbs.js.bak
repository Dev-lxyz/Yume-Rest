
module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')
  const { JSDOM } = require('jsdom')
  const BASE = 'https://animedbs.online'

  const HDR = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    'Cache-Control': 'no-cache',
    'Pragma': 'no-cache'
  }

  const absolute = (url) => {
    if (!url) return null
    try {
      return new URL(url, BASE).href
    } catch {
      return null
    }
  }

  async function getHTML(url) {
    const { data } = await axios.get(url, {
      headers: HDR,
      timeout: 30000,
      maxRedirects: 5,
      responseType: 'text',
      validateStatus: status => status >= 200 && status < 400
    })
    return data
  }

  function parseResults(html) {
    const $ = cheerio.load(html)
    const results = []

    $('.catalog-item[data-series-id]').each((_, el) => {
      const item = $(el)
      const link = item.find('a[href]').first()
      const img = item.find('img').first()
      const title = item.find('.catalog-title, .title, h2, h3').first().text().trim()
        || link.attr('title')
        || img.attr('alt')
        || link.text().trim()

      const href = absolute(link.attr('href'))
      const image = absolute(
        img.attr('data-src') ||
        img.attr('data-lazy-src') ||
        img.attr('data-original') ||
        img.attr('src')
      )

      if (!title && !href) return

      results.push({
        id: item.attr('data-series-id') || null,
        title: title || null,
        url: href,
        image,
        type: item.find('.type').first().text().trim() || null,
        status: item.find('.status').first().text().trim() || null,
        rating: item.find('.rating').first().text().trim() || null
      })
    })

    if (!results.length) {
      const dom = new JSDOM(html)
      const document = dom.window.document

      document.querySelectorAll('.catalog-item[data-series-id]').forEach(item => {
        const link = item.querySelector('a[href]')
        const img = item.querySelector('img')
        const title = item.querySelector('.catalog-title, .title, h2, h3')?.textContent?.trim()
          || link?.getAttribute('title')
          || img?.getAttribute('alt')
          || link?.textContent?.trim()

        const href = absolute(link?.getAttribute('href'))
        const image = absolute(
          img?.getAttribute('data-src') ||
          img?.getAttribute('data-lazy-src') ||
          img?.getAttribute('data-original') ||
          img?.getAttribute('src')
        )

        if (!title && !href) return

        results.push({
          id: item.getAttribute('data-series-id'),
          title: title || null,
          url: href,
          image,
          type: item.querySelector('.type')?.textContent?.trim() || null,
          status: item.querySelector('.status')?.textContent?.trim() || null,
          rating: item.querySelector('.rating')?.textContent?.trim() || null
        })
      })
    }

    return results
  }

  function parsePagination(html) {
    const $ = cheerio.load(html)
    const text = $('.page-count').first().text().trim()
    const match = text.match(/(\d+)/)
    return match ? Number(match[1]) : 1
  }

  app.get('/anime/search/animedbs1', async (req, res) => {
    try {
      const { q, s, url, page = 1 } = req.query
      const query = (q || s || '').trim()
      const currentPage = Math.max(1, parseInt(page) || 1)

      let target

      if (url) {
        target = new URL(url)
        if (!['animedbs.online', 'www.animedbs.online'].includes(target.hostname)) {
          return res.status(400).json({
            status: false,
            creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
            message: 'URL no válida'
          })
        }
        target.hostname = 'animedbs.online'
        target = target.href
      } else {
        if (!query) {
          return res.status(400).json({
            status: false,
            creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
            message: 'Ingresa un término de búsqueda'
          })
        }

        const searchURL = new URL('/', BASE)
        searchURL.searchParams.set('s', query)
        if (currentPage > 1) searchURL.searchParams.set('paged', currentPage)
        target = searchURL.href
      }

      const html = await getHTML(target)

      if (/Just a moment|cf-challenge|challenge-platform|Cloudflare/i.test(html)) {
        return res.status(403).json({
          status: false,
          creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
          code: 403,
          message: 'AnimeDBS está devolviendo una página de verificación',
          source: target
        })
      }

      const results = parseResults(html)
      const totalPages = parsePagination(html)

      return res.json({
        status: true,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        query: query || null,
        source: target,
        page: currentPage,
        totalPages,
        total: results.length,
        results
      })
    } catch (error) {
      return res.status(error.response?.status || 500).json({
        status: false,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏʷ (シャドウ)",
        code: error.response?.status || 500,
        message: error.message
      })
    }
  })
}
