/*
 * Tenor Sticker Scraper
 * Base  : https://tenor.com
 * Route : GET /search/tenor
 *
 * Creator : Vellzyy
 * Channel : https://whatsapp.com/channel/0029VbDl6c1KmCPJErq9ox3F
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const API_KEY = 'AIzaSyCZt6SSh5VgVPzD9fhyzG1DprdPRhtoaR4'
  const BASE = 'https://tenor.googleapis.com/v2'

  // Cache 2 min
  const cache = new Map()
  const CACHE_TTL = 2 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  // ============================
  //  GET /search/tenor
  // ============================
  app.get('/search/tenor', async (req, res) => {
    try {
      const { q, query, limit = 50 } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 50, 1), 50)
      const cacheKey = `${keyword}|${lim}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          query: keyword,
          total: cached.length,
          result: cached
        })
      }

      const started = Date.now()
      const url = `${BASE}/search?q=${encodeURIComponent(keyword)}&key=${API_KEY}&client_key=tenor_web&searchfilter=sticker&limit=${lim}`

      const apiRes = await fetch(url)
      if (!apiRes.ok) {
        throw new Error(`HTTP ${apiRes.status}`)
      }

      const data = await apiRes.json()
      if (!data.results) {
        throw new Error('Formato de API cambió o límite alcanzado')
      }

      const result = data.results.map(item => {
        const mf = item.media_formats || {}
        return {
          id: item.id,
          title: item.content_description || null,
          media_url: mf.gif?.url || mf.tinygif?.url || null,
          gif: mf.gif?.url || null,
          tinygif: mf.tinygif?.url || null,
          mp4: mf.mp4?.url || null,
          webm: mf.webm?.url || null,
          webp: mf.webp?.url || null,
          width: mf.gif?.dims?.[0] || mf.tinygif?.dims?.[0] || null,
          height: mf.gif?.dims?.[1] || mf.tinygif?.dims?.[1] || null,
          duration: mf.gif?.duration || null,
          size: mf.gif?.size || null,
          created: item.created || null
        }
      })

      setCache(cacheKey, result)

      res.json({
        status: true,
        cached: false,
        query: keyword,
        limit: lim,
        total: result.length,
        result,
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