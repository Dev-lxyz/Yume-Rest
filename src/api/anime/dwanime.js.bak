/*
 * DW-Anime Search
 * Base  : https://dw-anime.net
 * Route : GET /search/dwanime
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const BASE = 'https://dw-anime.net'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    headers: { 'User-Agent': UA },
    validateStatus: () => true
  })

  // ─── Cache 10 min ───
  const cache = new Map()
  const CACHE_TTL = 10 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  app.get('/search/dwanime', async (req, res) => {
    try {
      const { q, page = 1 } = req.query

      if (!q) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      const pageNum = Math.max(parseInt(page) || 1, 1)
      const cacheKey = `${q.toLowerCase().trim()}::${pageNum}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          query: q,
          page: pageNum,
          total: cached.length,
          data: cached
        })
      }

      const url = pageNum > 1
        ? `${BASE}/page/${pageNum}/?s=${encodeURIComponent(q)}`
        : `${BASE}/?s=${encodeURIComponent(q)}`

      const { data } = await client.get(url)
      const $ = cheerio.load(data)

      const results = []

      $('article.search-result-item').each((i, el) => {
        const $el = $(el)
        const $link = $el.find('h3.post-title a')

        const title = $link.text().trim()
        const link = $link.attr('href')

        if (!title || !link) return

        const $img = $el.find('img.post-thumbnail')
        const image = $img.attr('src') || null

        const quality = $el.find('.tmdb-badge-quality').text().trim() || null
        const rating = $el.find('.tmdb-badge-rating').text().trim() || null
        const language = $el.find('.language-abbr').text().trim() || null

        // Géneros desde las clases del article
        const classList = $el.attr('class') || ''
        const categories = classList
          .split(' ')
          .filter(c => c.startsWith('category-'))
          .map(c => c.replace('category-', ''))

        results.push({
          title,
          link,
          image,
          quality,
          rating,
          language,
          categories
        })
      })

      setCache(cacheKey, results)

      res.json({
        status: true,
        cached: false,
        query: q,
        page: pageNum,
        total: results.length,
        data: results
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}