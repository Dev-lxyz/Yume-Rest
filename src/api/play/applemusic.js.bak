module.exports = function (app) {
  const axios = require('axios')

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'
  }

  // ─── Cache 5 minutos ───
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

    if (minutes > 0) {
      result += `${minutes} minuto${minutes > 1 ? 's' : ''}`
    }

    if (seconds > 0) {
      if (result) result += ', '
      result += `${seconds} segundo${seconds > 1 ? 's' : ''}`
    }

    return result || '0 segundos'
  }

  app.get('/api/play/applemusic', async (req, res) => {
    try {
      const { q } = req.query

      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })

      const cached = getCache(q)
      if (cached) return res.json({ status: true, cached: true, result: cached })

      const search = await axios.get(`${req.protocol}://${req.get("host")}/search/applemusic`, {
        params: { q, limit: 1 },
        headers: HEADERS
      })

      const track = search.data?.results?.[0]
      if (!track) return res.json({ status: false, message: 'No se encontraron resultados para esa busqueda' })

      // Download
      const download = await axios.get(`${req.protocol}://${req.get("host")}/download/aplmate`, {
        params: { url: track.link },
        headers: HEADERS
      })

      const aplData = download.data?.data
      if (!aplData) return res.json({ status: false, message: 'No se pudo obtener el link de descarga' })

      // Nuevo JSON: downloads es un array con label/url
      const mp3Item = aplData.downloads?.find(d => /download mp3/i.test(d.label || ''))
      const coverItem = aplData.downloads?.find(d => /cover/i.test(d.label || ''))

      const downloadLink = mp3Item?.url
      if (!downloadLink) return res.json({ status: false, message: 'No se pudo obtener el link de descarga' })

      const coverLink = coverItem?.url || aplData.cover || track.cover

      // Upload cover
      const uploadCover = await axios.get(`${req.protocol}://${req.get("host")}/api/files`, {
        params: { url: coverLink },
        headers: HEADERS
      })

      // Upload audio
      const uploadAudio = await axios.get(`${req.protocol}://${req.get("host")}/api/files`, {
        params: { url: downloadLink },
        headers: HEADERS
      })

      const result = {
        title: aplData.title || track.title,
        artist: aplData.artist || track.artist,
        album: aplData.album || track.album,
        duration: formatDuration(aplData.duration || track.duration),
        genre: track.genre,
        date: track.release_date,
        apple_id: aplData.apple_id || null,
        image: uploadCover.data?.data?.dl || coverLink,
        link: aplData.source || track.link,
        download: uploadAudio.data?.data?.dl || null,
        size: uploadAudio.data?.data?.size || null
      }

      setCache(q, result)

      res.json({ status: true, result })

    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })
}