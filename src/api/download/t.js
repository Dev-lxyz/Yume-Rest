/**
 * YouTube Downloader con yt-dlp (youtube-dl-exec)
 * Rutas:
 *   GET /dl/yt?url=...&format=mp3|audio|144|240|360|480|720|1080|1440|4k
 *   GET /dl/yt/info?url=...          → metadata completa (JSON)
 *   GET /dl/yt/formats?url=...       → formatos disponibles reales
 *
 * Requiere: python3 >= 3.11  o  yt-dlp binario en PATH
 * npm i youtube-dl-exec
 *
 * Variables opcionales:
 *   YT_DLP_COOKIES=/path/to/cookies.txt   (para videos con restricción)
 *   YT_DLP_PROXY=http://user:pass@host:port
 *   YT_DLP_TIMEOUT=60000                  (ms)
 *   YT_DLP_BIN=/usr/local/bin/yt-dlp      (binario custom)
 */
const youtubedl = require('youtube-dl-exec')
const { createReadStream } = require('fs')

module.exports = function (app) {
  // ── Config ────────────────────────────────────────────────────
  const BIN = process.env.YT_DLP_BIN || undefined
  const COOKIES_FILE = process.env.YT_DLP_COOKIES || null
  const PROXY = process.env.YT_DLP_PROXY || null
  const TIMEOUT = Number(process.env.YT_DLP_TIMEOUT) || 120000

  const ytdl = BIN ? youtubedl.create(BIN) : youtubedl

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  // ── Helpers ──────────────────────────────────────────────────
  function extractVideoId(url) {
    if (!url) return null
    const s = String(url).trim()
    if (/^[a-zA-Z0-9_-]{11}$/.test(s)) return s
    const m = s.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/|music\.youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/)
    return m ? m[1] : null
  }

  function normalize(url) {
    const id = extractVideoId(url)
    return id ? `https://www.youtube.com/watch?v=${id}` : null
  }

  function baseFlags() {
    const flags = {
      noCheckCertificates: true,
      noWarnings: true,
      noPlaylist: true,
      preferFreeFormats: true,
      geoBypass: true,
      noCacheDir: true,
      rmCacheDir: true,
      addHeader: [
        'referer:youtube.com',
        'user-agent:' + UA,
        'accept-language:en-US,en;q=0.9'
      ]
    }
    if (COOKIES_FILE) flags.cookies = COOKIES_FILE
    if (PROXY) flags.proxy = PROXY
    return flags
  }

  function isAudioFormat(fmt) {
    const f = String(fmt || '').toLowerCase()
    return ['mp3', 'audio', 'm4a', 'aac', 'opus', 'flac', 'wav', 'bestaudio'].includes(f)
  }

  function buildFormatSelector(fmt, audioOnly) {
    if (audioOnly) {
      return 'bestaudio/bestaudio*'
    }
    const f = String(fmt).toLowerCase().replace('p', '')
    if (f === '4k' || f === '2160') {
      return 'bestvideo[height<=2160]+bestaudio/best[height<=2160]/best'
    }
    const h = Number(f) || 720
    return `bestvideo[height<=${h}]+bestaudio/best[height<=${h}]/best`
  }

  function buildFilename(info, audioOnly) {
    const ext = audioOnly ? 'mp3' : 'mp4'
    const title = (info?.title || 'video').replace(/[/\\?%*:|"<>]/g, '_').slice(0, 120)
    const author = (info?.uploader || info?.channel || '').replace(/[/\\?%*:|"<>]/g, '_').slice(0, 60)
    return author ? `${author} - ${title}.${ext}` : `${title}.${ext}`
  }

  async function dumpInfo(url) {
    return ytdl(url, {
      ...baseFlags(),
      dumpSingleJson: true,
      skipDownload: true
    }, { timeout: TIMEOUT })
  }

  // ── Rutas ────────────────────────────────────────────────────

  // ============================================================
  // ℹ️  GET /dl/yt/info?url=...
  //     Metadata completa (título, autor, duración, thumbnails, etc.)
  // ============================================================
  app.get('/dl/yt/info', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const normalized = normalize(url)
      if (!normalized) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })

      const info = await dumpInfo(normalized)

      // Thumbnail más grande
      const thumbs = info.thumbnails || []
      const best = thumbs.sort((a, b) => (b.width || 0) - (a.width || 0))[0]

      return res.json({
        status: true,
        data: {
          id: info.id,
          title: info.title,
          description: info.description,
          duration: info.duration,
          duration_string: info.duration_string,
          uploader: info.uploader,
          uploader_id: info.uploader_id,
          channel: info.channel,
          channel_url: info.channel_url,
          webpage_url: info.webpage_url,
          thumbnail: best?.url || info.thumbnail,
          thumbnails: thumbs.map(t => ({ url: t.url, width: t.width, height: t.height })),
          upload_date: info.upload_date,
          view_count: info.view_count,
          like_count: info.like_count,
          comment_count: info.comment_count,
          age_limit: info.age_limit,
          is_live: info.is_live,
          was_live: info.was_live,
          availability: info.availability,
          categories: info.categories,
          tags: info.tags?.slice(0, 20),
          formats_count: info.formats?.length || 0
        }
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo obtener la info del video',
        stderr: err.stderr?.slice(0, 400) || null
      })
    }
  })

  // ============================================================
  // 📋  GET /dl/yt/formats?url=...
  //     Lista de formatos disponibles (audio + video con calidad)
  // ============================================================
  app.get('/dl/yt/formats', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const normalized = normalize(url)
      if (!normalized) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })

      const info = await dumpInfo(normalized)
      const formats = info.formats || []

      const audio = formats
        .filter(f => f.vcodec === 'none' && f.acodec !== 'none')
        .map(f => ({
          format_id: f.format_id,
          ext: f.ext,
          acodec: f.acodec,
          abr: f.abr,
          filesize: f.filesize || f.filesize_approx || null
        }))
        .sort((a, b) => (b.abr || 0) - (a.abr || 0))

      const video = formats
        .filter(f => f.vcodec !== 'none')
        .map(f => ({
          format_id: f.format_id,
          ext: f.ext,
          vcodec: f.vcodec,
          acodec: f.acodec,
          resolution: f.height ? `${f.height}p` : f.format_note,
          height: f.height,
          fps: f.fps,
          filesize: f.filesize || f.filesize_approx || null
        }))
        .filter(f => f.height)
        .sort((a, b) => (b.height || 0) - (a.height || 0))

      return res.json({
        status: true,
        data: {
          title: info.title,
          duration: info.duration_string || info.duration,
          audio,
          video
        }
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudieron obtener los formatos',
        stderr: err.stderr?.slice(0, 400) || null
      })
    }
  })

  // ============================================================
  // ⬇️  GET /dl/yt?url=...&format=mp3|720|1080|4k
  //     Descarga directa en streaming (Content-Type correcto)
  //     Formatos audio: mp3, m4a, aac, opus, flac, wav, audio
  //     Formatos video: 144, 240, 360, 480, 720, 1080, 1440, 2160, 4k
  // ============================================================
  app.get('/dl/yt', async (req, res) => {
    const { url, format = 'mp3', meta = 'false' } = req.query

    if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
    const normalized = normalize(url)
    if (!normalized) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })

    const audioOnly = isAudioFormat(format)
    const fmt = String(format).toLowerCase().replace('p', '')

    let subprocess
    try {
      // 1) Metadata rápida para nombrar el archivo
      let info = null
      try {
        info = await ytdl(normalized, {
          ...baseFlags(),
          dumpSingleJson: true,
          skipDownload: true
        }, { timeout: 30000 })
      } catch { /* si falla, seguimos igual */ }

      // 2) Armar flags de descarga
      const flags = {
        ...baseFlags(),
        output: '-', // stdout
        format: buildFormatSelector(format, audioOnly)
      }

      if (audioOnly) {
        // Extraer audio real (mp3/m4a/etc.)
        const audioExt = fmt === 'audio' ? 'mp3' : (fmt || 'mp3')
        flags.extractAudio = true
        flags.audioFormat = audioExt
        flags.audioQuality = 0 // 0 = mejor calidad VBR (mp3)
        // Solo audio, sin video
        flags.format = 'bestaudio/bestaudio*'
      } else {
        // Merge video+audio en un solo mp4
        flags.mergeOutputFormat = 'mp4'
        flags.format = buildFormatSelector(format, false)
      }

      // 3) Lanzar el proceso (stream)
      subprocess = ytdl.exec(normalized, flags, { timeout: TIMEOUT })

      // 4) Headers antes de pipear
      const filename = buildFilename(info, audioOnly)
      const contentType = audioOnly
        ? (fmt === 'm4a' ? 'audio/mp4' : fmt === 'opus' ? 'audio/ogg' : fmt === 'flac' ? 'audio/flac' : fmt === 'wav' ? 'audio/wav' : 'audio/mpeg')
        : 'video/mp4'

      res.setHeader('Content-Type', contentType)
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`)
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('X-Track-Title', encodeURIComponent(info?.title || ''))
      res.setHeader('X-Track-Author', encodeURIComponent(info?.uploader || ''))
      res.setHeader('X-Track-Duration', info?.duration_string || String(info?.duration || ''))
      res.setHeader('X-Track-Format', format)

      // Modo debug: devuelve JSON con la metadata antes de descargar
      if (meta === 'true') {
        subprocess.kill('SIGKILL')
        return res.json({
          status: true,
          data: {
            title: info?.title || null,
            author: info?.uploader || null,
            duration: info?.duration_string || info?.duration || null,
            thumbnail: info?.thumbnail || null,
            filename,
            format,
            audio_only: audioOnly,
            download_url: `${req.protocol}://${req.get('host')}/dl/yt?url=${encodeURIComponent(normalized)}&format=${format}`
          }
        })
      }

      // 5) Pipe stdout → cliente
      subprocess.stdout.pipe(res)

      // 6) Manejo de errores del subproceso
      let stderrBuf = ''
      subprocess.stderr.on('data', chunk => { stderrBuf += chunk.toString() })

      subprocess.on('error', err => {
        if (!res.headersSent) {
          res.status(500).json({ status: false, message: 'Fallo al iniciar yt-dlp: ' + err.message })
        } else if (!res.writableEnded) {
          res.destroy()
        }
      })

      subprocess.on('close', code => {
        if (code !== 0 && code !== null && !res.writableEnded) {
          const errMsg = stderrBuf.split('\n').filter(l => l.trim()).slice(-3).join(' | ')
          if (!res.headersSent) {
            res.status(500).json({ status: false, message: `yt-dlp salió con código ${code}: ${errMsg}` })
          } else {
            try { res.end() } catch {}
          }
        }
      })

      // 7) Cancelar si el cliente se desconecta
      res.on('close', () => {
        if (!subprocess.killed) {
          try { subprocess.kill('SIGKILL') } catch {}
        }
      })

    } catch (err) {
      if (subprocess && !subprocess.killed) {
        try { subprocess.kill('SIGKILL') } catch {}
      }
      if (!res.headersSent) {
        return res.status(500).json({
          status: false,
          message: err.message || 'No se pudo descargar el video',
          stderr: err.stderr?.slice(0, 400) || null
        })
      }
    }
  })

  // ============================================================
  // 🩺  GET /dl/yt/health   → verificar que yt-dlp está instalado
  // ============================================================
  app.get('/dl/yt/health', async (_req, res) => {
    try {
      const out = await ytdl('--version', {}, { timeout: 10000 }).catch(e => ({ error: e.message }))
      const version = typeof out === 'string' ? out.trim() : (out?.stdout || '').trim() || 'unknown'
      return res.json({
        status: true,
        data: {
          yt_dlp: version,
          binario_custom: BIN || null,
          cookies: COOKIES_FILE ? 'configurado' : 'no configurado',
          proxy: PROXY ? 'configurado' : 'no configurado',
          timeout_ms: TIMEOUT,
          node: process.version
        }
      })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })
}