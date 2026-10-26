
module.exports = function (app) {
  // Cargar la librería (asegúrate de tenerla instalada)
  let ytdl
  try {
    ytdl = require('ytdl-lite')
  } catch (e) {
    console.error('[ytdl-lite] No instalado. Ejecuta: npm install ytdl-lite')
  }

  // ─── Cache 5 min ───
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

  // ============================
  //  GET /ytdl/search
  // ============================
  app.get('/ytdl/search', async (req, res) => {
    try {
      if (!ytdl) throw new Error('ytdl-lite no instalado en el servidor')

      const { q, query, limit = 10 } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.json({ status: false, message: '❀ Falta parametro ?q=' })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 10, 1), 50)
      const cacheKey = `search::${keyword}::${lim}`

      const cached = getCache(cacheKey)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const started = Date.now()
      const results = await ytdl.search(keyword, { limit: lim })

      const data = { query: keyword, total: results.length, results }
      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /ytdl/info
  // ============================
  app.get('/ytdl/info', async (req, res) => {
    try {
      if (!ytdl) throw new Error('ytdl-lite no instalado en el servidor')

      const { url, q, likes = '1' } = req.query
      const input = url || q

      if (!input) {
        return res.json({ status: false, message: '❀ Falta parametro ?url= o ?q=' })
      }

      const withLikes = String(likes) === '1'
      const cacheKey = `info::${input}::${withLikes}`

      const cached = getCache(cacheKey)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const started = Date.now()
      const info = await ytdl.getInfo(input, { likes: withLikes })

      setCache(cacheKey, info)

      res.json({
        status: true,
        cached: false,
        data: info,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /ytdl/playlist
  // ============================
  app.get('/ytdl/playlist', async (req, res) => {
    try {
      if (!ytdl) throw new Error('ytdl-lite no instalado en el servidor')

      const { url, id, limit = 100, all = '0' } = req.query
      const input = url || id

      if (!input) {
        return res.json({ status: false, message: '❀ Falta parametro ?url= o ?id=' })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 100, 1), 500)
      const allItems = String(all) === '1'
      const cacheKey = `playlist::${input}::${lim}::${allItems}`

      const cached = getCache(cacheKey)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const started = Date.now()
      const playlist = await ytdl.getPlaylist(input, { limit: lim, all: allItems })

      setCache(cacheKey, playlist)

      res.json({
        status: true,
        cached: false,
        data: playlist,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /ytdl/mp3
  // ============================
  app.get('/ytdl/mp3', async (req, res) => {
    try {
      if (!ytdl) throw new Error('ytdl-lite no instalado en el servidor')

      const { url, q } = req.query
      const input = url || q

      if (!input) {
        return res.json({ status: false, message: '❀ Falta parametro ?url= o ?q=' })
      }

      const started = Date.now()
      const song = await ytdl.ytmp3(input)

      res.json({
        status: true,
        data: {
          id: song.id,
          title: song.title,
          author: song.author,
          duration: song.duration,
          thumbnail: song.thumbnail,
          url: song.url,
          quality: song.quality,
          type: song.type,
          path: song.path
        },
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /ytdl/mp4
  // ============================
  app.get('/ytdl/mp4', async (req, res) => {
    try {
      if (!ytdl) throw new Error('ytdl-lite no instalado en el servidor')

      const { url, q, quality = 'best' } = req.query
      const input = url || q

      if (!input) {
        return res.json({ status: false, message: '❀ Falta parametro ?url= o ?q=' })
      }

      const started = Date.now()
      const video = await ytdl.ytmp4(input, quality)

      res.json({
        status: true,
        data: video,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}