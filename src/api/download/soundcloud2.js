module.exports = function (app) {
  const BASE = 'https://api-v2.soundcloud.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  let cachedClientId = null
  let clientIdExpires = 0

  async function getClientId() {
    if (cachedClientId && Date.now() < clientIdExpires) return cachedClientId

    const home = await fetch('https://soundcloud.com/', {
      headers: { 'user-agent': UA }
    })

    const html = await home.text()
    const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)]
      .map(x => x[1])
      .filter(x => x.includes('/assets/'))

    for (const src of scripts) {
      try {
        const js = await fetch(src.startsWith('http') ? src : `https://soundcloud.com${src}`, {
          headers: { 'user-agent': UA }
        }).then(r => r.text())

        const match = js.match(/client_id\s*[:=]\s*["']([a-zA-Z0-9]{32})["']/)
          || js.match(/["']client_id["']\s*:\s*["']([a-zA-Z0-9]{32})["']/)

        if (match) {
          cachedClientId = match[1]
          clientIdExpires = Date.now() + 6 * 60 * 60 * 1000
          return cachedClientId
        }
      } catch {}
    }

    throw new Error('No se pudo obtener el Client ID de SoundCloud')
  }

  async function scFetch(url, clientId) {
    const res = await fetch(url, {
      headers: { 'user-agent': UA },
      redirect: 'follow'
    })

    if (!res.ok) throw new Error(`SoundCloud HTTP ${res.status}`)
    return res.json()
  }

  async function resolveTrack(url, clientId) {
    const endpoint = `${BASE}/resolve?url=${encodeURIComponent(url)}&client_id=${clientId}`
    return scFetch(endpoint, clientId)
  }

  async function getStream(track, clientId) {
    const transcodings = track.media?.transcodings || []

    const progressive = transcodings.find(t =>
      t.format?.protocol === 'progressive'
    )

    const selected = progressive || transcodings.find(t =>
      t.format?.protocol === 'hls' &&
      /audio\/mpeg|audio\/mp3/i.test(t.format?.mime_type || '')
    ) || transcodings.find(t =>
      t.format?.protocol === 'hls'
    )

    if (!selected) throw new Error('No hay stream disponible para esta canción')

    const streamInfo = await scFetch(
      `${selected.url}${selected.url.includes('?') ? '&' : '?'}client_id=${clientId}`,
      clientId
    )

    return {
      url: streamInfo.url,
      protocol: selected.format?.protocol || null,
      mime_type: selected.format?.mime_type || null,
      preset: selected.format?.preset || null
    }
  }

  app.get('/dl/soundcloud/v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      let parsed
      try {
        parsed = new URL(url)
      } catch {
        return res.status(400).json({
          status: false,
          message: 'URL inválida'
        })
      }

      if (!['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'].includes(parsed.hostname)) {
        return res.status(400).json({
          status: false,
          message: 'URL no válida de SoundCloud'
        })
      }

      const clientId = await getClientId()
      const track = await resolveTrack(url, clientId)

      if (!track || track.kind !== 'track') {
        return res.status(400).json({
          status: false,
          message: 'La URL no corresponde a una canción válida'
        })
      }

      const stream = await getStream(track, clientId)

      return res.json({
        status: true,
        result: {
          title: track.title || null,
          artist: track.user?.username || null,
          author: track.user?.username || null,
          author_url: track.user?.permalink_url || null,
          author_avatar: track.user?.avatar_url || null,
          thumbnail: track.artwork_url || track.user?.avatar_url || null,
          duration: track.duration || null,
          duration_seconds: track.duration ? Math.floor(track.duration / 1000) : null,
          genre: track.genre || null,
          tags: track.tag_list || null,
          description: track.description || null,
          release_date: track.release_date || track.created_at || null,
          permalink: track.permalink_url || url,
          track_id: track.id || null,
          likes: track.likes_count || 0,
          plays: track.playback_count || 0,
          reposts: track.reposts_count || 0,
          comments: track.comment_count || 0,
          stream: {
            protocol: stream.protocol,
            mime_type: stream.mime_type,
            preset: stream.preset,
            url: stream.url
          },
          dl: stream.url
        }
      })
    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })
}