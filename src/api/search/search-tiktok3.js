/*
 * TikTok Search (stats completos)
 * Base  : https://api.stellarwa.xyz
 * Route : GET /search/tiktok
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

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

  // ─── Cache 1 minuto ───
  const cache = new Map()
  const CACHE_TTL = 1 * 60 * 1000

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

  // ============ Search base ============
  async function searchTikTok(query, limit = 10) {
    const res = await client.get(API, {
      params: { query, limit, key: KEY },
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

  // ============ Formatear item COMPLETO (igual que stellar) ============
  function formatItem(item) {
    return {
      title: item.title || null,
      id: item.id || null,
      dl: item.dl || null,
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
        with_watermark: item.size?.with_watermark ?? null,
        with_watermark_MB: toMB(item.size?.with_watermark),
        without_watermark: item.size?.without_watermark ?? null,
        without_watermark_MB: toMB(item.size?.without_watermark)
      }
    }
  }

  // ============================
  //  GET /search/tiktok
  // ============================
  app.get('/search/tiktok/v3', async (req, res) => {
    try {
      const { query, q, limit = 10, file, upload } = req.query

      const keyword = query || q
      if (!keyword) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?query= o ?q='
        })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 10, 1), 50)
      const shouldUpload = String(file).toLowerCase() === 'true' || String(upload).toLowerCase() === 'true'

      const cacheKey = `${keyword}::${lim}`
      const cached = getCache(cacheKey)

      if (cached && !shouldUpload) {
        return res.json({
          status: true,
          cached: true,
          creator: cached.creator || "I'm Diego and CheirZ",
          query: keyword,
          limit: lim,
          total: cached.result.length,
          result: cached.result.map(formatItem)
        })
      }

      const started = Date.now()
      const json = cached || await searchTikTok(keyword, lim)

      if (!cached) setCache(cacheKey, json)

      let result = (json.result || []).map(formatItem)

      // Si pidió upload → subir dl + cover + music a /files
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
                out.dl_sizeMB = videoUpload.sizeMB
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
                out.cover_sizeMB = coverUpload.sizeMB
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
                  avatar_sizeMB: avatarUpload.sizeMB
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
                  sizeMB: musicUpload.sizeMB
                }
              }
            }

            // Watermark (si existe)
            if (item.watermark) {
              const wmUpload = await uploadToFiles(req, item.watermark)
              if (wmUpload) {
                out.watermark = wmUpload.dl
                out.watermark_size = wmUpload.size
                out.watermark_sizeMB = wmUpload.sizeMB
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
        query: keyword,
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