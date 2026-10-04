/*
 * Created by : febry.is-a.dev
 * GitHub     : vandebry10-star
 * Date       : 13-07-2026
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const API = 'https://api.nexadev.my.id/api/ytmp4'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    headers: {
      'User-Agent': UA,
      'Accept': 'application/json, text/plain, */*'
    },
    validateStatus: () => true
  })

  const QUALITIES = ['48kbps', '64kbps', '96kbps', '128kbps', '192kbps', '256kbps', '320kbps']

  function extractId(url) {
    return url.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/)?.[1] || null
  }

  async function ytAudio(youtubeUrl, quality = '128kbps') {
    const id = extractId(youtubeUrl)
    if (!id) throw new Error('URL de YouTube inválida')

    const { data } = await client.get(API, {
      params: { url: youtubeUrl, type: 'audio', quality }
    })

    if (!data || data.status !== true) {
      throw new Error(data?.message || 'La API no devolvió un resultado válido')
    }

    // Quitamos author y status
    const { author, status, ...rest } = data
    return rest
  }

  app.get('/download/yta', async (req, res) => {
    try {
      const {
        url,
        quality = '128kbps'
      } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!QUALITIES.includes(quality)) {
        return res.json({
          status: false,
          message: `❀ quality inválida. Usa: ${QUALITIES.join(', ')}`
        })
      }

      const result = await ytAudio(url, quality)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}