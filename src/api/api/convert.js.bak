/*
 * Tunnel Proxy (cnv.cx / yt-dl.click)
 * Base  : https://dlXX.yt-dl.click
 * Route : GET /download/tunnel
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const FRAME = 'https://frame.y2meta-uk.com'
  const UA = 'Mozilla/5.0 (Linux/Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 0,
    validateStatus: () => true,
    maxRedirects: 10,
    headers: {
      'User-Agent': UA,
      'Referer': FRAME + '/',
      'Origin': FRAME
    }
  })

  // ============================
  //  GET /download/tunnel
  // ============================
  app.get('/download/tunnel', async (req, res) => {
    try {
      const { url, format } = req.query

      if (!url) {
        return res.status(400).json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const fmt = String(format || 'mp4').toLowerCase()
      if (!['mp3', 'mp4'].includes(fmt)) {
        return res.status(400).json({ status: false, message: '❀ format debe ser mp3 o mp4' })
      }

      const mimetype = fmt === 'mp3' ? 'audio/mpeg' : 'video/mp4'
      const filename = `tunnel_${Date.now()}.${fmt}`

      // Stream directo con los headers que funcionan
      const upstream = await client.get(url, { responseType: 'stream' })

      if (upstream.status >= 400) {
        return res.status(upstream.status).json({
          status: false,
          message: `Tunnel devolvió HTTP ${upstream.status}`
        })
      }

      res.setHeader('Content-Type', mimetype)
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
      if (upstream.headers['content-length']) {
        res.setHeader('Content-Length', upstream.headers['content-length'])
      }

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