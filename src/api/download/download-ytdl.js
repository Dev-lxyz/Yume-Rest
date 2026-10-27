module.exports = function (app) {
  const axios = require('axios')

  const API = 'https://api.ytultra.com/ikool/youtube/download'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  const AUDIO_RE = /kbps|audio only|audio-only|\.m4a\]|\.mp3\]|\.aac\]|\.weba\]|weba|opus/i

  const client = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    maxRedirects: 5,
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

  // ═══════════════════════════════════════════
  //  HELPERS
  // ═══════════════════════════════════════════
  function extractVideoId(url) {
    const raw = String(url || '').trim()
    if (/^[\w-]{11}$/.test(raw)) return raw
    const m = raw.match(/youtu\.be\/([\w-]{11})|youtube\.com\/(?:embed\/|v\/|shorts\/|live\/)([\w-]{11})|[?&]v=([\w-]{11})/i)
    return m ? (m[1] || m[2] || m[3] || null) : null
  }

  function isAudio(m) {
    return AUDIO_RE.test(String(m?.format || ''))
  }

  function ext(m) {
    return (String(m?.format || '').match(/\[\.(\w+)\]/i)?.[1] || 'mp4').toLowerCase()
  }

  function height(m) {
    const q = String(m?.quality || '')
    const n = q.match(/(\d{2,4})\s*p/i)
    if (n) return parseInt(n[1], 10)
    if (/4k/i.test(q)) return 2160
    if (/2k/i.test(q)) return 1440
    return 0
  }

  function sizeText(m) {
    if (m?.sizeStr) return String(m.sizeStr)
    const s = Number(m?.fileSize)
    if (!Number.isFinite(s) || s < 0) return '-'
    if (s >= 1073741824) return (s / 1073741824).toFixed(2) + ' GB'
    if (s >= 1048576) return (s / 1048576).toFixed(2) + ' MB'
    if (s >= 1024) return (s / 1024).toFixed(1) + ' KB'
    return s + ' B'
  }

  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  // ═══════════════════════════════════════════
  //  SCRAPER
  // ═══════════════════════════════════════════
  async function scrape(url) {
    const id = extractVideoId(url)
    if (!id) throw new Error('URL/ID de YouTube inválido')

    const res = await client.post(
      API,
      { url: `https://www.youtube.com/watch?v=${id}` },
      {
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Origin': 'https://www.ytultra.com',
          'Referer': 'https://www.ytultra.com/',
          'User-Agent': UA
        }
      }
    )

    const body = safeJson(res.data)
    if (!body || (String(body.code) !== '0000' && Number(body.code) !== 0)) {
      throw new Error(body?.msg || body?.message || 'Error en scrape (code: ' + body?.code + ')')
    }

    const data = body.data || {}
    return {
      id,
      title: data.title || null,
      duration: data.duration || 0,
      thumbnail: data.imageUrl || null,
      medias: data.medias || []
    }
  }

  // ═══════════════════════════════════════════
  //  FORMATEAR MEDIA
  // ═══════════════════════════════════════════
  function formatMedia(m) {
    return {
      type: isAudio(m) ? 'audio' : 'video',
      quality: m.quality || null,
      height: height(m) || null,
      format: m.format || null,
      ext: ext(m),
      fileSize: m.fileSize || null,
      size_mb: toMB(m.fileSize),
      size_formatted: sizeText(m),
      locked: m.locked === true,
      url: m.url || null
    }
  }

  // ============================
  //  GET /download/ytdl
  // ============================
  app.get('/download/ytdl', async (req, res) => {
    try {
      const { url, type, quality, all } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      if (!extractVideoId(url)) {
        return res.json({ status: false, message: '❀ URL de YouTube inválida' })
      }

      const showAll = String(all) === '1' || String(type) === 'all'

      const cacheKey = `${url}::${type || 'all'}::${quality || 'any'}::${showAll}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const raw = await scrape(url)

      let medias = raw.medias.map(formatMedia)

      // ─── Modo ALL: devuelve TODOS los medias sin filtros ───
      if (showAll) {
        // Ordenar: videos por height desc, audios después
        const videos = medias.filter(m => m.type === 'video').sort((a, b) => (b.height || 0) - (a.height || 0))
        const audios = medias.filter(m => m.type === 'audio')
        medias = [...videos, ...audios]

        const data = {
          id: raw.id,
          title: raw.title,
          duration: raw.duration,
          duration_formatted: raw.duration ? `${Math.floor(raw.duration / 60)}:${String(raw.duration % 60).padStart(2, '0')}` : null,
          thumbnail: raw.thumbnail,
          mode: 'all',
          total: medias.length,
          total_videos: videos.length,
          total_audios: audios.length,
          medias
        }

        setCache(cacheKey, data)

        return res.json({
          status: true,
          cached: false,
          data,
          time_ms: Date.now() - started
        })
      }

      // ─── Filtros normales ───
      if (type === 'video' || type === 'audio') {
        medias = medias.filter(m => m.type === type)
      }

      if (quality) {
        const q = String(quality).toLowerCase().replace(/p$/, '')
        const filtered = medias.filter(m => {
          const mq = String(m.quality || '').toLowerCase().replace(/p$/, '')
          return mq === q || String(m.height) === q
        })

        if (!filtered.length) {
          return res.json({
            status: false,
            message: `❀ Calidad "${quality}" no disponible`,
            available: {
              video: [...new Set(medias.filter(m => m.type === 'video').map(m => m.quality))],
              audio: [...new Set(medias.filter(m => m.type === 'audio').map(m => m.quality))]
            }
          })
        }

        medias = filtered
      }

      // ─── Separar y ordenar ───
      const videos = medias
        .filter(m => m.type === 'video')
        .sort((a, b) => (b.height || 0) - (a.height || 0))

      const audios = medias.filter(m => m.type === 'audio')

      const locked = videos.filter(v => v.locked).map(v => v.quality)

      const bestVideo = videos.find(v => !v.locked && v.url) || null
      const bestAudio = audios.find(a => !a.locked && a.url) || null

      const data = {
        id: raw.id,
        title: raw.title,
        duration: raw.duration,
        duration_formatted: raw.duration ? `${Math.floor(raw.duration / 60)}:${String(raw.duration % 60).padStart(2, '0')}` : null,
        thumbnail: raw.thumbnail,
        mode: 'filtered',
        total_videos: videos.length,
        total_audios: audios.length,
        video: videos,
        audio: audios,
        locked_qualities: locked.length ? locked : null,
        best: {
          video: bestVideo,
          audio: bestAudio
        }
      }

      setCache(cacheKey, data)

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