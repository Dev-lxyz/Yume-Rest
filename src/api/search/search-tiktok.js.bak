/*
 Create: t.me/AwasPhpJir
 RestApis: api.ikyyxd.my.id
 Note: TikTok Search via getdl.space
*/

const axios = require('axios')
const { wrapper } = require('axios-cookiejar-support')
const { CookieJar } = require('tough-cookie')

const BASE_URL = 'https://getdl.space'

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36',
  'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  'Referer': 'https://getdl.space/id/search/tiktok',
  'Origin': 'https://getdl.space'
}

async function searchTikTok(query, count = 10, region = 'ID') {
  // ─── jar por request, evita mezclar sesiones entre usuarios distintos ───
  const jar = new CookieJar()
  const client = wrapper(axios.create({ jar, withCredentials: true, timeout: 15000 }))

  const sessionRes = await client.get(`${BASE_URL}/api/session`, { headers: HEADERS })

  if (!sessionRes.data?.success || !sessionRes.data.sessionId) {
    throw new Error('No se pudo inicializar la sesion: ' + JSON.stringify(sessionRes.data))
  }

  const sessionId = sessionRes.data.sessionId

  const payload = {
    query,
    count,
    cursor: 0,
    region,
    sessionId,
    sortType: 0
  }

  const searchRes = await client.post(`${BASE_URL}/api/search/tiktok`, payload, {
    headers: { ...HEADERS, 'Content-Type': 'application/json' }
  })

  if (searchRes.status !== 200) {
    throw new Error(`El servidor rechazo el request (Status: ${searchRes.status})`)
  }

  if (!searchRes.data?.success) {
    throw new Error(`Error de la API: ${JSON.stringify(searchRes.data)}`)
  }

  const { totalResults, hasMore, videos } = searchRes.data.data

  const results = (videos || []).map((v, i) => ({
    index: i + 1,
    title: v.title,
    duration: `${v.duration}s`,
    play_url: v.playUrl,
    cover_url: v.cover,
    created_at: new Date(v.createdAt).toLocaleString('es-ES')
  }))

  return { total_results: totalResults, has_more: hasMore, data: results }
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

  // GET /search/tiktok2?q=...&count=10&region=ID
  app.get('/search/tiktok', async (req, res) => {
    try {
      const { q, count = 10, region = 'ID' } = req.query
      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })

      const key = `${q}|${count}|${region}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, query: q, ...cached })

      const result = await searchTikTok(q, parseInt(count, 10) || 10, region)

      if (!result.data.length) return res.json({ status: false, message: `No se encontraron resultados para "${q}"` })

      setCache(key, result)

      res.json({ status: true, query: q, ...result })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
