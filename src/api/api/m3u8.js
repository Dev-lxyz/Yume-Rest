const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { execFile } = require('child_process')

module.exports = function (app) {
  const FILES_DIR = path.join(__dirname, 'files')
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36'

  fs.mkdirSync(FILES_DIR, { recursive: true })

  function run(file, args) {
    return new Promise((resolve, reject) => {
      execFile(file, args, {
        timeout: 180000,
        maxBuffer: 1024 * 1024 * 20
      }, (err, stdout, stderr) => {
        if (err) return reject(new Error((stderr || err.message).slice(-1500)))
        resolve(stdout)
      })
    })
  }

  function validHost(url) {
    try {
      const u = new URL(url)
      return ['https:', 'http:'].includes(u.protocol) &&
        /(^|\.)pinimg\.com$/i.test(u.hostname)
    } catch {
      return false
    }
  }

  async function getText(url) {
    if (!validHost(url)) throw new Error('URL HLS no permitida')

    const r = await fetch(url, {
      headers: { 'user-agent': UA },
      signal: AbortSignal.timeout(20000)
    })

    if (!r.ok) throw new Error(`HTTP ${r.status} al consultar M3U8`)
    return r.text()
  }

  function resolve(base, relative) {
    return new URL(relative, base).href
  }

  // Buscar la variante con la mayor resolución/bandwidth
  function getBestVariant(master, masterUrl) {
    const lines = master.split(/\r?\n/).map(x => x.trim())
    const variants = []

    for (let i = 0; i < lines.length; i++) {
      if (!lines[i].startsWith('#EXT-X-STREAM-INF:')) continue

      const info = lines[i]
      const next = lines.slice(i + 1).find(x => x && !x.startsWith('#'))

      if (!next) continue

      const res = info.match(/RESOLUTION=(\d+)x(\d+)/)
      const bandwidth = info.match(/(?:AVERAGE-BANDWIDTH|BANDWIDTH)=(\d+)/)

      variants.push({
        url: resolve(masterUrl, next),
        width: res ? Number(res[1]) : 0,
        height: res ? Number(res[2]) : 0,
        bandwidth: bandwidth ? Number(bandwidth[1]) : 0
      })
    }

    if (!variants.length) return null

    variants.sort((a, b) =>
      b.height - a.height ||
      b.width - a.width ||
      b.bandwidth - a.bandwidth
    )

    return variants[0]
  }

  // Detectar audio independiente del master
  function getAudio(master, masterUrl) {
    const lines = master.split(/\r?\n/)

    for (const line of lines) {
      if (!line.startsWith('#EXT-X-MEDIA:') || !line.includes('TYPE=AUDIO')) continue

      const uri = line.match(/URI="([^"]+)"/)
      const def = line.match(/DEFAULT=YES/)

      if (uri && def) return resolve(masterUrl, uri[1])
    }

    for (const line of lines) {
      if (!line.startsWith('#EXT-X-MEDIA:') || !line.includes('TYPE=AUDIO')) continue

      const uri = line.match(/URI="([^"]+)"/)
      if (uri) return resolve(masterUrl, uri[1])
    }

    return null
  }

  // SERVIR ARCHIVOS
  app.get('/file/:filename', (req, res) => {
    const filename = path.basename(req.params.filename)
    const file = path.join(FILES_DIR, filename)

    if (!fs.existsSync(file)) {
      return res.status(404).json({
        status: false,
        message: 'Archivo no encontrado'
      })
    }

    res.setHeader('Content-Type', 'video/mp4')
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`)
    res.setHeader('Accept-Ranges', 'bytes')

    res.sendFile(file)
  })

  // DESCARGAR M3U8 EN MEJOR CALIDAD DISPONIBLE
  app.get('/m3u8', async (req, res) => {
    const start = Date.now()
    let output = null

    try {
      const url = String(req.query.url || '').trim()

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      if (!validHost(url) || !/\.m3u8$/i.test(new URL(url).pathname)) {
        return res.status(400).json({
          status: false,
          message: 'URL M3U8 de pinimg.com inválida'
        })
      }

      const master = await getText(url)
      const best = getBestVariant(master, url)
      const audio = getAudio(master, url)

      const videoUrl = best?.url || url

      if (!validHost(videoUrl) || (audio && !validHost(audio))) {
        throw new Error('Playlist de video/audio no permitida')
      }

      const id = crypto.randomBytes(12).toString('hex')
      output = path.join(FILES_DIR, `pin_${id}.mp4`)

      const args = [
        '-y',
        '-user_agent', UA,
        '-protocol_whitelist', 'https,http,tcp,tls,crypto',
        '-i', videoUrl
      ]

      // Audio separado, cuando el master lo proporciona
      if (audio && videoUrl !== url) {
        args.push('-i', audio)
      } else if (videoUrl === url) {
        // Master original: permite que FFmpeg seleccione sus streams
      }

      args.push(
        '-map', '0:v:0',
        '-map', audio && videoUrl !== url ? '1:a:0' : '0:a:0?',
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-movflags', '+faststart',
        '-shortest',
        output
      )

      await run('ffmpeg', args)

      if (!fs.existsSync(output)) {
        throw new Error('FFmpeg no generó el archivo')
      }

      const stat = fs.statSync(output)

      if (!stat.size) {
        throw new Error('El archivo generado está vacío')
      }

      const base = `${req.protocol}://${req.get('host')}`
      const fileUrl = `${base}/file/pin_${id}.mp4`

      return res.json({
        status: true,
        title: 'Pinterest Video',
        quality: best?.height ? `${best.height}p` : 'original',
        bandwidth: best?.bandwidth || null,
        size_bytes: stat.size,
        size: `${(stat.size / 1024 / 1024).toFixed(2)} MB`,
        duration_ms: Date.now() - start,
        dl: fileUrl,
        url: fileUrl
      })
    } catch (e) {
      if (output) {
        try {
          fs.unlinkSync(output)
        } catch {}
      }

      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })
}