module.exports = function (app) {

  const axios = require('axios')

  async function searchLK21(query, page = 1) {
    const { data } = await axios.get(
      'https://gudangvape.com/search.php',
      {
        params: { s: query, page },
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
          'Accept': 'application/json, text/plain, */*',
          'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
          'Accept-Encoding': 'gzip, deflate, br',
          'Referer': 'https://tv11.lk21official.cc/',
          'Origin': 'https://tv11.lk21official.cc',
          'Sec-Fetch-Dest': 'empty',
          'Sec-Fetch-Mode': 'cors',
          'Sec-Fetch-Site': 'cross-site',
          'sec-ch-ua': '"Google Chrome";v="137", "Chromium";v="137", "Not/A)Brand";v="24"',
          'sec-ch-ua-mobile': '?0',
          'sec-ch-ua-platform': '"Windows"',
          'Cache-Control': 'no-cache',
          'Pragma': 'no-cache',
          'Connection': 'keep-alive'
        },
        timeout: 15000
      }
    )

    const THUMB = 'https://poster.showcdnx.com/wp-content/uploads/'

    return {
      status: true,
      page,
      totalPages: data.totalPages,
      results: data.data.map(v => ({
        title    : v.title,
        slug     : v.slug,
        url      : 'https://tv11.lk21official.cc/' + v.slug,
        poster   : THUMB + v.poster,
        rating   : v.rating,
        quality  : v.quality,
        runtime  : v.runtime,
        episode  : v.episode,
        season   : v.season,
        year     : v.year,
        complete : v.is_complete
      }))
    }
  }

  app.get('/search/lk21', async (req, res) => {
    try {
      const { q, page } = req.query

      if (!q) {
        return res.json({
          status: false,
          error: "Falta parametro ?q="
        })
      }

      const pg = Math.max(parseInt(page) || 1, 1)
      const result = await searchLK21(q, pg)

      res.json(result)

    } catch (err) {
      res.json({
        status: false,
        error: err.response?.status === 403
          ? 'Bloqueado por el servidor (403) — el sitio puede estar aplicando rate limit'
          : err.message
      })
    }
  })

}
