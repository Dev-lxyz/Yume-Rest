/*
 * YouTube Downloader (JSON o Directo con ?quality=)
 * Base  : https://cnv.cx/v2
 * Route : GET /download/youtube
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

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

  const cache = new Map()
  const CACHE_TTL = 10 * 60 * 1000

  const MP4_QUALITIES = [1080, 720, 480, 360, 240, 144]
  const MP3_QUALITIES = [320, 256, 128]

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

  // Parsea "1080" o "1080p" → 1080 (mp4)
  // Parsea "320" o "320kbps" → 320 (mp3)
  function parseQuality(q) {
    if (!q) return null
    const s = String(q).toLowerCase().trim()

    // Audio
    if (s.includes('kbps')) {
      const num = parseInt(s.replace(/kbps$/, ''))
      if (!MP3_QUALITIES.includes(num)) return null
      return { format: 'mp3', value: num, label: `${num}kbps` }
    }

    // Video (con p o solo número)
    const numStr = s.replace(/p$/, '')
    if (/^\d+$/.test(numStr)) {
      const num = parseInt(numStr)
      if (!MP4_QUALITIES.includes(num)) return null
      return { format: 'mp4', value: num, label: `${num}p` }
    }

    return null
  }

  app.get('/download/youtube', async (req, res) => {
    try {
      const { url, quality } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const videoId = extractVideoId(url)
      if (!videoId) {
        return res.json({ status: false, message: '❀ Video ID inválido' })
      }

      // ═══════════════════════════════════════════
      //  MODO DIRECTO (con ?quality=)
      // ═══════════════════════════════════════════
      if (quality) {
        const parsed = parseQuality(quality)

        if (!parsed) {
          return res.json({
            status: false,
            message: `❀ quality inválida`,
            mp4_qualities: MP4_QUALITIES.map(q => `${q}p`),
            mp3_qualities: MP3_QUALITIES.map(q => `${q}kbps`)
          })
        }

        const key = await getKey(videoId)
        if (!key) {
          return res.json({ status: false, message: '❀ No se pudo obtener key' })
        }

        const conv = parsed.format === 'mp4'
          ? await convert(key, videoId, 'mp4', parsed.value, 128)
          : await convert(key, videoId, 'mp3', 720, parsed.value)

        if (!conv?.url) {
          return res.json({ status: false, message: '❌ Conversión falló' })
        }

        // Stream del archivo
        const dl = await axios.get(conv.url, {
          responseType: 'stream',
          timeout: 0,
          maxRedirects: 10,
          validateStatus: () => true,
          headers: {
            'User-Agent': UA,
            'Referer': FRAME + '/',
            'Origin': FRAME
          }
        })

        if (dl.status >= 400) {
          return res.status(dl.status).json({
            status: false,
            message: `❌ HTTP ${dl.status}`
          })
        }

        const mimetype = parsed.format === 'mp3' ? 'audio/mpeg' : 'video/mp4'
        const filename = conv.filename || `youtube_${videoId}_${parsed.label}.${parsed.format}`

        res.setHeader('Content-Type', mimetype)
        res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`)
        if (dl.headers['content-length']) {
          res.setHeader('Content-Length', dl.headers['content-length'])
        }
        res.setHeader('X-Quality', parsed.label)
        res.setHeader('X-Format', parsed.format)

        dl.data.pipe(res)
        dl.data.on('error', () => { if (!res.writableEnded) res.end() })
        res.on('close', () => { try { dl.data.destroy() } catch {} })
        return
      }

      // ═══════════════════════════════════════════
      //  MODO JSON (sin ?quality=)
      // ═══════════════════════════════════════════
      const cached = getCache(videoId)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()

      const [title, key] = await Promise.all([getTitle(videoId), getKey(videoId)])
      if (!key) throw new Error('No se pudo obtener key')

      const [mp4, mp3] = await Promise.all([
        Promise.all(
          MP4_QUALITIES.map(async q => {
            const { url: u, filename, status } = await convert(key, videoId, 'mp4', q, 128).catch(() => ({ url: null, filename: null, status: null }))
            return { quality: `${q}p`, format: 'mp4', url: u, filename, status }
          })
        ),
        Promise.all(
          MP3_QUALITIES.map(async q => {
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