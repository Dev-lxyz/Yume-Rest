module.exports = function (app) {
  const SEARCH_URL   = 'https://spotsaver.net/api/spotify/'
  const DOWNLOAD_URL = 'https://spotsaver.net/api/download/'
  const TIMEOUT      = 30000

  async function getYouTubeVideoId(query) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 10000)

    try {
      const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36'
        },
        signal: controller.signal
      })
      const html  = await res.text()
      const match = html.match(/"videoId"\s*:\s*"([a-zA-Z0-9_-]{11})"/)
      return match ? match[1] : null
    } catch {
      return null
    } finally {
      clearTimeout(timer)
    }
  }

  async function requestApi(spotifyUrl) {
    if (!spotifyUrl || typeof spotifyUrl !== 'string' || !spotifyUrl.trim()) {
      throw new Error('La URL de Spotify no puede estar vacía.')
    }

    const cleanUrl   = spotifyUrl.trim()
    const controller = new AbortController()
    const timer      = setTimeout(() => controller.abort(), TIMEOUT)

    try {
      const headers = {
        'Accept': 'application/json, text/plain, */*',
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36',
        'Referer': 'https://spotsaver.net/',
        'Origin': 'https://spotsaver.net'
      }

      const searchRes = await fetch(`${SEARCH_URL}?url=${encodeURIComponent(cleanUrl)}`, {
        method: 'GET',
        headers,
        signal: controller.signal
      })

      const rawSearch = await searchRes.text()
      let searchData  = null
      try { searchData = JSON.parse(rawSearch) } catch {}

      if (!searchRes.ok) throw new Error(`API Search Error: HTTP ${searchRes.status}`)
      if (!searchData || !searchData.items || searchData.items.length === 0) {
        throw new Error('Canción no encontrada.')
      }

      const track     = searchData.items[0]
      const fullTitle = `${track.title} - ${track.artist}`

      let videoId = track.videoId
      if (!videoId) videoId = await getYouTubeVideoId(fullTitle)
      if (!videoId) throw new Error('No se pudo obtener el YouTube Video ID.')

      const dlRes = await fetch(DOWNLOAD_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          videoId,
          candidateIds: track.candidateIds || [],
          format: 'mp3',
          title: fullTitle,
          licenseKey: null
        }),
        signal: controller.signal
      })

      const rawDl = await dlRes.text()
      let dlData  = null
      try { dlData = JSON.parse(rawDl) } catch {}

      if (!dlRes.ok) throw new Error(`API Download Error: HTTP ${dlRes.status}`)

      return {
        status: true,
        metadata: {
          title: track.title,
          artist: track.artist,
          album: track.album || '-',
          duration: track.duration
            ? `${Math.floor(track.duration / 60)}:${String(track.duration % 60).padStart(2, '0')}`
            : '-',
          thumbnail: track.thumbnail,
          previewUrl: track.previewUrl,
          videoId,
          dl: dlData?.downloadUrl || dlData?.mediaUrl || dlData?.url || null,
        fileName: dlData?.filename || null
        },
      }
    } finally {
      clearTimeout(timer)
    }
  }

  app.get('/download/spotify/v3', async (req, res) => {
    const { url } = req.query

    if (!url) {
      return res.json({ status: false, message: '❀ Falta el parámetro ?url=' })
    }

    try {
      const data = await requestApi(url)
      res.json(data)
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}