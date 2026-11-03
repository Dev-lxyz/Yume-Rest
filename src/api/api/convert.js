module.exports = function (app) {
  const axios = require('axios')

  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 0,
    validateStatus: () => true,
    maxRedirects: 10,
    headers: {
      'User-Agent': UA,
      'Referer': 'https://v6.www-y2mate.com/', // ← Referer correcto para el túnel
      'Accept': '*/*',
      'Accept-Encoding': 'identity'
      // ❌ Sin 'Origin'
    }
  })

  app.get('/download/tunnel', async (req, res) => {
    try {
      const { url, filename } = req.query

      if (!url) {
        return res.status(400).json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const started = Date.now()
      const upstream = await client.get(url, { responseType: 'stream' })

      if (upstream.status >= 400) {
        return res.status(upstream.status).json({
          status: false,
          message: `Tunnel devolvió HTTP ${upstream.status}`,
          hint: 'El link puede haber expirado o la IP es distinta'
        })
      }

      const contentType = upstream.headers['content-type'] || 'application/octet-stream'
      const contentLength = upstream.headers['content-length']

      let ext = 'mp4'
      if (contentType.includes('audio/mpeg')) ext = 'mp3'
      else if (contentType.includes('audio/mp4')) ext = 'm4a'
      else if (contentType.includes('audio/ogg')) ext = 'ogg'
      else if (contentType.includes('video/webm')) ext = 'webm'

      const finalFilename = filename || `tunnel_${Date.now()}.${ext}`

      res.setHeader('Content-Type', contentType)
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(finalFilename)}"`)
      if (contentLength) {
        res.setHeader('Content-Length', contentLength)
        res.setHeader('X-Size-MB', (Number(contentLength) / 1024 / 1024).toFixed(2))
      }
      res.setHeader('X-Time-Ms', String(Date.now() - started))

      upstream.data.pipe(res)
      upstream.data.on('error', () => { if (!res.writableEnded) res.end() })
      res.on('close', () => { try { upstream.data.destroy() } catch {} })

    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({ status: false, message: err.message })
      }
    }
  })
}