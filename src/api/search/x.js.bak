module.exports = function (app) {
  const axios = require('axios')

  const CX = 'd2dc5310cabe549a8'
  const KEY = process.env.GOOGLE_CSE_KEY

  async function searchX(req, res) {
    try {
      if (!KEY) return res.status(500).json({
        status: false,
        error: 'Falta GOOGLE_CSE_KEY'
      })

      const q = req.query.q || req.query.query
      if (!q) return res.status(400).json({
        status: false,
        error: 'Ingresa una consulta (?q=)'
      })

      const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 10)
      const start = Math.max(parseInt(req.query.start) || 1, 1)

      const query = `site:x.com OR site:twitter.com ${q}`

      const { data } = await axios.get('https://www.googleapis.com/customsearch/v1', {
        params: {
          key: KEY,
          cx: CX,
          q: query,
          num: limit,
          start
        },
        timeout: 15000
      })

      const results = (data.items || []).map(item => ({
        title: item.title,
        link: item.link,
        snippet: item.snippet,
        displayLink: item.displayLink,
        image: item.pagemap?.cse_image?.[0]?.src || null,
        thumbnail: item.pagemap?.cse_thumbnail?.[0]?.src || null,
        date: item.pagemap?.metatags?.[0]?.['article:published_time'] ||
          item.pagemap?.metatags?.[0]?.['og:updated_time'] || null
      }))

      res.json({
        status: true,
        query: q,
        total: data.searchInformation?.totalResults || '0',
        time: data.searchInformation?.searchTime || 0,
        results
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.response?.data?.error?.message || e.message
      })
    }
  }

  app.get('/search/x', searchX)
  app.get('/x/search', searchX)
}