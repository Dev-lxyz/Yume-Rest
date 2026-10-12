module.exports = function (app) {
  const axios = require('axios')

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'
  }

  const cache = new Map()
  const CACHE_TTL = 1 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  function formatDuration(durationStr) {
    if (!durationStr) return 'Desconocida'
    const parts = durationStr.split(':')
    const minutes = parseInt(parts[0])
    const seconds = parseInt(parts[1])
    let result = ''
    if (minutes > 0) result += `${minutes} minuto${minutes > 1 ? 's' : ''}`
    if (seconds > 0) {
      if (result) result += ', '
      result += `${seconds} segundo${seconds > 1 ? 's' : ''}`
    }
    return result || '0 segundos'
  }

  function formatSize(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return (bytes / 1024 / 1024).toFixed(2) + ' MB'
  }

  app.get('/api/play/applemusic', async (req, res) => {
    try {
      const { q } = req.query

      if (!q) return res.json({ status: false, message: '🍎 Falta el parametro ?q=' })

      const cached = getCache(q)
      if (cached) return res.json({ status: true, cached: true, result: cached })

      // 1️⃣ SEARCH
      const search = await axios.get(`${req.protocol}://${req.get("host")}/search/applemusic`, {
        params: { q, limit: 1 },
        headers: HEADERS
      })

      const track = search.data?.results?.[0]
      if (!track) return res.json({ status: false, message: 'No se encontraron resultados para esa busqueda' })

      // 2️⃣ MANDAR A APLMATE
      const download = await axios.get(`${req.protocol}://${req.get("host")}/download/aplmate`, {
        params: { url: track.link },
        headers: HEADERS
      })

      const downloadLink = download.data?.data?.downloads?.[0]?.url
      if (!downloadLink) {
        return res.json({
          status: false,
          message: 'No se pudo obtener el link de descarga',
          debug: download.data
        })
      }

      // 3️⃣ OBTENER SIZE
      let size = null
      try {
        const head = await axios.head(downloadLink, { headers: HEADERS })
        const contentLength = head.headers['content-length']
        if (contentLength) size = formatSize(parseInt(contentLength))
      } catch (_) {
        size = null
      }

      // 4️⃣ RESULTADO
      const result = {
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: formatDuration(track.duration),
        genre: track.genre,
        date: track.release_date,
        image: track.cover,
        link: track.link,
        download: downloadLink,
        size
      }

      setCache(q, result)
      res.json({ status: true, result })

    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })
}