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

  // SERVIR ARCHIVOS PROCESADOS
  app.get('/file/yt/:filename', (req, res) => {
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

  // DESCARGAR Y CONVERTIR PINTEREST HLS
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

      let parsed

      try {
        parsed = new URL(url)
      } catch {
        return res.status(400).json({
          status: false,
          message: 'URL inválida'
        })
      }

      if (
        !['https:', 'http:'].includes(parsed.protocol) ||
        !/(^|\.)pinimg\.com$/i.test(parsed.hostname) ||
        !/\.m3u8$/i.test(parsed.pathname)
      ) {
        return res.status(400).json({
          status: false,
          message: 'Solo se permiten playlists M3U8 de pinimg.com'
        })
      }

      const id = crypto.randomBytes(12).toString('hex')
      output = path.join(FILES_DIR, `pin_${id}.mp4`)

      await run('ffmpeg', [
        '-y',
        '-user_agent', UA,
        '-i', url,
        '-map', '0:v:0',
        '-map', '0:a:0?',
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-b:a', '128k',
        '-movflags', '+faststart',
        '-shortest',
        output
      ])

      if (!fs.existsSync(output)) {
        throw new Error('FFmpeg no generó el archivo')
      }

      const stat = fs.statSync(output)

      if (!stat.size) {
        throw new Error('El archivo generado está vacío')
      }

      const base = `${req.protocol}://${req.get('host')}`
      const fileUrl = `${base}/file/yt/pin_${id}.mp4`

      return res.json({
        status: true,
        title: 'Pinterest Video',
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