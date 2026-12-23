import axios from 'axios'

export default function (app) {

  const BASE = 'https://shinobu-uzuki.vercel.app/api/search/shorts'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    headers: { 'User-Agent': UA }
  })

  const CACHE_TTL = 60 * 1000
  const cache = new Map()
  const cget = k => { const e = cache.get(k); if (!e || Date.now() > e.exp) { cache.delete(k); return null } return e.value }
  const cset = (k, v) => { cache.set(k, { value: v, exp: Date.now() + CACHE_TTL }); if (cache.size > 200) cache.delete(cache.keys().next().value) }

  app.get('/search/youtube/shorts', async (req, res) => {
    try {
      const { q, query } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.status(400).json({
          status: false,
          message: 'Falta el paramtero ?q= (búsqueda)'
        })
      }

      const cacheKey = `shorts:${keyword.toLowerCase().trim()}`
      const cached = cget(cacheKey)

      if (cached) {
        return res.json({
          status: true,
          cached: true,
          ...cached
        })
      }

      const started = Date.now()

      const response = await client.get(BASE, {
        params: { q: keyword }
      })

      if (response.status < 200 || response.status >= 300) {
        return res.status(response.status).json({
          status: false,
          message: `HTTP ${response.status}`
        })
      }

      const data = response.data

      if (!data || !Array.isArray(data.results)) {
        return res.json({
          status: false,
          message: 'Respuesta inválida de Shinobu'
        })
      }

      const results = data.results.map(item => ({
        type: item.type || 'short',
        videoId: item.videoId || null,
        title: item.title || null,
        url: item.url || (item.videoId ? `https://www.youtube.com/shorts/${item.videoId}` : null),
        views: item.views ?? null,
        thumbnail: item.thumbnail || (item.videoId ? `https://i.ytimg.com/vi/${item.videoId}/frame0.jpg` : null)
      }))

      const payload = {
        query: data.query || keyword,
        type: data.type || 'shorts',
        total: data.total ?? results.length,
        results
      }

      cset(cacheKey, payload)

      return res.json({
        status: true,
        cached: false,
        ...payload,
        time_ms: Date.now() - started
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}