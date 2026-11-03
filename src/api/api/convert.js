/*
 * Tunnel Downloader (reconstruye URL + key desde cnv.cx)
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

  const TUNNEL_PARAMS = ['id', 'exp', 'sig', 'sec', 'iv', 'vid']

  const http = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    maxRedirects: 5,
    headers: { 'User-Agent': UA, 'Referer': FRAME + '/', 'Origin': FRAME }
  })

  // Reconstruye tunnel URL desde req.query (porque los & separan params)
  function rebuildTunnelUrl(req) {
    const { url } = req.query
    if (!url) return null

    let parsed
    try { parsed = new URL(url) } catch { return null }

    // Si ya trae vid → está completa
    if (parsed.searchParams.get('vid')) return url

    // Si es tunnel host → reconstruir con params sueltos
    if (parsed.hostname.includes('yt-dl.click')) {
      const params = new URLSearchParams()
      for (const k of TUNNEL_PARAMS) {
        const v = req.query[k]
        if (v !== undefined) params.set(k, String(v))
      }

      // id puede venir en la URL original
      const idFromUrl = parsed.searchParams.get('id')
      if (idFromUrl) params.set('id', idFromUrl)

      return `https://${parsed.hostname}${parsed.pathname}?${params.toString()}`
    }

    return url
  }

  function extractVid(url) {
    try { return new URL(url).searchParams.get('vid') || null } catch { return null }
  }

  async function getKey(videoId) {
    const res = await http.get(`${CNV}/sanity/key?id=${videoId}`)
    const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    return data?.key || null
  }

  app.get('/download/tunnel', async (req, res) => {
    try {
      const tunnelUrl = rebuildTunnelUrl(req)

      if (!tunnelUrl) {
        return res.status(400).json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const fmt = String(req.query.format || 'mp4').toLowerCase()
      const mimetype = fmt === 'mp3' ? 'audio/mpeg' : 'video/mp4'

      const vid = extractVid(tunnelUrl)
      if (!vid) {
        return res.status(400).json({
          status: false,
          message: '❀ Tunnel URL sin vid',
          received_url: tunnelUrl,
          hint: 'URL-encodea la URL completa del tunnel (?url=' + encodeURIComponent('https://dlXX.yt-dl.click/tunnel?id=...&vid=...'))
        })
      }

      const key = await getKey(vid)
      if (!key) {
        return res.status(500).json({ status: false, message: '❀ No se pudo obtener key' })
      }

      const dl = await axios.get(tunnelUrl, {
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