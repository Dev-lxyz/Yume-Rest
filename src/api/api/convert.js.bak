/*
 * Tunnel Video Proxy (cnv.cx / yt-dl.click)
 * Base  : https://dl09.yt-dl.click (o cualquier tunnel)
 * Route : GET /download/tunnel
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const FRAME = 'https://frame.y2meta-uk.com'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 0,
    validateStatus: () => true,
    maxRedirects: 10,
    headers: {
      'User-Agent': UA,
      'Referer': FRAME + '/',
      'Origin': FRAME,
      'Accept': '*/*',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept-Encoding': 'identity'
    }
  })

  // ============================
  //  GET /download/tunnel
  // ============================
  app.get('/download/tunnel', async (req, res) => {
    try {
      const { url, format, filename } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!/^https?:\/\//i.test(url)) {
        return res.status(400).json({
          status: false,
          message: '❀ URL inválida'
        })
      }

      const started = Date.now()

      // 1. Pedir el archivo al tunnel con los headers del frame
      const upstream = await client.get(url, {
        responseType: 'stream'
      })

      if (upstream.status >= 400) {
        return res.status(upstream.status).json({
          status: false,
          message: `Tunnel devolvió HTTP ${upstream.status}`,
          hint: 'El link puede haber expirado (parámetro exp) o la IP es distinta'
        })
      }

      // 2. Detectar tipo por content-type
      const contentType = upstream.headers['content-type'] || 'application/octet-stream'
      const contentLength = upstream.headers['content-length']

      // Detectar extensión
      let ext = 'mp4'
      if (contentType.includes('audio/mpeg') || contentType.includes('audio/mp3')) ext = 'mp3'
      else if (contentType.includes('audio/mp4') || contentType.includes('audio/m4a')) ext = 'm4a'
      else if (contentType.includes('audio/ogg')) ext = 'ogg'
      else if (contentType.includes('audio/webm')) ext = 'webm'
      else if (contentType.includes('video/webm')) ext = 'webm'
      else if (contentType.includes('video/mp4')) ext = 'mp4'

      // Nombre del archivo
      const finalFilename = filename || `tunnel_${Date.now()}.${ext}`

      // 3. Headers
      res.setHeader('Content-Type', contentType)
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(finalFilename)}"`)
      if (contentLength) res.setHeader('Content-Length', contentLength)

      // 4. Headers informativos
      res.setHeader('X-Tunnel-Url', url)
      res.setHeader('X-Content-Type', contentType)
      res.setHeader('X-Extension', ext)
      res.setHeader('X-Content-Length', contentLength || 'unknown')
      if (contentLength) {
        res.setHeader('X-Size-MB', (Number(contentLength) / 1024 / 1024).toFixed(2))
      }
      res.setHeader('X-Time-Ms', String(Date.now() - started))

      // 5. Pipe directo (streaming full velocidad)
      upstream.data.pipe(res)

      upstream.data.on('error', () => {
        if (!res.writableEnded) res.end()
      })

      res.on('close', () => {
        try { upstream.data.destroy() } catch {}
      })

    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({
          status: false,
          message: err.message
        })
      }
    }
  })

}