/*
# Scrape : Sticker Telegram Search
# Url : https://www.sigstick.com
*/
const axios = require('axios')

async function searchSigStickStickers(keyword) {
  const buildId = 'xmei9-YDoRstbl8UC-wWt' // build id next.js, puede cambiar en cualquier momento
  const apiUrl = `https://www.sigstick.com/_next/data/${buildId}/stickers.json`

  const response = await axios.get(apiUrl, {
    params: { keyword },
    headers: {
      'x-nextjs-data': '1',
      'Accept': 'application/json',
    },
  })

  const packs = response.data?.pageProps?.packs || []

  if (packs.length === 0) {
    throw new Error('Tidak ada hasil ditemukan untuk keyword tersebut')
  }

  return packs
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

  // GET /search/sigstick?q=Spider-Man
  app.get('/sticker/search/telegram', async (req, res) => {
    try {
      const { q } = req.query
      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })

      const key = `sigstick:${q}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const packs = await searchSigStickStickers(q)

      setCache(key, packs)

      res.json({ status: true, count: packs.length, data: packs })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
