/*
 * TeraBox Downloader (TeraPlayer API)
 * Base  : https://www.teraplayer.in
 * Route : GET /download/terabox
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const API = 'https://teraplayer-backend-temp.onrender.com/api/preview'

  const HEADERS = {
    'Content-Type': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3',
    'Origin': 'https://www.teraplayer.in',
    'Referer': 'https://www.teraplayer.in/'
  }

  const client = axios.create({
    timeout: 60000,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  async function teraboxDownloader(url, password = '') {
    const { data, status } = await client.post(API, { url, password }, { headers: HEADERS })

    const json = safeJson(data)
    if (!json) throw new Error('Respuesta no JSON: ' + String(data).slice(0, 200))

    if (status >= 400) throw new Error(`HTTP ${status}: ${json?.message || json?.error || 'unknown'}`)

    return json
  }

  // ============================
  //  GET /download/terabox
  // ============================
  app.get('/download/terabox', async (req, res) => {
    try {
      const { url, password = '' } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const started = Date.now()
      const result = await teraboxDownloader(url, password)

      // Si la API devuelve su propio status false, lo respetamos
      if (result && result.status === false) {
        return res.json({
          status: false,
          message: result.message || result.error || 'Error en la API de TeraPlayer',
          data: result,
          time_ms: Date.now() - started
        })
      }

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}