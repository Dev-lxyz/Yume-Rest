const axios = require('axios')
const crypto = require('crypto')

const BASE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
}

const axiosClient = axios.create({
  timeout: 15000,
  headers: BASE_HEADERS,
  maxRedirects: 5,
})

// ─── Extract video ID ─────────────────────────────────────────
function extractId(url) {
  const patterns = [
    /youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
  ]
  return patterns.find(p => p.test(url))?.exec(url)?.[1] || null
}

// ─── Formatear duración ───────────────────────────────────────
function formatDuration(seconds) {
  if (!seconds) return null
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60

  const parts = []
  if (h > 0) parts.push(`${h} ${h === 1 ? 'hora' : 'horas'}`)
  if (m > 0) parts.push(`${m} ${m === 1 ? 'minuto' : 'minutos'}`)
  if (s > 0 || parts.length === 0) parts.push(`${s} ${s === 1 ? 'segundo' : 'segundos'}`)

  return parts.join(', ')
}

// ─── Formatear fecha ──────────────────────────────────────────
function formatDate(raw) {
  if (!raw) return null
  try {
    return new Date(raw).toLocaleDateString('es-ES', {
      year: 'numeric', month: 'long', day: 'numeric',
    })
  } catch { return raw }
}

// ─── Audio + Video (savetube) ─────────────────────────────────
async function getSavetube(url, type = 'audio') {
  const id = extractId(url)
  if (!id) throw new Error('No se pudo extraer el ID del video')

  const api = axios.create({
    headers: {
      'content-type': 'application/json',
      'origin': 'https://yt.savetube.me',
      'user-agent': 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36',
    },
    timeout: 20000,
  })

  const { data: { cdn } } = await api.get('https://media.savetube.vip/api/random-cdn')
  const { data: { data: encryptedData } } = await api.post(`https://${cdn}/v2/info`, { url })

  const encrypted = Buffer.from(encryptedData, 'base64')
  const decipher = crypto.createDecipheriv(
    'aes-128-cbc',
    Buffer.from('C5D58EF67A7584E4A29F6C35BBC4EB12', 'hex'),
    encrypted.slice(0, 16)
  )

  const decrypted = JSON.parse(
    Buffer.concat([decipher.update(encrypted.slice(16)), decipher.final()]).toString()
  )

  const { data: { data: { downloadUrl } } } = await api.post(`https://${cdn}/download`, {
    id,
    downloadType: type,
    quality: type === 'video' ? '720' : '128',
    key: decrypted.key,
  })

  return {
    downloadUrl,
    duration: decrypted.duration || null,
    title: decrypted.title || null,
    thumbnail: decrypted.thumbnail || null,
    uploadDate: decrypted.uploadDate || decrypted.publish_date || null,
    channel: decrypted.channel || decrypted.author || null,
    views: decrypted.viewCount || decrypted.views || null,
  }
}

// ─── Search ───────────────────────────────────────────────────
function safeText(obj) {
  if (!obj) return ''
  if (typeof obj === 'string') return obj
  if (obj.simpleText) return obj.simpleText
  if (obj.runs) return obj.runs.map(v => v.text).join('')
  return ''
}

function extractJson(html, varName) {
  const match = html.match(new RegExp(`var ${varName}\\s*=\\s*(\\{[\\s\\S]*?\\});`, 's'))
  if (!match?.[1]) return null
  try { return JSON.parse(match[1]) } catch { return null }
}

async function searchFirstVideo(query) {
  const { data: html } = await axiosClient.get(
    `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
  )

  const data = extractJson(html, 'ytInitialData')
  if (!data) throw new Error('ytInitialData no encontrado')

  const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents
    ?.sectionListRenderer?.contents || []

  let video = null
  for (const section of sections) {
    const items = section?.itemSectionRenderer?.contents || []
    video = items.find(x => x.videoRenderer)?.videoRenderer
    if (video) break
  }

  if (!video) throw new Error('No se encontró ningún video')

  return {
    videoId: video.videoId,
    title: safeText(video.title),
    channel: safeText(video.ownerText) || safeText(video.longBylineText),
    views: safeText(video.viewCountText) || safeText(video.shortViewCountText),
    thumbnail: video.thumbnail?.thumbnails?.at(-1)?.url || null,
    publishedTime: safeText(video.publishedTimeText) || null,
    duration: safeText(video.lengthText) || null,
  }
}

// ─── Core ─────────────────────────────────────────────────────
async function ytplay(query, format = 'all') {
  const meta = await searchFirstVideo(query)
  const watchUrl = `https://www.youtube.com/watch?v=${meta.videoId}`

  let mp3 = null
  let mp4 = null
  let durationSecs = null
  let durationText = null
  let thumbnail = meta.thumbnail
  let uploadDate = null
  let channel = meta.channel

  if (format === 'mp3' || format === 'all') {
    try {
      const audio = await getSavetube(watchUrl, 'audio')
      mp3 = audio.downloadUrl
      durationSecs = audio.duration
      durationText = formatDuration(audio.duration)
      uploadDate = formatDate(audio.uploadDate)
      if (audio.thumbnail) thumbnail = audio.thumbnail
      if (audio.channel) channel = audio.channel
    } catch {}
  }

  if (format === 'mp4' || format === 'all') {
    try {
      const video = await getSavetube(watchUrl, 'video')
      mp4 = video.downloadUrl
      if (!durationSecs && video.duration) {
        durationSecs = video.duration
        durationText = formatDuration(video.duration)
      }
      if (!uploadDate && video.uploadDate) uploadDate = formatDate(video.uploadDate)
      if (video.thumbnail) thumbnail = video.thumbnail
    } catch {}
  }

  // Parsear duración del meta de búsqueda como fallback
  if (!durationText && meta.duration) {
    durationText = meta.duration
  }

  return {
    title: meta.title,
    channel,
    views: meta.views,
    thumbnail,
    url: watchUrl,
    duration: durationText,
    date: uploadDate || meta.publishedTime || null,
    download: {
      ...(format === 'mp3' || format === 'all' ? { mp3 } : {}),
      ...(format === 'mp4' || format === 'all' ? { mp4 } : {}),
    },
  }
}

module.exports = function (app) {
  app.get('/api/play/youtube', async (req, res) => {
    try {
      const { q, format = 'all' } = req.query

      if (!q)
        return res.status(400).json({ status: false, message: 'Falta el parámetro ?q=' })

      if (!['mp3', 'mp4', 'all'].includes(format))
        return res.status(400).json({
          status: false,
          message: 'Format inválido. Usa: mp3, mp4 o all',
        })

      const result = await ytplay(q, format)

      return res.json({ status: true, data: { result } })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })
}