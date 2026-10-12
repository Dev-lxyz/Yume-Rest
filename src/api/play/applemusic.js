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

  // Extrae el link de descarga del nuevo formato de aplmate
  function extractDownloadLink(data) {
    // Formato nuevo: data.downloads[] con label "Download MP3"
    if (data?.downloads && Array.isArray(data.downloads)) {
      const mp3 = data.downloads.find(d => 
        d.label && d.label.toLowerCase().includes('mp3')
      )
      if (mp3?.url) return mp3.url
      // fallback: primer item
      if (data.downloads[0]?.url) return data.downloads[0].url
    }

    // Formato viejo (compatibilidad)
    if (data?.download_link) return data.download_link
    if (data?.result?.download_link) return data.result.download_link
    if (data?.url) return data.url

    return null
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

      // Upload cover
      const uploadCover = await axios.get(`${req.protocol}://${req.get("host")}/api/files`, {
        params: { url: track.cover },
        headers: HEADERS
      })

      // Download
      const download = await axios.get(`${req.protocol}://${req.get("host")}/download/aplmate`, {
        params: { url: track.link },
        headers: HEADERS
      })

      // 🔥 FIX: el nuevo JSON viene en download.data.data.downloads[]
      const downloadData = download.data?.data || download.data?.result || download.data
      const downloadLink = extractDownloadLink(downloadData)

      if (!downloadLink) return res.json({ status: false, message: 'No se pudo obtener el link de descarga' })

      // Upload audio
      const uploadAudio = await axios.get(`${req.protocol}://${req.get("host")}/api/files`, {
        params: { url: downloadLink },
        headers: HEADERS
      })

      // 🔥 FIX: el nuevo /api/files devuelve data.data.dl y data.data.size
      const audioData = uploadAudio.data?.data || {}
      const finalAudioUrl = audioData.dl || audioData.url || downloadLink

      const result = {
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: formatDuration(track.duration),
        genre: track.genre,
        date: track.release_date,
        image: uploadCover.data?.data?.dl || uploadCover.data?.data?.url || track.cover,
        link: track.link,
        download: finalAudioUrl,
        size: audioData.size || null
      }

      setCache(q, result)

      res.json({ status: true, result })

    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })
}