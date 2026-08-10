const axios = require('axios')

const baseHeaders = {
  'sec-ch-ua-platform': '"Android"',
  'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36',
  'sec-ch-ua': '"Google Chrome";v="149", "Chromium";v="149", "Not)A;Brand";v="24"',
  'sec-ch-ua-mobile': '?1',
  'accept': '*/*',
  'origin': 'https://downr.org',
  'referer': 'https://downr.org/'
}

async function downr(url) {
  const analyticsRes = await axios.get('https://downr.org/.netlify/functions/analytics', {
    headers: baseHeaders
  })

  const setCookieHeaders = analyticsRes.headers['set-cookie']
  const activeCookies = []
  if (setCookieHeaders) {
    activeCookies.push(...setCookieHeaders.map(c => c.split(';')[0]))
  }

  if (activeCookies.length === 0) {
    throw new Error("No se pudo obtener la cookie 'sess' del endpoint de analytics")
  }

  const postHeaders = {
    ...baseHeaders,
    'content-type': 'application/json',
    'sec-fetch-site': 'same-origin',
    'sec-fetch-mode': 'cors',
    'sec-fetch-dest': 'empty',
    'cookie': activeCookies.join('; ')
  }

  const response = await axios.post('https://downr.org/.netlify/functions/bbc', {
    url
  }, { headers: postHeaders })

  return response.data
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

  // GET /download/downr?url=...
  app.get('/download/aio/v2', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const cached = getCache(url)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await downr(url)

      setCache(url, data)

      res.json({ status: true, data })

    } catch (err) {
      if (err.response) {
        return res.json({ status: false, message: err.response.data })
      }
      res.json({ status: false, message: err.message })
    }
  })
}
