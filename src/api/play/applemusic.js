module.exports = function (app) {
  const axios = require('axios')

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'
  }

  // ─── Cache 1 minuto ───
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

    const parts = String(durationStr).split(':')
    const minutes = parseInt(parts[0]) || 0
    const seconds = parseInt(parts[1]) || 0

    let result = ''

    if (minutes > 0) result += `${minutes} minuto${minutes > 1 ? 's' : ''}`
    if (seconds > 0) {
      if (result) result += ', '
      result += `${seconds} segundo${seconds > 1 ? 's' : ''}`
    }

    return result || '0 segundos'
  }

  // Extrae el MP3 del nuevo JSON de aplmate
  function extractMp3FromNewFormat(data) {
    const track = data?.tracks?.[0]
    if (!track) return null

    return {
      downloadLink: track.download_url || null,
      coverLink: track.cover_hd || track.cover || null,
      track: {
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: track.duration,
        cover: track.cover,
        link: track.permalink
      }
    }
  }

  // Extrae del formato viejo (por si el server cambia)
  function extractFromOldFormat(data) {
    return {
      downloadLink: data?.result?.download_link || null,
      coverLink: data?.result?.cover || null,
      track: null
    }
  }

  app.get('/api/play/applemusic', async (req, res) => {
    try {
      const { q } = req.query

      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })

      const cached = getCache(q)
      if (cached) return res.json({ status: true, cached: true, result: cached })

      const base = `${req.protocol}://${req.get('host')}`

      // 1. Buscar en Apple Music
      const search = await axios.get(`${base}/search/applemusic`, {
        params: { q, limit: 1 },
        headers: HEADERS
      })

      const track = search.data?.results?.[0]
      if (!track) {
        return res.json({ status: false, message: 'No se encontraron resultados para esa busqueda' })
      }

      // 2. Intentar con aplmate (formato nuevo)
      let downloadLink = null
      let coverHd = null
      let aplmateTrack = null

      try {
        const download = await axios.get(`${base}/download/aplmate`, {
          params: { url: track.link },
          headers: HEADERS
        })

        const aplData = download.data?.data

        // Probar formato NUEVO primero
        const newFormat = extractMp3FromNewFormat(aplData)
        if (newFormat?.downloadLink) {
          downloadLink = newFormat.downloadLink
          coverHd = newFormat.coverLink
          aplmateTrack = newFormat.track
        } else {
          // Fallback a formato viejo
          const oldFormat = extractFromOldFormat(download.data)
          if (oldFormat.downloadLink) {
            downloadLink = oldFormat.downloadLink
            coverHd = oldFormat.coverLink
          }
        }
      } catch (e) {
        // Si aplmate falla, intentar con applemusic (servidor alterno)
        try {
          const alt = await axios.get(`${base}/download/applemusic`, {
            params: { url: track.link },
            headers: HEADERS
          })

          const altData = alt.data?.data
          if (altData?.dl_url) {
            downloadLink = altData.dl_url
            coverHd = altData.thumbnail || track.cover
          }
        } catch {}
      }

      if (!downloadLink) {
        return res.json({
          status: false,
          message: 'No se pudo obtener el link de descarga de ningún servidor'
        })
      }

      // 3. Upload cover + audio en paralelo
      const finalCover = coverHd || track.cover

      const [uploadCover, uploadAudio] = await Promise.all([
        axios.get(`${base}/api/files`, {
          params: { url: finalCover },
          headers: HEADERS
        }).catch(() => ({ data: { data: {} } })),

        axios.get(`${base}/api/files`, {
          params: { url: downloadLink },
          headers: HEADERS
        }).catch(() => ({ data: { data: {} } }))
      ])

      // 4. Armar resultado (prioriza los datos del aplmate si vienen)
      const result = {
        title: aplmateTrack?.title || track.title,
        artist: aplmateTrack?.artist || track.artist,
        album: aplmateTrack?.album || track.album,
        duration: formatDuration(aplmateTrack?.duration || track.duration),
        genre: track.genre,
        date: track.release_date,
        image: uploadCover.data?.data?.dl || finalCover,
        link: aplmateTrack?.link || track.link,
        download: uploadAudio.data?.data?.dl || downloadLink,
        size: uploadAudio.data?.data?.size || null
      }

      setCache(q, result)

      res.json({ status: true, result })

    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })
}