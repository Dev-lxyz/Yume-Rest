const axios = require('axios')

const HEADERS = {
  'Content-Type': 'application/json',
  'User-Agent': 'Mozilla/5.0',
}

const sleep = ms => new Promise(r => setTimeout(r, ms))

// ─── Download track ───────────────────────────────────────────
async function downloadTrack(trackUrl) {
  const { data } = await axios.post(
    'https://spotyloader.com/api/spotify/track',
    { url: trackUrl },
    { headers: HEADERS, timeout: 15000 }
  )

  const trackId = data.jobId
  if (!trackId) throw new Error('No se obtuvo jobId del servidor')

  for (let i = 0; i < 20; i++) {
    await sleep(3000)

    const { data: status } = await axios.get(
      `https://spotyloader.com/api/spotify/track/status/${trackId}`,
      { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 15000 }
    )

    if (status.status === 'ready' || status.status === 'success') {
      const downloadUrl = status.downloadLink || status.downloadUrl || status.post?.download_url
      if (downloadUrl) {
        return {
          success: true,
          download_url: downloadUrl,
          metadata: status.post ? {
            title: status.post.name || null,
            artist: status.post.artist || null,
            album: status.post.album || null,
            image: status.post.image || null,
          } : null,
        }
      }
    } else if (status.status === 'error' || status.status === 'failed') {
      throw new Error('Conversión fallida en el servidor')
    }
  }

  throw new Error('Timeout esperando la conversión')
}

// ─── Album / Playlist ─────────────────────────────────────────
async function downloadCollection(url, type) {
  const { data } = await axios.post(
    `https://spotyloader.com/api/spotify/${type}`,
    { url },
    { headers: HEADERS, timeout: 20000 }
  )

  const tracks = data.post?.tracks || []
  if (!tracks.length) throw new Error(`No se encontraron tracks en el ${type}`)

  const results = []
  const batchSize = 3

  for (let i = 0; i < tracks.length; i += batchSize) {
    const batch = tracks.slice(i, i + batchSize)
    const batchResults = await Promise.allSettled(
      batch.map(track => downloadTrack(track.url))
    )

    for (const r of batchResults) {
      if (r.status === 'fulfilled') results.push(r.value)
      else results.push({ success: false, error: r.reason?.message })
    }

    if (i + batchSize < tracks.length) await sleep(2000)
  }

  return {
    type,
    title: data.post?.name || null,
    total: tracks.length,
    results,
  }
}

// ─── Endpoints ────────────────────────────────────────────────
module.exports = function (app) {

  // 🎵 TRACK
  // GET /download/spotify?url=https://open.spotify.com/track/xxx
  app.get('/download/spotify/v4', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      if (!url.includes('spotify.com'))
        return res.status(400).json({ status: false, message: 'URL debe ser de Spotify' })

      // Album o playlist
      if (url.includes('/album/') || url.includes('/playlist/')) {
        const type = url.includes('/album/') ? 'album' : 'playlist'
        const result = await downloadCollection(url, type)
        return res.json({ status: true, ...result })
      }

      // Track individual
      const result = await downloadTrack(url)
      return res.json({ status: true, ...result })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}