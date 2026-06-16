const axios = require('axios')

module.exports = function (app) {
  const BASE = 'https://ytdl.y2mp3.co/api'

  const HEADERS = {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36',
    'Referer': 'https://ytconvert.org/',
    'Origin': 'https://ytconvert.org',
  }

  const VIDEO_QUALITIES = ['360p', '480p', '720p', '1080p', '1440p', '2160p']
  const AUDIO_QUALITIES = ['64', '96', '128', '192', '256', '320']

  // ─── Info del video ──────────────────────────────────────────
  async function getInfo(url) {
    const { data } = await axios.get(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
      { timeout: 10000 }
    )
    return {
      title: data.title,
      author: data.author_name,
      thumbnail: data.thumbnail_url,
    }
  }

  // ─── Crear job ───────────────────────────────────────────────
  async function createJob(url, format, quality) {
    const isAudio = format === 'mp3'

    // Quality numérica para audio, sin sufijo 'p' raro para video
    const cleanQuality = isAudio
      ? String(quality).replace(/k$/i, '')
      : quality

    const body = {
      url,
      output: {
        type: isAudio ? 'audio' : 'video',
        format,
        quality: cleanQuality,
      },
    }

    try {
      const { data } = await axios.post(
        `${BASE}/v2/download`,
        body,
        { headers: HEADERS, timeout: 20000 }
      )

      if (!data.statusUrl) throw new Error('No se recibió statusUrl en la respuesta')
      return data

    } catch (err) {
      if (err.response) {
        // Log completo en consola del server (revisa la terminal/PM2 logs)
        console.error('[ytconvert] Body enviado:', JSON.stringify(body))
        console.error('[ytconvert] Status:', err.response.status)
        console.error('[ytconvert] Respuesta API:', JSON.stringify(err.response.data, null, 2))

        let apiMsg = err.response.data
        if (apiMsg && typeof apiMsg === 'object') {
          apiMsg =
            apiMsg.message ||
            apiMsg.error ||
            apiMsg.errors ||
            apiMsg.detail ||
            apiMsg
        }

        // Si después de extraer sigue siendo objeto/array, stringify de verdad
        if (apiMsg && typeof apiMsg === 'object') {
          apiMsg = JSON.stringify(apiMsg)
        }

        throw new Error(
          `API externa respondió ${err.response.status}: ${apiMsg} | body enviado: ${JSON.stringify(body)}`
        )
      }
      throw err
    }
  }

  // ─── Polling hasta completar ─────────────────────────────────
  async function waitDownload(statusUrl) {
    const timeout = Date.now() + 120000

    while (Date.now() < timeout) {
      const { data } = await axios.get(statusUrl, {
        headers: HEADERS,
        timeout: 15000,
      })

      if (data.status === 'completed') return data
      if (['failed', 'error'].includes(data.status))
        throw new Error(`Job falló con estado: ${data.status}`)

      await new Promise(r => setTimeout(r, 3000))
    }

    throw new Error('Timeout — el servidor tardó demasiado')
  }

  // ─── Principal ───────────────────────────────────────────────
  async function ytConvert(url, format = 'mp4', quality) {
    const isAudio = format === 'mp3'
    const selectedQuality = quality || (isAudio ? '320' : '1080p')

    const [info, job] = await Promise.all([
      getInfo(url),
      createJob(url, format, selectedQuality),
    ])

    const result = await waitDownload(job.statusUrl)

    return {
      title: info.title,
      author: info.author,
      thumbnail: info.thumbnail,
      format,
      requestedQuality: selectedQuality,
      selectedQuality: job.selectedQuality || result.selectedQuality || selectedQuality,
      duration: result.duration || null,
      download: result.downloadUrl,
      qualityChanged: job.qualityChanged || false,
      qualityChangeReason: job.qualityChangeReason || null,
    }
  }

  // ─── Endpoint ────────────────────────────────────────────────
  app.get('/download/ytconvert', async (req, res) => {
    try {
      const { url, format = 'mp4', quality } = req.query

      if (!url)
        return res.status(400).json({
          status: false,
          message: 'Falta ?url=',
        })

      const fmt = format.toLowerCase()
      if (!['mp4', 'mp3'].includes(fmt))
        return res.status(400).json({
          status: false,
          message: 'Format válido: mp4 | mp3',
        })

      if (fmt === 'mp4' && quality && !VIDEO_QUALITIES.includes(quality))
        return res.status(400).json({
          status: false,
          message: `Calidades MP4: ${VIDEO_QUALITIES.join(', ')}`,
        })

      if (fmt === 'mp3' && quality && !AUDIO_QUALITIES.includes(quality))
        return res.status(400).json({
          status: false,
          message: `Calidades MP3: ${AUDIO_QUALITIES.join(', ')}`,
        })

      const result = await ytConvert(url, fmt, quality)

      return res.json({ status: true, data: result })

    } catch (err) {
      // Log completo en consola del server para debug
      console.error('[ytconvert] Error:', err.message)

      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // 📋 Calidades disponibles
  app.get('/download/ytconvert/qualities', (req, res) => {
    return res.json({
      status: true,
      mp3: AUDIO_QUALITIES.map(q => q + 'k'),
      mp4: VIDEO_QUALITIES,
    })
  })

}
