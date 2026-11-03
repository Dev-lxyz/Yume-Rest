/*
 * Tunnel Downloader (con key desde cnv.cx)
 * Base  : https://cnv.cx/v2
 * Route : GET /download/tunnel
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const { URL } = require('url')

  const CNV = 'https://cnv.cx/v2'
  const FRAME = 'https://frame.y2meta-uk.com'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'

  const http = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    maxRedirects: 5,
    headers: {
      'User-Agent': UA,
      'Referer': FRAME + '/',
      'Origin': FRAME
    }
  })

  // Extrae vid del tunnel URL
  function extractVid(url) {
    try {
      const u = new URL(url)
      return u.searchParams.get('vid') || null
    } catch {
      return null
    }
  }

  async function getKey(videoId) {
    const res = await http.get(`${CNV}/sanity/key?id=${videoId}`)
    const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    return data?.key || null
  }

  app.get('/download/tunnel', async (req, res) => {
    try {
      const { url, format = 'mp4' } = req.query

      if (!url) {
        return res.status(400).json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const fmt = String(format).toLowerCase()
      const mimetype = fmt === 'mp3' ? 'audio/mpeg' : 'video/mp4'

      // 1. Extraer vid del tunnel URL
      const vid = extractVid(url)
      if (!vid) {
        return res.status(400).json({ status: false, message: '❀ Tunnel URL sin vid' })
      }

      // 2. Obtener key desde cnv.cx con ese vid
      const key = await getKey(vid)
      if (!key) {
        return res.status(500).json({ status: false, message: '❀ No se pudo obtener key' })
      }

      // 3. Descargar el tunnel con la key
      const dl = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 0,
        maxRedirects: 10,
        validateStatus: () => true,
        headers: {
          'User-Agent': UA,
          'Referer': FRAME + '/',
          'Origin': FRAME,
          'key': key
        }
      })

      if (dl.status >= 400) {
        return res.status(dl.status).json({
          status: false,
          message: `❌ HTTP ${dl.status}`
        })
      }

      const buffer = Buffer.from(dl.data)
      const filename = `tunnel_${vid}_${Date.now()}.${fmt}`

      res.setHeader('Content-Type', mimetype)
      res.setHeader('Content-Length', buffer.length)
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
      res.setHeader('X-Vid', vid)
      res.setHeader('X-Key', key)

      res.send(buffer)

    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({ status: false, message: err.message })
      }
    }
  })

}