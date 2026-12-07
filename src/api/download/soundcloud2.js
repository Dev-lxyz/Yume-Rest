const fs = require('fs')
const path = require('path')
const os = require('os')
const { spawn } = require('child_process')
const axios = require('axios')
const { pipeline } = require('stream/promises')

module.exports = function (app) {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
  const TMP = process.env.TMP_DIR || os.tmpdir()

  let cachedClientId = null
  let clientIdExpiry = 0

  function msToTime(ms) {
    if (!ms) return '0:00'
    const mm = Math.floor(ms / 60000)
    const ss = Math.floor((ms % 60000) / 1000).toString().padStart(2, '0')
    return `${mm}:${ss}`
  }

  function isSoundCloudUrl(url) {
    try {
      const u = new URL(url)
      return /(^|\.)soundcloud\.com$/i.test(u.hostname)
    } catch {
      return false
    }
  }

  async function getClientId() {
    if (cachedClientId && Date.now() < clientIdExpiry) return cachedClientId

    const html = await axios.get('https://soundcloud.com', {
      headers: { 'user-agent': UA },
      timeout: 20000
    }).then(r => r.data)

    const scripts = [...String(html).matchAll(/src="(https:\/\/a-v2\.sndcdn\.com\/assets\/[^"]+\.js)"/g)].map(m => m[1])
    if (!scripts.length) throw new Error('No se encontraron scripts de SoundCloud')

    for (const s of scripts.slice(-3)) {
      try {
        const js = await axios.get(s, { headers: { 'user-agent': UA }, timeout: 20000 }).then(r => r.data)
        const match = String(js).match(/client_id:"([a-zA-Z0-9]+)"/)
        if (match) {
          cachedClientId = match[1]
          clientIdExpiry = Date.now() + 30 * 60 * 1000
          return cachedClientId
        }
      } catch {}
    }

    throw new Error('No se pudo obtener client_id de SoundCloud')
  }

  async function resolveTrack(url, clientId) {
    const r = await axios.get(`https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(url)}&client_id=${clientId}`, {
      headers: { 'user-agent': UA },
      timeout: 20000
    })
    return r.data
  }

  // Convierte .mp4 (hls concat) a .mp3 usando ffmpeg (buffer → buffer)
  function convertToMp3(inputBuffer) {
    return new Promise((resolve, reject) => {
      const proc = spawn('ffmpeg', [
        '-y', '-i', 'pipe:0', '-vn',
        '-c:a', 'libmp3lame', '-q:a', '2',
        '-f', 'mp3', 'pipe:1'
      ], { stdio: ['pipe', 'pipe', 'pipe'] })

      const chunks = []
      let stderr = ''

      proc.stdout.on('data', c => chunks.push(c))
      proc.stderr.on('data', c => { stderr += c.toString() })

      proc.on('error', err => {
        reject(new Error('ffmpeg no está instalado: ' + err.message))
      })

      proc.on('close', code => {
        if (code !== 0) {
          const tail = stderr.split('\n').filter(l => l.trim()).slice(-5).join('\n')
          return reject(new Error('ffmpeg falló: ' + tail))
        }
        if (!chunks.length) return reject(new Error('ffmpeg no produjo audio'))
        resolve(Buffer.concat(chunks))
      })

      proc.stdin.write(inputBuffer)
      proc.stdin.end()
    })
  }

  async function getAudioBuffer(url) {
    const clientId = await getClientId()

    const track = await resolveTrack(url, clientId)
    if (!track || track.kind !== 'track') {
      throw new Error('La URL no es una canción válida de SoundCloud')
    }

    // 1) Progressive MP3 (directo, sin ffmpeg)
    const mp3 = track.media?.transcodings?.find(
      t => t.format?.mime_type === 'audio/mpeg' && t.format?.protocol === 'progressive'
    )

    if (mp3) {
      const meta = await axios.get(`${mp3.url}?client_id=${clientId}`, {
        headers: { 'user-agent': UA },
        timeout: 20000
      }).then(r => r.data)

      const buffer = await axios.get(meta.url, {
        headers: { 'user-agent': UA },
        responseType: 'arraybuffer',
        timeout: 120000,
        maxContentLength: 500 * 1024 * 1024
      }).then(r => Buffer.from(r.data))

      return { buffer, track, method: 'progressive' }
    }

    // 2) HLS → INIT + segmentos → concat → ffmpeg → mp3
    const hls = track.media?.transcodings?.find(t => t.format?.protocol === 'hls')
    if (!hls) throw new Error('La canción no tiene stream disponible')

    const meta = await axios.get(`${hls.url}?client_id=${clientId}`, {
      headers: { 'user-agent': UA },
      timeout: 20000
    }).then(r => r.data)

    const m3u8 = await axios.get(meta.url, {
      headers: { 'user-agent': UA },
      timeout: 20000
    }).then(r => r.data)

    const base = meta.url.split('/').slice(0, -1).join('/') + '/'
    const resolveSeg = u => u.startsWith('http') ? u : base + u

    // INIT (.mp4 header)
    const mapMatch = String(m3u8).match(/#EXT-X-MAP:URI="([^"]+)"/)
    const chunks = []

    if (mapMatch) {
      const initUrl = resolveSeg(mapMatch[1])
      const initBuf = await axios.get(initUrl, {
        headers: { 'user-agent': UA },
        responseType: 'arraybuffer',
        timeout: 30000
      }).then(r => Buffer.from(r.data))
      chunks.push(initBuf)
    }

    // Segmentos .m4s
    const lines = String(m3u8).split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'))
    if (!lines.length) throw new Error('m3u8 vacío')

    for (const line of lines) {
      const segBuf = await axios.get(resolveSeg(line), {
        headers: { 'user-agent': UA },
        responseType: 'arraybuffer',
        timeout: 30000
      }).then(r => Buffer.from(r.data))
      chunks.push(segBuf)
    }

    const raw = Buffer.concat(chunks)
    const mp3Buffer = await convertToMp3(raw)

    return { buffer: mp3Buffer, track, method: 'hls' }
  }

  // ⬇️ /dl/soundcloud?url=https://soundcloud.com/user/track
  //    Devuelve el MP3 directo (Content-Type: audio/mpeg)
  app.get('/dl/soundcloud/stream', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      if (!isSoundCloudUrl(url)) {
        return res.status(400).json({
          status: false,
          message: 'URL de SoundCloud inválida'
        })
      }

      const { buffer, track, method } = await getAudioBuffer(url)

      if (!buffer || buffer.length < 5000) {
        return res.status(502).json({
          status: false,
          message: 'El audio descargado está vacío o corrupto'
        })
      }

      const safeName = (track.title || 'soundcloud')
        .replace(/[/\\?%*:|"<>]/g, '_')
        .slice(0, 120) + '.mp3'

      res.setHeader('Content-Type', 'audio/mpeg')
      res.setHeader('Content-Length', buffer.length)
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(safeName)}"`)
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('X-Track-Title', encodeURIComponent(track.title || ''))
      res.setHeader('X-Track-Author', encodeURIComponent(track.user?.username || ''))
      res.setHeader('X-Track-Duration', msToTime(track.duration))
      res.setHeader('X-Track-Method', method)

      return res.send(buffer)

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo descargar de SoundCloud'
      })
    }
  })

  // ℹ️ /dl/soundcloud/v2/info?url=...
  app.get('/dl/soundcloud/v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      if (!isSoundCloudUrl(url)) {
        return res.status(400).json({
          status: false,
          message: 'URL de SoundCloud inválida'
        })
      }

      const clientId = await getClientId()
      const track = await resolveTrack(url, clientId)

      if (!track || track.kind !== 'track') {
        return res.status(400).json({
          status: false,
          message: 'La URL no es una canción'
        })
      }

      return res.json({
        status: true,
        data: {
          id: track.id,
          title: track.title,
          author: track.user?.username || null,
          author_url: track.user?.permalink_url || null,
          duration: msToTime(track.duration),
          duration_ms: track.duration,
          plays: track.playback_count || 0,
          likes: track.likes_count || 0,
          reposts: track.reposts_count || 0,
          comments: track.comment_count || 0,
          cover: track.artwork_url || null,
          genre: track.genre || null,
          created_at: track.created_at || null,
          url: track.permalink_url,
          dl: `${req.protocol}://${req.get('host')}/dl/soundcloud/stream?url=${encodeURIComponent(track.permalink_url)}`
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo obtener la info'
      })
    }
  })
}