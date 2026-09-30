/*
 * YouTube Downloader (YTUltra)
 * Base  : https://www.ytultra.com
 * Route : GET /download/ytultra
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const API = 'https://api.ytultra.com/ikool/youtube/download'

  const HEADERS = {
    'Content-Type': 'application/json',
    'referer': 'https://www.ytultra.com/id/youtube-video-downloader/',
    'origin': 'https://www.ytultra.com',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/58.0.3029.110 Safari/537.3'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  function extractId(url) {
    return url.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/)?.[1] || null
  }

  async function youtubeDownloader(url) {
    const { data, status } = await client.post(API, { url }, { headers: HEADERS })

    const json = safeJson(data)
    if (!json) throw new Error('Respuesta no JSON: ' + String(data).slice(0, 200))

    if (status >= 400) {
      throw new Error(`HTTP ${status}: ${json?.message || json?.error || 'unknown'}`)
    }

    const medias = json?.data?.medias
    if (!Array.isArray(medias)) {
      throw new Error(json?.message || 'Failed to download YouTube video. Please check the URL and try again.')
    }

    return json
  }

  // ============================
  //  GET /download/ytultra
  // ============================
  app.get('/download/ytultra', async (req, res) => {
    try {
      const { url, type, quality } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!extractId(url)) {
        return res.json({
          status: false,
          message: '❀ URL de YouTube inválida'
        })
      }

      const started = Date.now()
      const result = await youtubeDownloader(url)

      // Filtros opcionales
      let medias = result.data.medias

      if (type === 'audio' || type === 'video') {
        medias = medias.filter(m => {
          const t = (m.type || m.mimeType || '').toLowerCase()
          return type === 'audio' ? t.includes('audio') : t.includes('video')
        })
      }

      if (quality) {
        medias = medias.filter(m => String(m.quality || '').toLowerCase() === String(quality).toLowerCase())
      }

      res.json({
        status: true,
        data: {
          ...result.data,
          medias
        },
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