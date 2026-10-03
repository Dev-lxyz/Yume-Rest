/**
 * y2mate
 * Creator: IzzXd
 * Base: https://y2mate.in.net
 * Saluran: https://whatsapp.com/channel/0029VbCv97v9Bb5tC5cZFl0K
 * Note: req scrape bawa url
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const CNV = 'https://cnv.cx/v2'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'
  const FRAME = 'https://frame.y2meta-uk.com'

  const WM = {
    Creator: 'IzzXd',
    Saluran: 'https://whatsapp.com/channel/0029VbCv97v9Bb5tC5cZFl0K'
  }

  const http = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: {
      'User-Agent': UA,
      'Referer': FRAME + '/',
      'Origin': FRAME
    }
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  function extractVideoId(url) {
    const m = String(url).match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/)
    return m ? m[1] : null
  }

  async function getKey(videoId) {
    const res = await http.get(`${CNV}/sanity/key?id=${videoId}`)
    const json = safeJson(res.data)
    if (!json?.key) throw new Error('No se pudo obtener key')
    return json.key
  }

  async function convert(key, videoId, format, videoQuality, audioBitrate) {
    const res = await http.post(
      `${CNV}/converter`,
      new URLSearchParams({
        link: `https://youtu.be/${videoId}`,
        format,
        audioBitrate: String(audioBitrate),
        videoQuality: String(videoQuality),
        filenameStyle: 'pretty',
        vCodec: 'h264'
      }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'accept': '*/*',
          'key': key
        }
      }
    )
    const json = safeJson(res.data)
    return {
      url: json?.url || null,
      filename: json?.filename || null,
      status: json?.status || null
    }
  }

  async function getTitle(videoId) {
    try {
      const res = await axios.get(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
        { timeout: 10000 }
      )
      return res.data?.title || 'Unknown'
    } catch {
      return 'Unknown'
    }
  }

  // ============================
  //  GET /download/y2mate3
  // ============================
  app.get('/download/y2mate3', async (req, res) => {
    try {
      const { url, type } = req.query

      if (!url) {
        return res.json({
          ...WM,
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const videoId = extractVideoId(url)
      if (!videoId) {
        return res.json({
          ...WM,
          status: false,
          message: 'Video ID tidak válido'
        })
      }

      const started = Date.now()

      // Obtener título y key en paralelo
      const [title, key] = await Promise.all([getTitle(videoId), getKey(videoId)])

      const mp4Qualities = [1080, 720, 360, 240, 144]
      const mp3Qualities = [320, 256, 128]

      let mp4Results = []
      let mp3Results = []

      // Filtro opcional por type
      const wantMp4 = !type || type === 'mp4' || type === 'all'
      const wantMp3 = !type || type === 'mp3' || type === 'all'

      if (wantMp4) {
        mp4Results = await Promise.all(
          mp4Qualities.map(async (q) => {
            try {
              const { url, filename, status } = await convert(key, videoId, 'mp4', q, 128)
              return { quality: `${q}p`, format: 'mp4', url, filename, status }
            } catch (e) {
              return { quality: `${q}p`, format: 'mp4', url: null, filename: null, error: e.message }
            }
          })
        )
      }

      if (wantMp3) {
        mp3Results = await Promise.all(
          mp3Qualities.map(async (q) => {
            try {
              const { url, filename, status } = await convert(key, videoId, 'mp3', 720, q)
              return { quality: `${q}kbps`, format: 'mp3', url, filename, status }
            } catch (e) {
              return { quality: `${q}kbps`, format: 'mp3', url: null, filename: null, error: e.message }
            }
          })
        )
      }

      res.json({
        ...WM,
        status: true,
        videoId,
        title,
        mp4: mp4Results,
        mp3: mp3Results,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        ...WM,
        status: false,
        message: err.message
      })
    }
  })

}