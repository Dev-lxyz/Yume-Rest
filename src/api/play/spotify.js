const axios = require('axios')

const cache = new Map()
const CACHE_TTL = 1000 * 60 * 5

const NEXUS = 'https://nexus-light.onrender.com'

// ─── Download directo de spotify ──────────────────────────────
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

// ─── Upload a Nexus ───────────────────────────────────────────
async function uploadToNexus(directUrl) {
  const { data } = await axios.get(`${NEXUS}/api/files`, {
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

      if (!q)
        return res.status(400).json({ status: false, message: 'Falta ?q=' })

      const { data } = await axios.get('https://api.delirius.store/search/spotify', {
        params: { q, limit: parseInt(limit) },
        timeout: 15000,
      })

      if (!data?.status)
        return res.status(500).json({ status: false, message: 'No se encontraron resultados' })

      const results = await Promise.all(
        (data?.data || []).map(async track => {
          let download = null
          let dl = null
          let size = null

          try {
            if (track.url) {
              const dlData = await spotifyDownload(track.url)
              download = dlData.download || null

              if (download) {
                const nexus = await uploadToNexus(download)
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
            duration: track.duration || null,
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
        total: results.length,
        results,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}