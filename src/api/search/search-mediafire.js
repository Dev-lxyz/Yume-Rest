module.exports = function (app) {
  const axios = require('axios')

  const BASE = 'https://mediafiretrend.com'
  const USER_AGENT = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    headers: { 'User-Agent': USER_AGENT },
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  function decodeEntities(str) {
    return str
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
  }

  function stripTags(str) {
    return decodeEntities(String(str || '').replace(/<[^>]*>/g, '').trim())
  }

  async function search(keyword, page = 1) {
    const start = (page - 1) * 20
    const url = `${BASE}/search.php?q=${encodeURIComponent(keyword)}&start=${start}`

    const res = await client.get(url)
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`)
    const html = typeof res.data === 'string' ? res.data : String(res.data)

    const itemRegex = /<a href="(\/f\/\d+\/[^"]+)"><b>([^<]*)<\/b><\/a>\s*\(([^)]+)\)<br \/><b>([^<]*)<\/b><br \/>(?:Source title:\s*<b>([^<]*)<\/b><br \/>)?<span[^>]*>([^<]*)<\/span>/g

    const items = []
    let m
    while ((m = itemRegex.exec(html)) !== null) {
      items.push({
        title: stripTags(m[2]),
        size: stripTags(m[3]),
        filename: stripTags(m[4]),
        source_title: m[5] ? stripTags(m[5]) : null,
        source_url: stripTags(m[6]),
        link: BASE + m[1]
      })
    }

    return items
  }

  app.get('/search/mediafire', async (req, res) => {
    try {
      const { q, page = 1 } = req.query

      if (!q) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      const pageNum = Math.max(parseInt(page) || 1, 1)
      const started = Date.now()

      const items = await search(q, pageNum)

      res.json({
        status: true,
        query: q,
        page: pageNum,
        total: items.length,
        results: items,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}