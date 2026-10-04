/*
 * YouTube MP4 Downloader (convert1s)
 * Base  : https://hub.convert1s.com
 * Route : GET /download/ytmp4
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const API = 'https://hub.convert1s.com/api/download'
  const YT_REGEX = /(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/
  const VALID_QUALITIES = ['360', '480', '720', '1080']
  const DEFAULT_QUALITY = '480'

  const HEADERS = {
    'accept': 'application/json',
    'content-type': 'application/json',
    'origin': 'https://ssvid.cc',
    'referer': 'https://ssvid.cc/',
    'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: HEADERS
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  async function ytmp4(ytUrl, quality = DEFAULT_QUALITY) {
    // 1. Iniciar conversión
    const initRes = await client.post(API, {
      url: ytUrl,
      video: { quality: `${quality}p` },
      output: { type: 'video', format: 'mp4' }
    })

    const initData = safeJson(initRes.data)
    if (!initData) throw new Error('Respuesta no JSON del servidor')

    const { statusUrl, title, duration } = initData
    if (!statusUrl) throw new Error('No se pudo obtener statusUrl')

    // 2. Polling hasta que se complete
    let downloadData = null
    let attempts = 0
    const maxAttempts = 40

    while (!downloadData) {
      if (++attempts > maxAttempts) {
        throw new Error('Timeout: la conversión tardó demasiado')
      }

      const statusRes = await client.get(statusUrl)
      const statusData = safeJson(statusRes.data)
      if (!statusData) throw new Error('Respuesta no JSON del status')

      if (statusData.status === 'completed') {
        downloadData = statusData
      } else if (statusData.status === 'error' || statusData.status === 'failed') {
        throw new Error('La conversión falló en el servidor')
      } else {
        await new Promise(r => setTimeout(r, 1500))
      }
    }

    if (!downloadData.downloadUrl) {
      throw new Error('No se devolvió downloadUrl')
    }

    return {
      title: downloadData.title || title || null,
      duration: downloadData.duration || duration || null,
      quality: downloadData.quality || `${quality}p`,
      downloadUrl: downloadData.downloadUrl,
      size: downloadData.size || downloadData.filesize || null,
      sizeMB: toMB(downloadData.size || downloadData.filesize),
      thumbnail: downloadData.thumbnail || downloadData.thumb || null
    }
  }

  // ============================
  //  GET /download/ytmp4
  // ============================
  app.get('/download/ytv', async (req, res) => {
    try {
      const { url, quality = DEFAULT_QUALITY } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!YT_REGEX.test(url)) {
        return res.json({
          status: false,
          message: '❀ URL de YouTube inválida'
        })
      }

      const cleanQuality = String(quality).replace(/p$/i, '')
      const finalQuality = VALID_QUALITIES.includes(cleanQuality) ? cleanQuality : DEFAULT_QUALITY

      const started = Date.now()
      const result = await ytmp4(url, finalQuality)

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