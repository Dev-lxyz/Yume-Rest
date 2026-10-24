module.exports = function (app) {
  const axios = require('axios')
  const CryptoJS = require('crypto-js')

  const API_BASE = 'https://api.vidssave.com'
  const HOST = 'id.vidssave.com'
  const DOMAIN = 'api-ak.vidssave.com'

  const HEADERS = {
    'Content-Type': 'application/x-www-form-urlencoded',
    'Origin': `https://${HOST}`,
    'Referer': `https://${HOST}/`,
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
  }

  const AES_STR = '4c9b7d2e'.repeat(3).concat('4c9b7d21')
  const AES_KEY = CryptoJS.enc.Utf8.parse(AES_STR)
  const AES_IV = CryptoJS.enc.Utf8.parse(AES_STR.substring(0, 16))

  const client = axios.create({
    timeout: 60000,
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

  function formatSize(bytes) {
    if (!bytes || isNaN(bytes)) return 'Unknown'
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(2) + ' MB'
    return Math.round(bytes / 1024) + ' KB'
  }

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // ═══════════════════════════════════════════
  //  DESENCRIPTAR AES
  // ═══════════════════════════════════════════
  function decryptData(str) {
    const dec = CryptoJS.AES.decrypt(str, AES_KEY, {
      iv: AES_IV,
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.ZeroPadding
    })

    const text = dec.toString(CryptoJS.enc.Utf8).replace(/\0+$/, '')
    return JSON.parse(text)
  }

  // ═══════════════════════════════════════════
  //  POST a la API (parse / download)
  // ═══════════════════════════════════════════
  async function postApi(path, auth, extraBody) {
    const payload = new URLSearchParams({
      hostname: HOST,
      auth,
      domain: DOMAIN,
      ...extraBody
    })

    const res = await client.post(
      `${API_BASE}/api/contentsite_api/media/${path}`,
      payload.toString(),
      { headers: HEADERS }
    )

    const data = safeJson(res.data)
    if (!data || data.status !== 1) {
      throw new Error(data?.msg || `Error al acceder ${path}`)
    }

    return decryptData(data.data)
  }

  // ═══════════════════════════════════════════
  //  RESOLVER LINK DE DESCARGA (SSE)
  // ═══════════════════════════════════════════
  async function resolveDlLink(resourceContent) {
    try {
      const { task_id } = await postApi('download', '4c9b7d21', {
        request: resourceContent
      })

      const sseUrl = `${API_BASE}/sse/contentsite_api/media/download_query?auth=20250901majwlqo&domain=${DOMAIN}&task_id=${encodeURIComponent(task_id)}&download_domain=vidssave.com&origin=content_site`

      for (let i = 0; i < 15; i++) {
        await new Promise(r => setTimeout(r, 2000))

        try {
          const sseRes = await client.get(sseUrl, {
            headers: { ...HEADERS, 'Accept': 'text/event-stream' }
          })

          const text = typeof sseRes.data === 'string' ? sseRes.data : String(sseRes.data)

          for (const line of text.split('\n')) {
            if (!line.startsWith('data:')) continue
            const payload = safeJson(line.slice(5).trim())
            if (payload?.download_link) return payload.download_link
          }
        } catch {}
      }
    } catch (e) {
      console.error('[vidssave] resolve:', e.message)
    }

    return null
  }

  // ═══════════════════════════════════════════
  //  PARSE + RESOLVER TODOS LOS LINKS
  // ═══════════════════════════════════════════
  async function scrapeVidsSave(url) {
    const info = await postApi('parse', '4c9b7d21', {
      origin: 'source',
      link: url
    })

    if (!info?.resources?.length) {
      throw new Error('No se encontraron recursos de video/audio')
    }

    const validResources = info.resources.filter(r =>
      (r.type === 'video' && String(r.format || '').toUpperCase() === 'MP4') ||
      (r.type === 'audio')
    )

    const processed = await Promise.all(validResources.map(async (r) => {
      const link = await resolveDlLink(r.resource_content)
      if (!link) return null

      return {
        type: r.type,
        format: r.format || 'Unknown',
        quality: r.quality || 'N/A',
        size: r.size || null,
        size_formatted: formatSize(r.size),
        url: link
      }
    }))

    const results = processed.filter(Boolean)

    const videos = results
      .filter(r => r.type === 'video')
      .sort((a, b) => parseInt(b.quality) - parseInt(a.quality))

    const audios = results.filter(r => r.type === 'audio')

    return {
      title: info.title || 'Unknown',
      thumbnail: info.thumbnail || null,
      duration: info.duration || 0,
      duration_formatted: formatDuration(info.duration),
      total_videos: videos.length,
      total_audios: audios.length,
      video: videos,
      audio: audios
    }
  }

  function formatDuration(sec) {
    if (!sec || isNaN(sec)) return '00:00'
    const s = Math.floor(Number(sec))
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const r = s % 60
    const pad = n => String(n).padStart(2, '0')
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`
  }

  // ═══════════════════════════════════════════
  //  HANDLER REUTILIZABLE
  // ═══════════════════════════════════════════
  function createHandler(filter) {
    return async (req, res) => {
      try {
        const { url } = req.query

        if (!url) {
          return res.json({ status: false, message: '❀ Falta parametro ?url=' })
        }

        const cacheKey = `${url}::${filter || 'all'}`
        const cached = getCache(cacheKey)
        if (cached) {
          return res.json({ status: true, cached: true, data: cached })
        }

        const started = Date.now()
        const full = await scrapeVidsSave(url)

        let data
        if (filter === 'video') {
          data = {
            title: full.title,
            thumbnail: full.thumbnail,
            duration: full.duration,
            duration_formatted: full.duration_formatted,
            total: full.total_videos,
            video: full.video
          }
        } else if (filter === 'audio') {
          data = {
            title: full.title,
            thumbnail: full.thumbnail,
            duration: full.duration,
            duration_formatted: full.duration_formatted,
            total: full.total_audios,
            audio: full.audio
          }
        } else {
          data = full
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
    }
  }

  // ============================
  //  GET /download/vidssave        → ambos (video + audio)
  //  GET /download/vidssave/video  → solo video
  //  GET /download/vidssave/audio  → solo audio
  // ============================
  app.get('/download/ytdl', createHandler(null))
  app.get('/download/ytdl/video', createHandler('video'))
  app.get('/download/ytdl/audio', createHandler('audio'))

}