// src/api/download/spotmate.js
const { Impit } = require('impit')

const impit = new Impit({ browser: 'chrome' })

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36'

module.exports = function (app) {
  app.get('/dl/sp', async (req, res) => {
    const { url } = req.query
    if (!url) return res.status(400).json({ status: false, error: 'Falta ?url=' })

    try {
      // 1. GET → página + token CSRF + cookies de sesión
      const homeRes = await impit.fetch('https://spotmate.online/en1')
      const html = await homeRes.text()

      const match = html.match(/<meta name="csrf-token" content="([^"]+)"/)
      if (!match) throw new Error('No se pudo obtener CSRF token')
      const csrf = match[1]

      // 2. POST → impit mantiene cookies automáticamente
      const postRes = await impit.fetch('https://spotmate.online/getTrackData', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': csrf,
          'User-Agent': UA,
          'Accept': 'application/json, text/plain, */*',
          'Origin': 'https://spotmate.online',
          'Referer': 'https://spotmate.online/en1',
        },
        body: JSON.stringify({ spotify_url: url }),
      })

      const text = await postRes.text()
      let data
      try { data = JSON.parse(text) } catch { data = { raw: text } }

      if (!postRes.ok) {
        return res.status(postRes.status).json({
          status: false,
          error: 'No se pudo procesar la URL.',
          details: data,
        })
      }

      res.json({ status: true, data })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: 'No se pudo procesar la URL.',
        details: e.message,
      })
    }
  })
}