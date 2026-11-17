module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  const AES_KEY = Buffer.from('qwertyuioplkjhgf', 'utf-8')
  const BASE_ORIGIN = 'https://fastvideosave.net'
  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    transformResponse: [v => v]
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

  function encryptUrl(url) {
    const cipher = crypto.createCipheriv('aes-128-ecb', AES_KEY, null)
    cipher.setAutoPadding(true)
    let hex = cipher.update(url, 'utf-8', 'hex')
    hex += cipher.final('hex')
    return hex
  }

  function isInstagram(url) {
    return /^https?:\/\/(www\.)?instagram\.com\//i.test(url)
  }

 
  async function downloadMedia(url) {
    if (!url || typeof url !== 'string') throw new Error('URL de Instagram requerida')

    const target = url.trim()

    const res = await client.get('https://api.videodropper.app/allinone', {
      headers: {
        'accept': '*/*',
        'origin': BASE_ORIGIN,
        'referer': BASE_ORIGIN + '/',
        'url': encryptUrl(target),
        'user-agent': USER_AGENT
      }
    })

    if (res.status < 200 || res.status >= 300) {
      const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data)
      throw new Error(text || `HTTP ${res.status}`)
    }

    const data = safeJson(res.data)
    if (!data) throw new Error('Respuesta no JSON')

    const videos = (data.video || []).map(v => ({
      url: v.video,
      thumbnail: v.thumbnail || null
    }))

    const images = (data.image || []).map(img =>
      typeof img === 'string' ? img : (img.url || img.image)
    )

    return {
      sourceUrl: target,
      type: videos.length > 0
        ? (images.length > 0 ? 'carousel' : 'video')
        : 'image',
      totalVideos: videos.length,
      totalImages: images.length,
      videos,
      images
    }
  }

  // ═══════════════════════════════════════════
  //  DOWNLOAD AUDIO
  // ═══════════════════════════════════════════
  async function downloadAudio(url) {
    if (!url || typeof url !== 'string') throw new Error('URL de Instagram requerida')

    const target = url.trim()

    const res = await client.get('https://api.videodropper.app/audio', {
      headers: {
        'accept': '*/*',
        'origin': BASE_ORIGIN,
        'referer': BASE_ORIGIN + '/',
        'url': encryptUrl(target),
        'user-agent': USER_AGENT
      }
    })

    if (res.status < 200 || res.status >= 300) {
      const text = typeof res.data === 'string' ? res.data : JSON.stringify(res.data)
      throw new Error(text || `HTTP ${res.status}`)
    }

    const data = safeJson(res.data)
    if (!data) throw new Error('Respuesta no JSON')

    const mediaList = (data.media || []).map(m => ({
      url: m.url,
      poster: m.poster || null
    }))

    return {
      sourceUrl: target,
      isAudio: Boolean(data.audio),
      media: mediaList
    }
  }

  app.get('/download/instagram', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      if (!isInstagram(url)) {
        return res.json({ status: false, message: '❀ URL de Instagram inválida' })
      }

      const cached = getCache(`media::${url}`)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await downloadMedia(url)

      setCache(`media::${url}`, data)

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