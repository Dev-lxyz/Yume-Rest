/*
# Scrape : TikTok Search Video
# Url : https://www.revid.ai
*/

const axios = require('axios')

async function tiktokSearch(keywords = 'cat', options = {}) {
  const {
    sort = '',
    minNbChar = 10,
    lang = 'en',
    createTimeStart = 1742259708,
    createTimeEnd = 1789563708
  } = options

  const payload = {
    keywords,
    filtersFast: [
      `nbChar > ${minNbChar}`,
      `lang = '${lang}'`,
      `createTime >= ${createTimeStart} AND createTime <= ${createTimeEnd}`
    ],
    extraParams: { sort }
  }

  try {
    const { data } = await axios.post(
      'https://www.revid.ai/api/tiktok-search',
      payload,
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        timeout: 30000
      }
    )

    return data
  } catch (error) {
    if (error.response) {
      throw new Error(
        `Revid API ${error.response.status}: ${
          typeof error.response.data === 'string'
            ? error.response.data
            : JSON.stringify(error.response.data)
        }`
      )
    }
    throw error
  }
}

module.exports = function (app) {

  // GET /search/tiktok3?q=...&lang=en&sort=&minNbChar=10
  app.get('/search/tiktok/v2', async (req, res) => {
    try {
      const { q, lang = 'en', sort = '', minNbChar = 10 } = req.query
      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })

      const data = await tiktokSearch(q, {
        lang,
        sort,
        minNbChar: parseInt(minNbChar, 10) || 10
      })

      // ─── devuelve el JSON tal cual lo manda revid.ai, sin normalizar ───
      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
