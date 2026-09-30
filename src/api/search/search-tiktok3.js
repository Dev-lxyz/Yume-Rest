module.exports = function (app) {
  const axios = require('axios')

  const API = 'https://api.stellarwa.xyz/search/tiktok'
  const KEY = 'proyectsV2'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  // ─── Cache 30 segundos ───
  const cache = new Map()
  const CACHE_TTL = 30 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  setInterval(() => {
    const now = Date.now()
    for (const [k, v] of cache.entries()) {
      if (now > v.exp) cache.delete(k)
    }
  }, 5 * 60 * 1000).unref?.()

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

  // ============ Search base (sin limit, lo aplicamos nosotros) ============
  async function searchTikTok(query) {
    const res = await client.get(API, {
      params: { query, key: KEY },
      headers: { 'User-Agent': UA }
    })

    const json = safeJson(res.data)
    if (!json || !Array.isArray(json.result)) {
      throw new Error(json?.message || 'Respuesta inválida de la API')
    }

    return json
  }

  // ============ Upload a /files ============
  async function uploadToFiles(req, targetUrl) {
    try {
      const base = `${req.protocol}://${req.get('host')}`
      const res = await axios.get(`${base}/Api/files`, {
        params: { url: targetUrl },
        timeout: 60000,
        validateStatus: () => true
      })

      const data = safeJson(res.data)
      if (!data || data.status !== true) return null

      return {
        dl: data.data?.dl || null,
        size: data.data?.size || null,
        sizeMB: toMB(data.data?.size),
        id: data.data?.id || null,
        filename: data.data?.filename || null
      }
    } catch {
      return null
    }
  }

  // ============ Formatear item ============
  function formatItem(item) {
    const withWm = item.size?.with_watermark ?? null
    const withoutWm = item.size?.without_watermark ?? null

    return {
      title: item.title || null,
      id: item.id || null,
      link: item.id ? `https://www.tiktok.com/@${item.author?.nickname || 'user'}/video/${item.id}` : null,
      dl_url: item.dl || null,
      watermark: item.watermark || null,
      taken_at: item.taken_at || null,
      region: item.region || null,
      duration: item.duration || null,
      cover: item.cover || null,
      music: item.music ? {
        id: item.music.id || null,
        title: item.music.title || null,
        author: item.music.author || null,
        album: item.music.album || null,
        duration: item.music.duration || null,
        original: item.music.original || null,
        copyright: item.music.copyright || null,
        url: item.music.url || null
      } : null,
      stats: {
        views: item.stats?.views ?? 0,
        likes: item.stats?.likes ?? 0,
        comments: item.stats?.comments ?? 0,
        shares: item.stats?.shares ?? 0,
        downloads: item.stats?.downloads ?? 0
      },
      author: {
        id: item.author?.id || null,
        nickname: item.author?.nickname || null,
        fullname: item.author?.fullname || null,
        avatar: item.author?.avatar || null
      },
      size: {
        with_watermark: withWm,
        with_watermark_MB: withWm ? `${toMB(withWm)} MB` : null,
        without_watermark: withoutWm,
        without_watermark_MB: withoutWm ? `${toMB(withoutWm)} MB` : null
      }
    }
  }

  // ============================
  //  GET /search/tiktok/v3
  // ============================
  app.get('/search/tiktok/v3', async (req, res) => {
    try {
      const { q, limit = 10, file } = req.query

      if (!q) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 10, 1), 50)
      const shouldUpload = String(file).toLowerCase() === 'true'

      const cacheKey = `${q}`
      const cached = getCache(cacheKey)

      if (cached && !shouldUpload) {
        const sliced = cached.result.slice(0, lim).map(formatItem)
        return res.json({
          status: true,
          cached: true,
          creator: cached.creator || "I'm Diego and CheirZ",
          query: q,
          limit: lim,
          total: sliced.length,
          result: sliced
        })
      }

      const started = Date.now()
      const json = cached || await searchTikTok(q)

      if (!cached) setCache(cacheKey, json)

      let result = (json.result || []).slice(0, lim).map(formatItem)

      // Si pidió upload → subir dl + cover + avatar + music + watermark a /files
      if (shouldUpload) {
        const uploaded = await Promise.all(
          result.map(async (item) => {
            const out = { ...item }

            // Video
            if (item.dl) {
              const videoUpload = await uploadToFiles(req, item.dl)
              if (videoUpload) {
                out.dl = videoUpload.dl
                out.dl_size = videoUpload.size
                out.dl_sizeMB = videoUpload.sizeMB ? `${videoUpload.sizeMB} MB` : null
                out.dl_id = videoUpload.id
                out.dl_filename = videoUpload.filename
              }
            }

            // Cover
            if (item.cover) {
              const coverUpload = await uploadToFiles(req, item.cover)
              if (coverUpload) {
                out.cover = coverUpload.dl
                out.cover_size = coverUpload.size
                out.cover_sizeMB = coverUpload.sizeMB ? `${coverUpload.sizeMB} MB` : null
              }
            }

            // Avatar del autor
            if (item.author?.avatar) {
              const avatarUpload = await uploadToFiles(req, item.author.avatar)
              if (avatarUpload) {
                out.author = {
                  ...out.author,
                  avatar: avatarUpload.dl,
                  avatar_size: avatarUpload.size,
                  avatar_sizeMB: avatarUpload.sizeMB ? `${avatarUpload.sizeMB} MB` : null
                }
              }
            }

            // Música
            if (item.music?.url) {
              const musicUpload = await uploadToFiles(req, item.music.url)
              if (musicUpload) {
                out.music = {
                  ...out.music,
                  url: musicUpload.dl,
                  size: musicUpload.size,
                  sizeMB: musicUpload.sizeMB ? `${musicUpload.sizeMB} MB` : null
                }
              }
            }

            // Watermark
            if (item.watermark) {
              const wmUpload = await uploadToFiles(req, item.watermark)
              if (wmUpload) {
                out.watermark = wmUpload.dl
                out.watermark_size = wmUpload.size
                out.watermark_sizeMB = wmUpload.sizeMB ? `${wmUpload.sizeMB} MB` : null
              }
            }

            return out
          })
        )

        result = uploaded
      }

      res.json({
        status: true,
        cached: !!cached,
        query: q,
        limit: lim,
        total: result.length,
        uploaded: shouldUpload,
        result,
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