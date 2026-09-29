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

function formatNumber(num) {
  if (num === null || num === undefined) return null
  const clean = String(num).replace(/[^\d]/g, '')
  if (!clean) return null
  return Number(clean).toLocaleString('en-US')
}

function parseViews(str) {
  if (!str) return null
  const match = str.match(/[\d.,]+/)
  return match ? match[0] : null
}

async function getContentLengthMB(url) {
  if (!url) return null
  try {
    const res = await axios.head(url, {
      maxRedirects: 5,
      timeout: 10000,
      headers: BASE_HEADERS,
      validateStatus: () => true,
    })
    const len = parseInt(res.headers['content-length'] || '0', 10)
    return len > 0 ? +(len / (1024 * 1024)).toFixed(2) : null
  } catch {
    return null
  }
}

async function getAudio(url) {
  const id = extractId(url)
  if (!id) throw new Error('No se pudo extraer el ID del video')

  const api = axios.create({
    headers: {
      'content-type': 'application/json',
      'origin': 'https://yt.savetube.me',
      'user-agent': 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36',
    },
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
    downloadType: 'audio',
    quality: '128',
    key: decrypted.key,
  })

  let durationFormatted = null
  if (decrypted.duration) {
    const min = Math.floor(decrypted.duration / 60).toString().padStart(2, '0')
    const sec = (decrypted.duration % 60).toString().padStart(2, '0')
    durationFormatted = `${min}:${sec}`
  }

  const sizeMB = await getContentLengthMB(downloadUrl)

  return {
    duration: durationFormatted,
    audio: downloadUrl,
    sizeMB,
    title: decrypted.title || null,
    thumbnail: decrypted.thumbnail || null,
  }
}

// ─── Video (rapidapi) ─────────────────────────────────────────
async function getVideo(url) {
  const id = extractId(url)
  if (!id) throw new Error('No se pudo extraer el ID del video')

  const { data } = await axios.get(
    `https://ytstream-download-youtube-videos.p.rapidapi.com/dl?id=${id}`,
    {
      headers: {
        'x-rapidapi-host': 'ytstream-download-youtube-videos.p.rapidapi.com',
        'x-rapidapi-key': '6fabfe3ba0msha10853256d5c5f9p1c1247jsnf1625ea46cb6',
      },
      timeout: 15000,
    }
  )
  return data
}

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

  const watchUrl = `https://www.youtube.com/watch?v=${video.videoId}`

  let likes = null
  let description = null
  try {
    const { data: watchHtml } = await axiosClient.get(watchUrl)

    // ── Likes ────────────────────────────────────────────────
    if (!likes) {
      const likeMatch = watchHtml.match(/"likeCount":\s*"?([\d,]+)"?/) ||
                        watchHtml.match(/\["like this video along with ([\d.,KMB]+) other/i)
      if (likeMatch) likes = likeMatch[1]
    }

    // ── Description ─────────────────────────────────────────
    const descMatch =
      watchHtml.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/) ||
      watchHtml.match(/"attributedDescription":\{"content":"((?:[^"\\]|\\.)*)"/)
    if (descMatch) {
      description = descMatch[1]
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\r')
        .replace(/\\"/g, '"')
        .replace(/\\\//g, '/')
        .replace(/\\\\/g, '\\')
    }
  } catch {}

  const date = safeText(video.publishedTimeText) || null
  const durationText = safeText(video.lengthText) || null

  return {
    videoId: video.videoId,
    title: safeText(video.title),
    channel: safeText(video.ownerText) || safeText(video.longBylineText),
    views: parseViews(safeText(video.viewCountText) || safeText(video.shortViewCountText)),
    likes: formatNumber(likes),
    thumbnail: video.thumbnail?.thumbnails?.at(-1)?.url || null,
    duration: durationText,
    description,
    date,
  }
}

async function ytplay(query, format = 'all') {
  const meta = await searchFirstVideo(query)
  const watchUrl = `https://www.youtube.com/watch?v=${meta.videoId}`

  let mp3 = null
  let mp4 = null
  let sizeMB = null
  let duration = meta.duration
  let thumbnail = meta.thumbnail

  if (format === 'mp3' || format === 'all') {
    try {
      const audio = await getAudio(watchUrl)
      mp3 = audio.audio
      if (audio.sizeMB) sizeMB = audio.sizeMB
      if (audio.duration) duration = audio.duration
      if (audio.thumbnail) thumbnail = audio.thumbnail
    } catch {}
  }

  if (format === 'mp4' || format === 'all') {
    try {
      const video = await getVideo(watchUrl)
      mp4 = video?.link || video?.formats?.[0]?.url || null
      if (!sizeMB && mp4) sizeMB = await getContentLengthMB(mp4)
    } catch {}
  }

  return {
    title: meta.title,
    channel: meta.channel,
    views: meta.views,
    likes: meta.likes,
    duration,
    description: meta.description,
    date: meta.date,
    thumbnail,
    url: watchUrl,
    sizeMB,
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

      const data = await ytplay(q, format)

      return res.json({ status: true, data })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })
}