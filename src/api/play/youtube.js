/*
 * YouTube Play + Search
 * Route : GET /api/play/youtube
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

const axios = require('axios')
const crypto = require('crypto')

const BASE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8'
}

const axiosClient = axios.create({
  timeout: 15000,
  headers: BASE_HEADERS,
  maxRedirects: 5
})

function extractId(url) {
  const patterns = [
    /youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/
  ]
  return patterns.find(p => p.test(url))?.exec(url)?.[1] || null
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

// Convierte bytes a MB con 2 decimales
function toMB(bytes) {
  if (!bytes || isNaN(bytes)) return null
  return +(Number(bytes) / 1024 / 1024).toFixed(2)
}

// Formatea fecha a DD-MM-YYYY
function formatDate(input) {
  if (!input) return null

  // Si es ISO string
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}/.test(input)) {
    const d = new Date(input)
    if (!isNaN(d)) {
      const day = String(d.getDate()).padStart(2, '0')
      const month = String(d.getMonth() + 1).padStart(2, '0')
      const year = d.getFullYear()
      return `${day}-${month}-${year}`
    }
  }

  // Si es relative ("2 months ago") devolver como está
  return input
}

// Obtiene el tamaño de un archivo con HEAD
async function getFileSizeMB(url) {
  if (!url) return null
  try {
    const res = await axios.head(url, {
      timeout: 10000,
      maxRedirects: 5,
      headers: BASE_HEADERS,
      validateStatus: () => true
    })
    const len = res.headers?.['content-length']
    if (len) return toMB(len)
  } catch (_) {}
  return null
}

// ============================================================
//  Detalles completos del video (likes, comments, descripción, fecha)
// ============================================================
async function getVideoDetails(videoId) {
  const out = {
    likes: null,
    comments: null,
    description: null,
    date: null
  }

  try {
    const { data: html } = await axiosClient.get(
      `https://www.youtube.com/watch?v=${videoId}`,
      { headers: BASE_HEADERS }
    )

    // 1. Intentar con ytInitialData (likes, comments, description)
    const initialData = extractJson(html, 'ytInitialData')
    if (initialData) {
      try {
        // Buscar likes y comments en los botones de engagement
        const contents =
          initialData?.contents?.twoColumnWatchNextResults?.results?.results?.contents || []

        for (const c of contents) {
          const videoPrimary = c?.videoPrimaryInfoRenderer
          if (videoPrimary) {
            // Descripción completa
            const desc = safeText(videoPrimary?.attributedDescription) ||
                        safeText(videoPrimary?.description)
            if (desc) out.description = desc

            // Fecha (relative, ej "Nov 1, 2020" o "2 months ago")
            const dateText = safeText(videoPrimary?.dateText)
            if (dateText) out.date = dateText
          }

          const videoSecondary = c?.videoSecondaryInfoRenderer
          if (videoSecondary) {
            const desc = safeText(videoSecondary?.attributedDescription) ||
                        safeText(videoSecondary?.description)
            if (desc) out.description = desc
          }
        }

        // Buscar likes y comments en todos los botones de actions
        const actionsRegex = /"accessibilityText":"([^"]+)"/g
        let m
        while ((m = actionsRegex.exec(html)) !== null) {
          const txt = m[1]
          const likesMatch = txt.match(/like this video along with ([\d.,KMB]+)/i)
          if (likesMatch && !out.likes) out.likes = likesMatch[1]

          const commentsMatch = txt.match(/([\d.,KMB]+) comments?/i)
          if (commentsMatch && !out.comments) out.comments = commentsMatch[1]
        }
      } catch (_) {}
    }

    // 2. Intentar con ytInitialPlayerResponse (fecha exacta + descripción completa)
    const initialPlayer = extractJson(html, 'ytInitialPlayerResponse')
    if (initialPlayer) {
      const micro = initialPlayer?.microformat?.playerMicroformatRenderer
      if (micro) {
        if (micro.publishDate && !out.date) out.date = micro.publishDate
        if (micro.uploadDate && !out.date) out.date = micro.uploadDate
        const fullDesc = micro?.description?.simpleText ||
                         micro?.description?.runs?.map(r => r.text).join('')
        if (fullDesc) out.description = fullDesc
      }

      // Descripción completa desde videoDetails
      const vd = initialPlayer?.videoDetails
      if (vd?.shortDescription && !out.description) {
        out.description = vd.shortDescription
      }
    }

    // 3. Fallback con regex directo en HTML para likes
    if (!out.likes) {
      const likeMatch = html.match(/"likeCount":\s*"?([\d,]+)"?/) ||
                        html.match(/\["like this video along with ([\d.,KMB]+) other/i)
      if (likeMatch) out.likes = likeMatch[1]
    }

    // 4. Fallback para comments
    if (!out.comments) {
      const commentMatch = html.match(/"commentCount":\s*\{[^}]*"simpleText":\s*"([^"]+)"/) ||
                           html.match(/([\d.,KMB]+)\s+Comments/i)
      if (commentMatch) out.comments = commentMatch[1]
    }

    // 5. Fallback para fecha exacta
    if (!out.date) {
      const dateMatch = html.match(/"publishDate":\s*"([^"]+)"/) ||
                        html.match(/"uploadDate":\s*"([^"]+)"/) ||
                        html.match(/<meta itemprop="datePublished" content="([^"]+)"/)
      if (dateMatch) out.date = dateMatch[1]
    }

  } catch (_) {}

  return out
}

// ============================================================
//  Audio (savetube)
// ============================================================
async function getAudio(url) {
  const id = extractId(url)
  if (!id) throw new Error('No se pudo extraer el ID del video')

  const api = axios.create({
    headers: {
      'content-type': 'application/json',
      'origin': 'https://yt.savetube.me',
      'user-agent': 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
    }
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
    key: decrypted.key
  })

  let durationFormatted = null
  if (decrypted.duration) {
    const min = Math.floor(decrypted.duration / 60).toString().padStart(2, '0')
    const sec = (decrypted.duration % 60).toString().padStart(2, '0')
    durationFormatted = `${min}:${sec}`
  }

  return {
    duration: durationFormatted,
    audio: downloadUrl,
    title: decrypted.title || null,
    thumbnail: decrypted.thumbnail || null
  }
}

// ============================================================
//  Video (rapidapi)
// ============================================================
async function getVideo(url) {
  const id = extractId(url)
  if (!id) throw new Error('No se pudo extraer el ID del video')

  const { data } = await axios.get(
    `https://ytstream-download-youtube-videos.p.rapidapi.com/dl?id=${id}`,
    {
      headers: {
        'x-rapidapi-host': 'ytstream-download-youtube-videos.p.rapidapi.com',
        'x-rapidapi-key': '6fabfe3ba0msha10853256d5c5f9p1c1247jsnf1625ea46cb6'
      },
      timeout: 15000
    }
  )
  return data
}

// ============================================================
//  Búsqueda en YouTube
// ============================================================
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

  const description = safeText(video.detailedMetadataSnippets?.[0]?.snippetText) ||
                      safeText(video.descriptionSnippet) || null

  const date = safeText(video.publishedTimeText) || null
  const durationText = safeText(video.lengthText) || null

  return {
    videoId: video.videoId,
    title: safeText(video.title),
    channel: safeText(video.ownerText) || safeText(video.longBylineText),
    views: safeText(video.viewCountText) || safeText(video.shortViewCountText),
    thumbnail: video.thumbnail?.thumbnails?.at(-1)?.url || null,
    duration: durationText,
    description,
    date
  }
}

// ============================================================
//  Función principal
// ============================================================
async function ytplay(query, format = 'all') {
  const started = Date.now()
  const meta = await searchFirstVideo(query)
  const watchUrl = `https://www.youtube.com/watch?v=${meta.videoId}`

  let mp3 = null
  let mp4 = null
  let duration = meta.duration
  let thumbnail = meta.thumbnail

  // Obtener detalles completos (likes, comments, descripción, fecha) en paralelo
  const detailsPromise = getVideoDetails(meta.videoId)

  if (format === 'mp3' || format === 'all') {
    try {
      const audio = await getAudio(watchUrl)
      mp3 = audio.audio
      if (audio.duration) duration = audio.duration
      if (audio.thumbnail) thumbnail = audio.thumbnail
    } catch (_) {}
  }

  if (format === 'mp4' || format === 'all') {
    try {
      const video = await getVideo(watchUrl)
      mp4 = video?.link || video?.formats?.[0]?.url || null
    } catch (_) {}
  }

  const details = await detailsPromise

  // Calcular sizes en paralelo
  const [sizeMp3, sizeMp4] = await Promise.all([
    mp3 ? getFileSizeMB(mp3) : Promise.resolve(null),
    mp4 ? getFileSizeMB(mp4) : Promise.resolve(null)
  ])

  // Fecha formateada
  const rawDate = details.date || meta.date
  const formattedDate = formatDate(rawDate)

  return {
    title: meta.title,
    channel: meta.channel,
    views: meta.views,
    likes: details.likes || null,
    comments: details.comments || null,
    duration,
    description: details.description || meta.description,
    date: formattedDate,
    dateRaw: rawDate,
    thumbnail,
    url: watchUrl,
    download: {
      ...(format === 'mp3' || format === 'all' ? {
        mp3,
        mp3SizeMB: sizeMp3
      } : {}),
      ...(format === 'mp4' || format === 'all' ? {
        mp4,
        mp4SizeMB: sizeMp4
      } : {})
    },
    time_ms: Date.now() - started
  }
}

// ============================================================
//  Endpoint
// ============================================================
module.exports = function (app) {
  app.get('/api/play/youtube', async (req, res) => {
    try {
      const { q, format = 'all' } = req.query

      if (!q)
        return res.status(400).json({ status: false, message: 'Falta el parámetro ?q=' })

      if (!['mp3', 'mp4', 'all'].includes(format))
        return res.status(400).json({
          status: false,
          message: 'Format inválido. Usa: mp3, mp4 o all'
        })

      const data = await ytplay(q, format)

      return res.json({ status: true, data })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })
}