module.exports = function (app) {
  const axios = require("axios")
  const https = require("https")

  // ✅ Agente keep-alive para reutilizar conexiones (más velocidad)
  const keepAlive = new https.Agent({
    keepAlive: true,
    keepAliveMsecs: 30000,
    maxSockets: 64
  })

  // ✅ Cliente axios reutilizable (evita recrear configuración en cada request)
  const client = axios.create({
    timeout: 8000,
    httpsAgent: keepAlive,
    decompress: true,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Accept": "application/json, text/plain, */*",
      "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
      "Accept-Encoding": "gzip, deflate, br",
      "Referer": "https://www.tikwm.com/",
      "Connection": "keep-alive"
    }
  })

  // ✅ Cache simple con TTL (5 min) para acelerar repeticiones
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000
  const CACHE_MAX = 500

  const getCache = (key) => {
    const hit = cache.get(key)
    if (!hit) return null
    if (hit.expires < Date.now()) {
      cache.delete(key)
      return null
    }
    return hit.value
  }
  const setCache = (key, value) => {
    if (cache.size >= CACHE_MAX) {
      cache.delete(cache.keys().next().value)
    }
    cache.set(key, { value, expires: Date.now() + CACHE_TTL })
  }

  // ===== Helpers de formato =====
  const formatNumber = (num) =>
    new Intl.NumberFormat("de-DE").format(num || 0)

  const formatDuration = (sec) => {
    if (!sec) return "0:00"
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return `${m}:${s.toString().padStart(2, "0")}`
  }

  const formatDateTime = (timestamp) => {
    if (!timestamp) return ""
    return new Date(timestamp * 1000)
      .toLocaleString("es-ES", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        second: "2-digit",
        hour12: true
      })
      .replace(",", "")
      .replace(/^\w/, (c) => c.toUpperCase())
  }

  // ✅ Formato tipo "10/14/2026 • 4:27:33 PM"
  const formatMusicDate = (timestamp) => {
    if (!timestamp) return ""
    const d = new Date(timestamp * 1000)
    const date = d.toLocaleDateString("en-US", {
      month: "2-digit",
      day: "2-digit",
      year: "numeric"
    })
    const time = d.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    })
    return `${date} • ${time}`
  }

  app.get("/download/tiktok", async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.json({
          status: false,
          message: "Falta el parámetro 'url'"
        })

      // Cache hit
      const cached = getCache(url)
      if (cached) return res.json(cached)

      const api = `https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`
      const { data } = await client.get(api)

      if (!data || data.code !== 0)
        return res.json({
          status: false,
          message: "No se pudo procesar el video"
        })

      const v = data.data

      // ✅ Detección de tipo (imagen / video)
      const isImage = Array.isArray(v.images) && v.images.length > 0
      const type = isImage ? "image" : "video"

      const sizeMB = v.size
        ? (v.size / 1048576).toFixed(2) + " MB"
        : "0.00 MB"

      // ✅ music_info normalizado (con fecha corta)
      const musicInfo = v.music_info
        ? {
            id: v.music_info.id,
            title: v.music_info.title || "",
            author: v.music_info.author || "",
            album: v.music_info.album || "",
            duration: formatDuration(v.music_info.duration),
            original: !!v.music_info.original,
            cover: v.music_info.cover || "",
            download: v.music_info.play || "",
            date: formatMusicDate(v.music_info.create_time)
          }
        : null

      const payload = {
        status: true,
        data: {
          id: v.id,
          type, // "video" | "image"
          title: v.title || "",
          duration: formatDuration(v.duration),
          region: v.region || "",
          author: {
            username: v.author?.unique_id || "",
            name: v.author?.nickname || "",
            avatar: v.author?.avatar || ""
          },
          size: sizeMB,
          status: v.play ? "Available" : "Not Available",
          stats: {
            likes: formatNumber(v.digg_count),
            comments: formatNumber(v.comment_count),
            views: formatNumber(v.play_count),
            favorites: formatNumber(v.collect_count),
            shares: formatNumber(v.share_count),
            downloads: formatNumber(v.download_count || "0")
          },
          date: formatDateTime(v.create_time),
          audio: `᥆rіgіᥒᥲᥣ s᥆ᥙᥒძ - ${v.author?.nickname} - ${v.author?.unique_id}`,
          link: `https://www.tiktok.com/@${v.author?.unique_id}/video/${v.id}`,

          // ✅ Media: video o imágenes
          media: isImage
            ? {
                type: "image",
                count: v.images.length,
                images: v.images,
                download: null,
                watermark: null
              }
            : {
                type: "video",
                download: v.play,
                watermark: v.wmplay
              },

          // Retro-compatibilidad (video)
          download: isImage ? null : v.play,
          watermark: isImage ? null : v.wmplay,
          images: isImage ? v.images : [],

          // ✅ Audio / Música
          audio_download: isImage ? (v.music || v.play) : (v.music || null),
          music_info: musicInfo,

          cover: v.cover
        }
      }

      setCache(url, payload)
      res.json(payload)
    } catch (error) {
      res.json({
        status: false,
        message: "Error al procesar la solicitud"
      })
    }
  })
}