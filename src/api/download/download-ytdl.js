module.exports = function (app) {
  const axios = require('axios')

  const CNV = 'https://cnv.cx/v2'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'
  const FRAME = 'https://frame.y2meta-uk.com'

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5,
    headers: {
      'User-Agent': UA,
      'Referer': FRAME + '/',
      'Origin': FRAME
    }
  })

  // ─── Cache 10 min ───
  const cache = new Map()
  const CACHE_TTL = 10 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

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
    const res = await client.get(`${CNV}/sanity/key?id=${videoId}`)
    const data = safeJson(res.data)
    return data?.key || null
  }

  async function convert(key, videoId, format, videoQuality, audioBitrate) {
    const res = await client.post(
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
    const data = safeJson(res.data)
    return {
      url: data?.url || null,
      filename: data?.filename || null,
      status: data?.status || null
    }
  }

  async function getTitle(videoId) {
    try {
      const res = await client.get(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`
      )
      const data = safeJson(res.data)
      return data?.title || 'Unknown'
    } catch {
      return 'Unknown'
    }
  }

  app.get('/download/youtube', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const videoId = extractVideoId(url)
      if (!videoId) {
        return res.json({ status: false, message: '❀ Video ID inválido' })
      }

      const cached = getCache(videoId)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()

      // Título + key en paralelo
      const [title, key] = await Promise.all([getTitle(videoId), getKey(videoId)])
      if (!key) throw new Error('No se pudo obtener key')

      const mp4Qualities = [1080, 720, 360, 240, 144]
      const mp3Qualities = [320, 256, 128]

      // Convertir todas las calidades en paralelo
      const [mp4, mp3] = await Promise.all([
        Promise.all(
          mp4Qualities.map(async q => {
            const { url: u, filename, status } = await convert(key, videoId, 'mp4', q, 128).catch(() => ({ url: null, filename: null, status: null }))
            return { quality: `${q}p`, format: 'mp4', url: u, filename, status }
          })
        ),
        Promise.all(
          mp3Qualities.map(async q => {
            const { url: u, filename, status } = await convert(key, videoId, 'mp3', 720, q).catch(() => ({ url: null, filename: null, status: null }))
            return { quality: `${q}kbps`, format: 'mp3', url: u, filename, status }
          })
        )
      ])

      const data = {
        videoId,
        title,
        mp4,
        mp3,
        total_mp4: mp4.filter(m => m.url).length,
        total_mp3: mp3.filter(m => m.url).length
      }

      setCache(videoId, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}