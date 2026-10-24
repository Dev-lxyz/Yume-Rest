/*
 * YouTube Video Downloader (Xrina API)
 * Base  : https://apiii-xrina.my.id/download/aio2
 * Route : GET /download/ytv
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const API = 'https://apiii-xrina.my.id/download/aio2'

  const client = axios.create({
    timeout: 45000,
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

  function formatSize(bytes) {
    if (!bytes || isNaN(bytes)) return 'Unknown'
    const sizes = ['B', 'KB', 'MB', 'GB']
    let i = 0
    let val = Number(bytes)
    while (val >= 1024 && i < sizes.length - 1) { val /= 1024; i++ }
    return `${val.toFixed(2)} ${sizes[i]}`
  }

  // Extrae el size desde la descripción o hace HEAD
  async function extractSize(fmt) {
    // 1. Intentar desde description ("Video MP4 · 720p · 11.55 MB")
    const desc = String(fmt.description || '')
    const match = desc.match(/([\d.]+)\s*(MB|GB|KB|B)/i)
    if (match) {
      return {
        size: null,
        size_formatted: `${match[1]} ${match[2].toUpperCase()}`
      }
    }

    // 2. Intentar desde fmt.size si existe
    if (fmt.size && !isNaN(fmt.size)) {
      const bytes = Number(fmt.size)
      return {
        size: bytes,
        size_formatted: formatSize(bytes)
      }
    }

    // 3. HEAD al downloadUrl
    try {
      const res = await axios.head(fmt.downloadUrl, {
        timeout: 10000,
        maxRedirects: 5,
        validateStatus: () => true,
        headers: { 'User-Agent': 'Mozilla/5.0' }
      })
      const len = res.headers['content-length']
      if (len) {
        const bytes = Number(len)
        return {
          size: bytes,
          size_formatted: formatSize(bytes)
        }
      }
    } catch {}

    return { size: null, size_formatted: 'Unknown' }
  }

  async function fetchInfo(url) {
    const res = await client.get(API, { params: { url } })
    const json = safeJson(res.data)

    if (!json || json.status !== true || !json.data) {
      throw new Error('Respuesta inválida de la API')
    }

    const outer = json.data
    const inner = outer.data || outer

    if (!inner || inner.success === false) {
      throw new Error(inner?.error || 'No se pudo obtener info del video')
    }

    return inner
  }

  // ============================
  //  GET /download/ytv
  // ============================
  app.get('/download/ytv', async (req, res) => {
    try {
      const { url, quality, format } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const started = Date.now()

      // 1. Obtener info
      const info = await fetchInfo(url)

      // 2. Filtrar solo videos
      const allFormats = Array.isArray(info.formats) ? info.formats : []
      const videos = allFormats.filter(f => f.kind === 'video')

      if (!videos.length) {
        return res.json({
          status: false,
          message: '❀ No se encontraron formatos de video'
        })
      }

      const available = [...new Set(videos.map(f => f.quality))]

      // 3. Resolver quality (OBLIGATORIO)
      const selected = String(quality || format || '').trim()

      if (!selected) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?quality= (obligatorio para video)',
          available_qualities: available,
          example: '/download/ytv?url=https://youtu.be/xxx&quality=720p'
        })
      }

      // Buscar el formato que coincida
      const fmt = videos.find(f =>
        String(f.quality).toLowerCase() === selected.toLowerCase()
      )

      if (!fmt) {
        return res.json({
          status: false,
          message: `❀ Calidad "${selected}" no disponible`,
          available_qualities: available
        })
      }

      // 4. Cache
      const cacheKey = `ytv::${url}::${fmt.quality}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      // 5. Extraer size
      const size = await extractSize(fmt)

      const data = {
        title: info.title || null,
        author: info.author || null,
        thumbnail: info.thumbnailUrl || null,
        duration: info.durationLabel || null,
        quality: fmt.quality,
        format: fmt.ext || 'mp4',
        label: fmt.label || null,
        download_url: fmt.downloadUrl,
        size: size.size,
        size_formatted: size.size_formatted,
        stats: info.stats || null,
        available_qualities: available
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