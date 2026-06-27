module.exports = function (app) {

  const { spawn } = require('child_process')
  const { Readable } = require('stream')
  const yts = require('yt-search')

  const youtubei = {
    endpoint: 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
    visitor_id: 'Cgs4ZmxfcDk4Vnk0VSjLvdrQBjIKCgJJRBIEGgAgXmLfAgrcAjE4LllUPWNsWWh5eHVVeE04N1AzV0tnZzZJeFpkV3lGOEVRNnJaei1DQ3hRTkdHV1NFcjg1MmpVQmZ6UzMtOE5zTVVSZ3EzbHFXUHFRZERyV0M3a2g2TlFEdUZybmJRbjkyc1JGVGxVd3MyZG5RMmFmVG95TlJnTXJReTdMNlRTOEVqcTFhaW5OQnJhOU9uRnJRa01IOGpVTzdiR3UwQVpqdjI0UURqNkdmeE1VcWVZc184cGxfOUNNVExVRG9HQ09sa1NPOUVHZG5CcWdUVzVRZ080OGRyQWxDeVRHUF9MRnhBNjVYZVVRR1FBeGxmU0ZSckhhRHI0cDROLWV2cmp0VDdEc3pKU3Q1clhSYkNmWWQ0YjJqbFN5NVh0ejMyajk5NWdkSGhLU1htcTcydHNGeDNUOW5xZXQ3UlZvV2JNbmNGWDBKTldqbXZyQzg0VHhqY1hCVFlnQ2dLQQ==',
    client_name: 'ANDROID_VR',
    client_version: '1.65.10',
    itag: 18
  }

  const ffmpeg_config = {
    path: 'ffmpeg',
    bitrate: '128k',
    sample_rate: '44100'
  }

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36'

  function getVideoId(text = '') {
    const raw = String(text || '').trim()
    if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw
    const patterns = [
      /youtu\.be\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/live\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
      /[?&]v=([a-zA-Z0-9_-]{11})/
    ]
    for (const pattern of patterns) {
      const match = raw.match(pattern)
      if (match?.[1]) return match[1]
    }
    return null
  }

  function sanitizeFileName(name = 'audio') {
    return String(name || 'audio')
      .replace(/\.(mp3|m4a|opus|ogg|wav|flac|mp4|webm|mkv)$/i, '')
      .replace(/[\\/:*?"<>|]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'audio'
  }

  function formatBytes(bytes) {
    if (!bytes) return null
    const mb = bytes / 1048576
    return `${mb.toFixed(2)} MB`
  }

  function formatDuration(seconds = 0) {
    seconds = Math.floor(Number(seconds) || 0)
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = seconds % 60
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    return `${m}:${String(s).padStart(2, '0')}`
  }

  function makeThumb(video_id, quality = 'hqdefault') {
    return video_id ? `https://i.ytimg.com/vi/${video_id}/${quality}.jpg` : null
  }

  async function getYoutubeiStream(video_id) {
    const response = await fetch(youtubei.endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-Goog-Visitor-Id': youtubei.visitor_id
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: youtubei.client_name,
            clientVersion: youtubei.client_version
          }
        },
        videoId: video_id
      })
    })

    const text = await response.text()
    if (!response.ok) throw new Error(`YouTube player HTTP ${response.status}: ${text.slice(0, 300)}`)

    let json
    try { json = JSON.parse(text) }
    catch { throw new Error(`Respuesta JSON inválida: ${text.slice(0, 300)}`) }

    const formats = json?.streamingData?.formats || []
    const stream = formats.find(item => Number(item?.itag) === youtubei.itag && item?.url)

    if (!stream?.url) {
      const status = json?.playabilityStatus?.status || 'UNKNOWN'
      const reason = json?.playabilityStatus?.reason || 'Sin razón'
      throw new Error(`No se encontró stream con itag ${youtubei.itag}. Estado: ${status}. ${reason}`)
    }

    return {
      url: stream.url,
      title: json?.videoDetails?.title || video_id,
      channel: json?.videoDetails?.author || null,
      thumbnail: makeThumb(video_id),
      duration: json?.videoDetails?.lengthSeconds
        ? formatDuration(Number(json.videoDetails.lengthSeconds))
        : null,
      quality: stream.qualityLabel || '360p'
    }
  }

  function streamToMp3Buffer(input_stream) {
    return new Promise((resolve, reject) => {
      const chunks = []
      const errors = []
      let done = false

      const ffmpeg = spawn(ffmpeg_config.path, [
        '-hide_banner', '-loglevel', 'error',
        '-i', 'pipe:0',
        '-vn', '-map', 'a:0',
        '-acodec', 'libmp3lame',
        '-b:a', ffmpeg_config.bitrate,
        '-ar', ffmpeg_config.sample_rate,
        '-f', 'mp3', 'pipe:1'
      ], { stdio: ['pipe', 'pipe', 'pipe'] })

      const fail = err => {
        if (done) return
        done = true
        try { input_stream.destroy?.() } catch {}
        try { ffmpeg.kill('SIGKILL') } catch {}
        reject(err)
      }

      ffmpeg.stdout.on('data', chunk => chunks.push(chunk))
      ffmpeg.stderr.on('data', chunk => errors.push(chunk))

      ffmpeg.on('error', err => {
        if (err?.code === 'ENOENT') fail(new Error('FFmpeg no está instalado o no está en el PATH'))
        else fail(err)
      })

      ffmpeg.on('close', code => {
        if (done) return
        done = true
        if (code !== 0) {
          const stderr = Buffer.concat(errors).toString().trim()
          reject(new Error(stderr || `FFmpeg terminó con código ${code}`))
          return
        }
        const buffer = Buffer.concat(chunks)
        if (!buffer.length) { reject(new Error('FFmpeg no generó audio')); return }
        resolve(buffer)
      })

      input_stream.on('error', fail)
      ffmpeg.stdin.on('error', err => { if (err?.code !== 'EPIPE') fail(err) })
      input_stream.pipe(ffmpeg.stdin)
    })
  }

  async function getAudio(input) {
    let video_id = getVideoId(input)

    // si no es URL, buscar en YouTube
    if (!video_id) {
      const search = await yts(input)
      const video = search.videos?.[0] || search.all?.find(v => v.type === 'video')
      if (!video) throw new Error('No se encontraron resultados')
      video_id = video.videoId
    }

    if (!video_id) throw new Error('No se pudo obtener el video_id')

    const stream = await getYoutubeiStream(video_id)

    const res = await fetch(stream.url, { headers: { 'user-agent': UA } })
    if (!res.ok) throw new Error(`No se pudo descargar el stream: HTTP ${res.status}`)
    if (!res.body) throw new Error('La respuesta no contiene stream')

    const input_stream = typeof res.body.pipe === 'function'
      ? res.body
      : Readable.fromWeb(res.body)

    const buffer = await streamToMp3Buffer(input_stream)

    return {
      buffer,
      name: `${sanitizeFileName(stream.title || video_id)}.mp3`,
      title: stream.title,
      channel: stream.channel,
      thumbnail: stream.thumbnail,
      duration: stream.duration,
      quality: stream.quality,
      size: formatBytes(buffer.length),
      size_bytes: buffer.length,
      source: `https://youtu.be/${video_id}`
    }
  }

  app.get('/download/ytdl-ffmpeg', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: 'Falta parametro ?url= (URL o texto de busqueda)'
        })
      }

      const result = await getAudio(url)

      // enviar el MP3 directamente como descarga
      res.set({
        'Content-Type': 'audio/mpeg',
        'Content-Disposition': `attachment; filename="${result.name}"`,
        'Content-Length': result.size_bytes,
        'X-Title': result.title || '',
        'X-Channel': result.channel || '',
        'X-Duration': result.duration || '',
        'X-Size': result.size || '',
        'X-Source': result.source || '',
        'X-Thumbnail': result.thumbnail || ''
      })

      res.send(result.buffer)

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
