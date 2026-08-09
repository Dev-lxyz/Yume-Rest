const axios = require('axios')
const cheerio = require('cheerio')

const cache = new Map()
const CACHE_TTL = 1000 * 60 * 5

function formatDuration(seconds) {
  if (!seconds || isNaN(seconds)) return null
  
  const totalSeconds = Math.floor(seconds)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  
  const parts = []
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? 'hora' : 'horas'}`)
  if (minutes > 0) parts.push(`${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`)
  if (secs > 0 || parts.length === 0) parts.push(`${secs} ${secs === 1 ? 'segundo' : 'segundos'}`)
  
  return parts.join(', ')
}

// ─── Descargar con Spotmate (320kbps) ───
async function spotmateDownload(spotifyUrl) {
  if (cache.has(spotifyUrl)) {
    const cached = cache.get(spotifyUrl)
    if (Date.now() < cached.expire) return cached.data
    cache.delete(spotifyUrl)
  }

  const baseUrl = 'https://spotmate.online'
  
  const session = axios.create({
    baseURL: baseUrl,
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'accept': 'application/json, text/plain, */*',
      'origin': baseUrl,
      'referer': `${baseUrl}/en1`,
      'x-requested-with': 'XMLHttpRequest'
    }
  })

  try {
    // 1. Obtener CSRF & Session Cookie
    const landingPage = await session.get('/en1')
    const cookies = landingPage.headers['set-cookie']?.map(c => c.split(';')[0]).join('; ') || ''
    
    const $ = cheerio.load(landingPage.data)
    const csrfToken = $('meta[name="csrf-token"]').attr('content')

    if (!csrfToken) throw new Error('No se pudo obtener el token de seguridad')

    const authHeaders = {
      'x-csrf-token': csrfToken,
      'cookie': cookies
    }

    // 2. Obtener metadata
    const trackReq = await session.post('/getTrackData', {
      spotify_url: spotifyUrl
    }, { headers: authHeaders })

    const trackData = trackReq.data
    const duration = trackData.duration_ms ? Math.floor(trackData.duration_ms / 1000) : null

    // 3. Convertir
    const convertReq = await session.post('/convert', {
      urls: spotifyUrl
    }, { headers: authHeaders })

    if (convertReq.data.error === false && convertReq.data.url) {
      const result = {
        title: trackData.name || 'Spotify Track',
        artists: trackData.artists?.map(a => a.name).join(', ') || 'Unknown',
        thumbnail: trackData.album?.images?.[0]?.url || null,
        download_url: convertReq.data.url,
        bitrate: '320kbps',
        duration: duration
      }
      
      cache.set(spotifyUrl, { data: result, expire: Date.now() + CACHE_TTL })
      return result
    } else {
      throw new Error(convertReq.data.message || 'Error al procesar descarga')
    }

  } catch (error) {
    throw new Error(error.response?.data?.message || error.message)
  }
}

// ─── Descargar con GamePVZ (128kbps) ───
async function gamepvzDownload(url) {
  if (cache.has(url)) {
    const cached = cache.get(url)
    if (Date.now() < cached.expire) return cached.data
    cache.delete(url)
  }

  const { data } = await axios.post(
    'https://gamepvz.com/api/download/get-url',
    { url },
    {
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      timeout: 20000,
    }
  )

  if (data.code !== 200) throw new Error(data.message || 'Error al descargar')

  const b64 = new URLSearchParams(data.originalVideoUrl.split('?')[1]).get('url')
  const directUrl = Buffer.from(b64, 'base64').toString('utf8')

  const result = { download: directUrl, bitrate: '128kbps' }
  cache.set(url, { data: result, expire: Date.now() + CACHE_TTL })
  return result
}

async function uploadToNexus(directUrl, baseUrl) {
  const { data } = await axios.get(`${baseUrl}/files/spotify`, {
    params: { url: directUrl },
    timeout: 60000,
  })

  if (!data?.status) throw new Error('Error al subir a Nexus')

  const sizeBytes = data.data?.size || 0
  const sizeMB = sizeBytes ? (sizeBytes / 1024 / 1024).toFixed(2) + ' MB' : null

  return {
    dl: data.data?.dl || null,
    size: sizeMB,
  }
}

module.exports = function (app) {

  // ─── Endpoint con selector de calidad ───
  app.get('/api/play/spotify', async (req, res) => {
    try {
      const { q, limit = '1', quality = '320' } = req.query

      const baseUrl = `${req.protocol}://${req.get("host")}`

      if (!q)
        return res.status(400).json({ status: false, message: '❀ Falta el parámetro ?q=' })

      if (!['128', '320'].includes(quality))
        return res.status(400).json({ status: false, message: '❀ Calidad inválida. Usa 128 o 320' })

      const { data } = await axios.get('https://api.delirius.online/search/spotify', {
        params: { q, limit: parseInt(limit) },
        timeout: 15000,
      })

      if (!data?.status)
        return res.status(500).json({ status: false, message: 'No se encontraron resultados' })

      const shadow = await Promise.all(
        (data?.data || []).map(async track => {
          let download = null
          let dl = null
          let size = null
          let bitrate = quality === '320' ? '320kbps' : '128kbps'
          let duration = null

          try {
            if (track.url) {
              let dlData = null

              // Seleccionar descargador según calidad
              if (quality === '320') {
                dlData = await spotmateDownload(track.url)
                download = dlData.download_url || null
                duration = dlData.duration
              } else {
                dlData = await gamepvzDownload(track.url)
                download = dlData.download || null
                duration = track.duration
              }

              if (download) {
                const nexus = await uploadToNexus(download, baseUrl)
                dl = nexus.dl
                size = nexus.size
              }
            }
          } catch (e) {
            console.error(`Error descargando ${track.title}:`, e.message)
          }

          return {
            id: track.id || null,
            title: track.title || null,
            artist: track.artist || null,
            album: track.album || null,
            duration: formatDuration(duration || track.duration),
            bitrate: bitrate,
          //  popularity: track.popularity || null,
            publish: track.publish || null,
            url: track.url || null,
            image: track.image || null,
            size,
            dl,
          }
        })
      )

      return res.json({
        status: true,
        query: q,
        quality: quality,
        total: shadow.length,
        shadow,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}