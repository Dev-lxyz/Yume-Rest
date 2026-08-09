const { execFileSync } = require('child_process')
const path = require('path')

// Ruta al binario yt-dlp (ajusta si está en otro lado, ej: '/usr/local/bin/yt-dlp')
const YTDLP_PATH = path.join(process.cwd(), 'yt-dlp')

const YT_REGEX = /(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/

function isValidYoutubeUrl(url) {
  return YT_REGEX.test(String(url || ''))
}

function getInfo(url) {
  // execFileSync (no shell) evita inyección de comandos, a diferencia de execSync con template string
  const raw = execFileSync(YTDLP_PATH, ['-j', '-f', 'best[ext=mp4]', url], {
    encoding: 'utf-8',
    maxBuffer: 1024 * 1024 * 20,
    timeout: 60000
  })
  return JSON.parse(raw)
}

function getDirectLink(url) {
  return execFileSync(YTDLP_PATH, ['-g', '-f', 'best[ext=mp4]', url], {
    encoding: 'utf-8',
    timeout: 60000
  }).trim()
}

function formatDuration(seconds) {
  if (!seconds) return 'N/A'
  return new Date(seconds * 1000).toISOString().substr(11, 8).replace(/^00:/, '')
}

function formatDate(dateStr) {
  if (!dateStr) return 'N/A'
  return dateStr.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')
}

module.exports = function (app) {

  // ─── Cache 5 minutos ───
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  // GET /download/ytdlp-local?url=...
  app.get('/download/ytdlp-local', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })
      if (!isValidYoutubeUrl(url)) return res.json({ status: false, message: '🍡 URL de YouTube inválida' })

      const cached = getCache(url)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const info = getInfo(url)
      const link = getDirectLink(url)

      const data = {
        title: info.title,
        author: info.uploader,
        channelId: info.uploader_id,
        duration: formatDuration(info.duration),
        quality: '360p',
        views: info.view_count || null,
        likes: info.like_count || null,
        comments: info.comment_count || null,
        uploadDate: formatDate(info.upload_date),
        category: info.categories?.[0] || 'N/A',
        language: info.language || 'N/A',
        thumbnail: info.thumbnail,
        description: info.description
          ? info.description.slice(0, 400) + (info.description.length > 400 ? '...' : '')
          : '',
        directLink: link
      }

      setCache(url, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
