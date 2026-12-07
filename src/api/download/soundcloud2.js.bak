module.exports = function (app) {
  const fs = require('fs')
  const path = require('path')
  const crypto = require('crypto')
  const { Readable } = require('stream')
  const { pipeline } = require('stream/promises')

  const FILES = path.join(__dirname, 'files')
  const CACHE_FILE = path.join(__dirname, '.client_id')
  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  if (!fs.existsSync(FILES)) fs.mkdirSync(FILES, { recursive: true })

  function getCachedClientId() {
    try {
      if (fs.existsSync(CACHE_FILE)) {
        const id = fs.readFileSync(CACHE_FILE, 'utf8').trim()
        if (id && id.length === 32) return id
      }
    } catch {}
    return null
  }

  function saveCachedClientId(id) {
    try {
      fs.writeFileSync(CACHE_FILE, id, 'utf8')
    } catch {}
  }

  async function scrapeClientId() {
    const res = await fetch('https://soundcloud.com', {
      headers: { 'User-Agent': USER_AGENT }
    })

    if (!res.ok) throw new Error('No se pudo acceder a SoundCloud')

    const html = await res.text()
    const scriptRegex = /<script\s+[^>]*src="([^"]+)"/gi
    const scriptUrls = []
    let match

    while ((match = scriptRegex.exec(html)) !== null) {
      scriptUrls.push(match[1])
    }

    for (const url of scriptUrls.reverse()) {
      try {
        const scriptUrl = new URL(url, 'https://soundcloud.com').href
        const scriptRes = await fetch(scriptUrl, {
          headers: { 'User-Agent': USER_AGENT }
        })

        if (!scriptRes.ok) continue

        const code = await scriptRes.text()
        const clientIdMatch =
          code.match(/client_id[:=]"([a-zA-Z0-9]{32})"/i) ||
          code.match(/client_id=([a-zA-Z0-9]{32})/i) ||
          code.match(/client_id:"([a-zA-Z0-9]{32})"/i)

        if (clientIdMatch) {
          const id = clientIdMatch[1]
          saveCachedClientId(id)
          return id
        }
      } catch {}
    }

    throw new Error('No se pudo obtener el client_id')
  }

  async function getClientId(forceRefresh = false) {
    if (!forceRefresh) {
      const cached = getCachedClientId()
      if (cached) return cached
    }
    return scrapeClientId()
  }

  async function callApi(urlBuilder) {
    let clientId = await getClientId()

    try {
      let res = await fetch(urlBuilder(clientId), {
        headers: { 'User-Agent': USER_AGENT }
      })

      if (res.status === 401) {
        clientId = await getClientId(true)
        res = await fetch(urlBuilder(clientId), {
          headers: { 'User-Agent': USER_AGENT }
        })
      }

      if (!res.ok) throw new Error(`SoundCloud API: ${res.status}`)
      return res.json()
    } catch (err) {
      clientId = await getClientId(true)

      const res = await fetch(urlBuilder(clientId), {
        headers: { 'User-Agent': USER_AGENT }
      })

      if (!res.ok) throw new Error(`Error API: ${res.status}`)
      return res.json()
    }
  }

  function getHighResCover(url) {
    if (!url) return 'https://soundcloud.com/images/default_album.png'
    return url.replace('-large.', '-t500x500.')
  }

  async function resolveTrack(url) {
    const data = await callApi(clientId =>
      `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(url)}&client_id=${clientId}`
    )

    if (data.kind === 'playlist') {
      throw new Error('La URL corresponde a una playlist, no a una canción')
    }

    if (data.kind !== 'track') {
      throw new Error('No se encontró una canción válida')
    }

    return data
  }

  async function getDownloadLinks(trackMedia, clientId) {
    if (!trackMedia?.transcodings?.length) {
      throw new Error('La canción no tiene streams disponibles')
    }

    const progressive = trackMedia.transcodings.find(t =>
      t.format?.protocol === 'progressive'
    )

    if (!progressive) {
      throw new Error('Esta canción no dispone de un stream progresivo descargable')
    }

    const res = await fetch(
      `${progressive.url}${progressive.url.includes('?') ? '&' : '?'}client_id=${clientId}`,
      { headers: { 'User-Agent': USER_AGENT } }
    )

    if (!res.ok) throw new Error(`Error al obtener stream: ${res.status}`)

    const data = await res.json()

    if (!data.url) throw new Error('No se obtuvo el enlace del stream')

    return {
      mp3: data.url,
      protocol: progressive.format?.protocol || null,
      mimeType: progressive.format?.mime_type || null
    }
  }

  function getExtension(mime) {
    if (/mpeg|mp3/i.test(mime)) return '.mp3'
    if (/mp4|aac/i.test(mime)) return '.m4a'
    if (/ogg/i.test(mime)) return '.ogg'
    if (/wav/i.test(mime)) return '.wav'
    if (/webm/i.test(mime)) return '.webm'
    return '.audio'
  }

  async function downloadDirect(url) {
    const track = await resolveTrack(url)
    const clientId = await getClientId()
    const downloadLinks = await getDownloadLinks(track.media, clientId)

    const audioRes = await fetch(downloadLinks.mp3, {
      headers: { 'User-Agent': USER_AGENT }
    })

    if (!audioRes.ok || !audioRes.body) {
      throw new Error(`Error descargando audio: ${audioRes.status}`)
    }

    const mime = audioRes.headers.get('content-type') || downloadLinks.mimeType || 'audio/mpeg'
    const ext = getExtension(mime)
    const id = crypto.randomBytes(16).toString('hex')
    const filename = id + ext
    const filepath = path.join(FILES, filename)

    try {
      await pipeline(
        Readable.fromWeb(audioRes.body),
        fs.createWriteStream(filepath)
      )
    } catch (e) {
      try {
        fs.unlinkSync(filepath)
      } catch {}
      throw e
    }

    const stat = fs.statSync(filepath)

    return {
      id,
      title: track.title,
      artist: track.user?.username || 'Unknown Artist',
      cover: getHighResCover(track.artwork_url),
      url: track.permalink_url,
      duration: track.duration,
      duration_seconds: track.duration ? Math.floor(track.duration / 1000) : null,
      genre: track.genre || null,
      description: track.description || null,
      release_date: track.release_date || track.created_at || null,
      likes: track.likes_count || 0,
      plays: track.playback_count || 0,
      reposts: track.reposts_count || 0,
      comments: track.comment_count || 0,
      download: {
        filename,
        size: stat.size,
        size_mb: +(stat.size / 1024 / 1024).toFixed(2),
        mime,
        protocol: downloadLinks.protocol
      },
      dl: `${id}`,
      download_url: null
    }
  }

  app.get('/dl/soundcloud/v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Ingresa una URL de SoundCloud'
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
          message: 'URL de SoundCloud inválida'
        })
      }

      const result = await downloadDirect(url)
      const host = `${req.protocol}://${req.get('host')}`

      result.download_url = `${host}/file/sc/${result.download.filename}`

      return res.json({
        status: true,
        result
      })
    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })

  app.get('/file/sc/:filename', (req, res) => {
    try {
      const filename = req.params.filename

      if (!/^[a-f0-9]{32}\.(mp3|m4a|ogg|wav|webm|audio)$/i.test(filename)) {
        return res.status(400).json({
          status: false,
          message: 'Archivo inválido'
        })
      }

      const filepath = path.join(FILES, filename)

      if (!fs.existsSync(filepath)) {
        return res.status(404).json({
          status: false,
          message: 'Archivo no encontrado'
        })
      }

      const stat = fs.statSync(filepath)

      res.setHeader('Content-Length', stat.size)
      res.setHeader('Content-Disposition', 'attachment; filename="soundcloud' + path.extname(filename) + '"')
      res.setHeader('Content-Type', 'application/octet-stream')

      return res.sendFile(filepath)
    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })
}