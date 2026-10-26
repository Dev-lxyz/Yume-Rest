/*
 * SnapAny URL Extractor
 * Base  : https://api.snapany.com
 * Route : GET /download/snapany
 *
 * Author original: Kayllano Aveline
 * Website: xalixia.biz.id
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  const API = 'https://api.snapany.com/v1/extract/post'

  const BASE_HEADERS = {
    'accept': '*/*',
    'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'content-type': 'application/json',
    'origin': 'https://snapany.com',
    'referer': 'https://snapany.com/',
    'sec-ch-ua': '"Google Chrome";v="147", "Not.A/Brand";v="8", "Chromium";v="147"',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'user-agent': 'Mozilla/5.0 (Linux; Android 6.0; Nexus 5 Build/MRA58N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5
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

  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  function formatSize(bytes) {
    if (!bytes) return 'Unknown'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
  }

  function formatDuration(sec) {
    if (!sec || isNaN(sec)) return '0:00'
    const s = Math.floor(Number(sec))
    const m = Math.floor(s / 60)
    const r = s % 60
    return `${m}:${String(r).padStart(2, '0')}`
  }

  function generateDynamicHeaders() {
    const timestamp = Date.now()
    const timezone = 'Asia/Bangkok'

    const hash = crypto
      .createHash('sha256')
      .update(`${timestamp}${timezone}snapany`)
      .digest('hex')

    return {
      ...BASE_HEADERS,
      'g-timestamp': timestamp.toString(),
      'g-timezone': timezone,
      'g-footer': hash
    }
  }

  // ═══════════════════════════════════════════
  //  EXTRACTOR
  // ═══════════════════════════════════════════
  async function getDownloadUrls(url) {
    const headers = generateDynamicHeaders()

    const res = await client.post(API, { link: url }, { headers })
    const data = safeJson(res.data)

    if (!data) throw new Error('Respuesta no JSON')
    if (data.error) throw new Error(data.error)
    if (!Array.isArray(data.medias) || !data.medias.length) {
      throw new Error('No se encontraron medios en la respuesta')
    }

    const video = data.medias.find(m => m.media_type === 'video')
    const audio = data.medias.find(m => m.media_type === 'audio')

    if (!video) throw new Error('No se encontró video')

    const result = {
      title: data.text || null,
      duration_seconds: video.duration || 0,
      duration: formatDuration(video.duration),
      thumbnail: video.preview_url || null,
      video_urls: [],
      audio_only: null,
      subtitles: [],
      stats: null
    }

    // Formatos de video
    if (Array.isArray(video.formats)) {
      for (const format of video.formats) {
        result.video_urls.push({
          quality: format.quality_note || null,
          quality_value: format.quality || null,
          video_url: format.video_url || null,
          video_size: format.video_size ? formatSize(format.video_size) : 'Unknown',
          video_size_bytes: format.video_size || 0,
          video_size_mb: toMB(format.video_size),
          has_separate_audio: format.separate === 1,
          audio_url: format.audio_url || null,
          audio_size: format.audio_size ? formatSize(format.audio_size) : 'Unknown',
          audio_size_bytes: format.audio_size || 0,
          audio_size_mb: toMB(format.audio_size),
          proxy_url: format.video_proxy_url || null,
          audio_proxy_url: format.audio_proxy_url || null
        })
      }
    }

    // Audio solo
    if (audio) {
      result.audio_only = {
        url: audio.resource_url || null,
        duration: audio.duration || 0,
        duration_formatted: formatDuration(audio.duration)
      }
    }

    // Subtítulos
    if (Array.isArray(video.subtitles)) {
      for (const sub of video.subtitles) {
        const urls = {}
        if (Array.isArray(sub.urls)) {
          for (const u of sub.urls) {
            urls[u.format] = u.url
          }
        }
        result.subtitles.push({
          language: sub.language_name || null,
          language_code: sub.language_tag || null,
          urls
        })
      }
    }

    // Stats
    if (data.stats) {
      result.stats = {
        views: data.stats.view_count || 0,
        likes: data.stats.like_count || 0,
        comments: data.stats.comment_count || 0
      }
    }

    return result
  }

  // ============================
  //  GET /download/snapany
  // ============================
  app.get('/download/ytdl', async (req, res) => {
    try {
      const { url, quality } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!/^https?:\/\//i.test(url)) {
        return res.json({
          status: false,
          message: '❀ URL inválida'
        })
      }

      const cacheKey = url + '::' + (quality || 'all')
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await getDownloadUrls(url)

      // Filtro opcional por calidad (ej: ?quality=720)
      let finalData = data
      if (quality) {
        const q = String(quality).toLowerCase()
        const filtered = data.video_urls.filter(v =>
          String(v.quality || '').toLowerCase().includes(q) ||
          String(v.quality_value || '').toLowerCase() === q
        )

        if (!filtered.length) {
          return res.json({
            status: false,
            message: `❀ Calidad "${quality}" no disponible`,
            available_qualities: data.video_urls.map(v => v.quality)
          })
        }

        finalData = { ...data, video_urls: filtered }
      }

      setCache(cacheKey, finalData)

      res.json({
        status: true,
        cached: false,
        data: finalData,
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