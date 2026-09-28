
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

  // Parsea "166s (2:46)" | "2m 46s" | "2:46" | "166"
  function parseDuration(input) {
    if (!input) return { minutes: 0, seconds: 0 }
    const s = String(input)

    // "2:46" o "166s (2:46)"
    const colon = s.match(/(\d+):(\d+)/)
    if (colon) return { minutes: parseInt(colon[1]), seconds: parseInt(colon[2]) }

    // "2m 46s"
    const mMatch = s.match(/(\d+)\s*m/i)
    const sMatch = s.match(/(\d+)\s*s/i)
    if (mMatch || sMatch) {
      const min = mMatch ? parseInt(mMatch[1]) : 0
      const sec = sMatch ? parseInt(sMatch[1]) : 0
      if (!mMatch && sec >= 60) {
        return { minutes: Math.floor(sec / 60), seconds: sec % 60 }
      }
      return { minutes: min, seconds: sec }
    }

    // Solo número (segundos)
    const only = parseInt(s)
    if (!isNaN(only)) return { minutes: Math.floor(only / 60), seconds: only % 60 }

    return { minutes: 0, seconds: 0 }
  }

  function formatDuration(input) {
    const { minutes, seconds } = parseDuration(input)
    let result = ''

    if (minutes > 0) result += `${minutes} minuto${minutes > 1 ? 's' : ''}`
    if (seconds > 0) {
      if (result) result += ', '
      result += `${seconds} segundo${seconds > 1 ? 's' : ''}`
    }

    return result || '0 segundos'
  }

  app.get('/api/play/deezer', async (req, res) => {
    try {
      const { q } = req.query

      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })

      const cached = getCache(q)
      if (cached) return res.json({ status: true, cached: true, result: cached })

      // 1. Search
      const search = await axios.get(`${req.protocol}://${req.get('host')}/search/deezer`, {
        params: { q, limit: 1 },
        headers: HEADERS
      })

      const track = search.data?.data?.[0]
      if (!track) return res.json({ status: false, message: 'No se encontraron resultados para esa busqueda' })

      // 2. Upload cover
      const uploadCover = await axios.get(`${req.protocol}://${req.get('host')}/api/files`, {
        params: { url: track.thumbnail },
        headers: HEADERS
      })

      // 3. Download
      const download = await axios.get(`${req.protocol}://${req.get('host')}/download/deezer`, {
        params: { url: track.link },
        headers: HEADERS
      })

      const downloadLink = download.data?.data?.downloadUrl
      if (!downloadLink) return res.json({ status: false, message: 'No se pudo obtener el link de descarga' })

      // 4. Upload audio
      const uploadAudio = await axios.get(`${req.protocol}://${req.get('host')}/api/files`, {
        params: { url: downloadLink },
        headers: HEADERS
      })

      const result = {
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: formatDuration(track.duration || download.data?.data?.duration),
        releaseDate: track.date || download.data?.data?.releaseDate,
        thumbnail: uploadCover.data?.data?.dl || track.thumbnail,
        link: track.link,
        quality: download.data?.data?.quality || 'MP3_128',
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