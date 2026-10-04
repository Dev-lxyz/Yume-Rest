/*
 * YouTube MP3 Downloader (convert1s)
 * Base  : https://hub.convert1s.com
 * Route : GET /download/ytmp3
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const API = 'https://hub.convert1s.com/api/download'
  const YT_REGEX = /(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/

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

  function msToTime(sec) {
    if (!sec || isNaN(sec)) return null
    const s = Math.floor(Number(sec))
    const m = Math.floor(s / 60)
    const r = s % 60
    return `${m}:${String(r).padStart(2, '0')}`
  }

  async function ytmp3(ytUrl) {
    // 1. Iniciar conversión
    const initRes = await client.post(API, {
      url: ytUrl,
      audio: { bitrate: '128k' },
      output: { type: 'audio', format: 'mp3' }
    })

    const initData = safeJson(initRes.data)
    if (!initData) throw new Error('Respuesta no JSON del servidor')

    const { statusUrl, title, duration } = initData
    if (!statusUrl) throw new Error('No se pudo obtener statusUrl')

    // 2. Polling
    let downloadData = null
    let attempts = 0
    const maxAttempts = 20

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

    const rawDuration = downloadData.duration || duration || null
    const durationSec = typeof rawDuration === 'number'
      ? rawDuration
      : parseInt(String(rawDuration)) || null

    return {
      title: downloadData.title || title || null,
      duration: durationSec ? msToTime(durationSec) : rawDuration,
      duration_seconds: durationSec,
      quality: downloadData.quality || '128k',
      downloadUrl: downloadData.downloadUrl,
      size: downloadData.size || downloadData.filesize || null,
      sizeMB: toMB(downloadData.size || downloadData.filesize),
      thumbnail: downloadData.thumbnail || downloadData.thumb || null
    }
  }

  // ============================
  //  GET /download/ytmp3
  // ============================
  app.get('/download/yta', async (req, res) => {
    try {
      const { url } = req.query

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

      const started = Date.now()
      const result = await ytmp3(url)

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