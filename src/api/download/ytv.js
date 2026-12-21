import axios from 'axios'

export default function (app) {

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
  const API_BASE = 'http://170.205.28.210:26935'

  const client = axios.create({
    timeout: 120000,
    validateStatus: () => true,
    headers: { 'User-Agent': UA }
  })

  const CACHE_TTL = 60 * 1000
  const cache = new Map()
  const cget = k => { const e = cache.get(k); if (!e || Date.now() > e.exp) { cache.delete(k); return null } return e.value }
  const cset = (k, v) => { cache.set(k, { value: v, exp: Date.now() + CACHE_TTL }); if (cache.size > 300) cache.delete(cache.keys().next().value) }

  function extractVideoId(url) {
    const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/)
    return m ? m[1] : null
  }

  function resolveBase(req) {
    if (API_BASE) return API_BASE.replace(/\/+$/, '')
    return `${req.protocol}://${req.get('host')}`
  }

  async function fetchYourApi(videoId, format, baseUrl) {
    const ytUrl = `https://www.youtube.com/watch?v=${videoId}`
    const res = await client.get(`${baseUrl}/api/dl/youtube`, {
      params: { url: ytUrl, format }
    })
    return res.data
  }

  app.get('/dl/ytv', async (req, res) => {
    try {
      const { url, quality = '720' } = req.query

      if (!url) return res.status(400).json({ status: false, message: 'Falta el paramtero ?url=' })

      const vid = extractVideoId(url)
      if (!vid) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })

      const q = String(quality).replace(/p$/i, '')
      const cacheKey = `ytv:${vid}:${q}`

      const cached = cget(cacheKey)
      if (cached) {
        return res.json({ ...cached, cached: true })
      }

      const baseUrl = resolveBase(req)
      const data = await fetchYourApi(vid, q, baseUrl)

      if (!data?.status || !data?.data) {
        return res.status(500).json({
          status: false,
          message: data?.message || 'Tu API no devolvió datos'
        })
      }

      cset(cacheKey, data)

      return res.json({ ...data, cached: false })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}