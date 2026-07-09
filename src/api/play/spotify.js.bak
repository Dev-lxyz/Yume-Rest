const axios = require('axios')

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

async function spotifyDownload(url) {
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

  if (data.code !== 200) throw new Error(data.message || 'failed to download')

  const b64 = new URLSearchParams(data.originalVideoUrl.split('?')[1]).get('url')
  const directUrl = Buffer.from(b64, 'base64').toString('utf8')

  const result = { download: directUrl }
  cache.set(url, { data: result, expire: Date.now() + CACHE_TTL })
  return result
}

async function uploadToNexus(directUrl, baseUrl) {
  const { data } = await axios.get(`${baseUrl}/api/files`, {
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

  app.get('/api/play/spotify', async (req, res) => {
    try {
      const { q, limit = '1' } = req.query

      const baseUrl = `https://school-anime.onrender.com`

      if (!q)
        return res.status(400).json({ status: false, message: '❀ Falta el parámetro ?q=' })

      const { data } = await axios.get('https://api.delirius.store/search/spotify', {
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

          try {
            if (track.url) {
              const dlData = await spotifyDownload(track.url)
              download = dlData.download || null

              if (download) {
                const nexus = await uploadToNexus(download, baseUrl)
                dl = nexus.dl
                size = nexus.size
              }
            }
          } catch {}

          return {
            id: track.id || null,
            title: track.title || null,
            artist: track.artist || null,
            album: track.album || null,
            duration: formatDuration(track.duration),
            bitrate: '128kbps',
            popularity: track.popularity || null,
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
        total: shadow.length,
        shadow,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}
