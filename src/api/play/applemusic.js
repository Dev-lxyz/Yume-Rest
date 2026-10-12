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

    // Si viene en formato "4:09" o "240" (segundos)
    if (/^\d+$/.test(durationStr)) {
      const total = parseInt(durationStr)
      const minutes = Math.floor(total / 60)
      const seconds = total % 60
      return formatDuration(`${minutes}:${seconds}`)
    }

    const parts = durationStr.split(':')
    const minutes = parseInt(parts[0])
    const seconds = parseInt(parts[1] || 0)

    let result = ''
    if (minutes > 0) result += `${minutes} minuto${minutes > 1 ? 's' : ''}`
    if (seconds > 0) {
      if (result) result += ', '
      result += `${seconds} segundo${seconds > 1 ? 's' : ''}`
    }
    return result || '0 segundos'
  }

  app.get('/api/play/applemusic', async (req, res) => {
    try {
      const { q } = req.query

      if (!q) return res.json({ status: false, message: '🍎 Falta el parametro ?q=' })

      const cached = getCache(q)
      if (cached) return res.json({ status: true, cached: true, result: cached })

      // 1. Buscar en Apple Music
      const search = await axios.get(`${req.protocol}://${req.get("host")}/search/applemusic`, {
        params: { q, limit: 1 },
        headers: HEADERS
      })

      const track = search.data?.results?.[0]
      if (!track) return res.json({ status: false, message: 'No se encontraron resultados para esa busqueda' })

      // 2. Pedir descarga a aplmate (nuevo formato)
      const download = await axios.get(`${req.protocol}://${req.get("host")}/download/aplmate`, {
        params: { url: track.link },
        headers: HEADERS
      })

      // El nuevo JSON viene en download.data.data
      const data = download.data?.data
      if (!data) return res.json({ status: false, message: 'No se pudo obtener la descarga' })

      // Buscar el link del MP3 dentro de downloads[]
      const mp3 = data.downloads?.find(d => /mp3/i.test(d.label))?.url
                   || data.downloads?.[0]?.url

      if (!mp3) return res.json({ status: false, message: 'No se encontró link MP3' })

      // 3. Subir audio (y cover) a tu host de archivos
      const uploadAudio = await axios.get(`${req.protocol}://${req.get("host")}/api/files`, {
        params: { url: mp3 },
        headers: HEADERS
      })

      // La cover ya viene directo en data.cover, pero por si acaso la subimos
      let image = data.cover || track.cover
      try {
        const uploadCover = await axios.get(`${req.protocol}://${req.get("host")}/api/files`, {
          params: { url: image },
          headers: HEADERS
        })
        image = uploadCover.data?.data?.dl || image
      } catch (_) {}

      const result = {
        title: data.title || track.title,
        artist: data.artist || track.artist,
        album: data.album || track.album,
        duration: formatDuration(data.duration || track.duration),
        genre: track.genre || null,
        date: track.release_date || null,
        image,
        link: track.link,
        download: uploadAudio.data?.data?.dl || mp3,
        size: uploadAudio.data?.data?.size || null
      }

      setCache(q, result)

      res.json({ status: true, result })

    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })
}