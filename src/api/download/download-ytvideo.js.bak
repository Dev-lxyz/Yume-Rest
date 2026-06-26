const axios = require('axios')
const cheerio = require('cheerio')

const HEADERS = {
  'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36',
  'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
  'accept-language': 'id,en;q=0.9',
  'sec-ch-ua': '"Not)A;Brand";v="8", "Chromium";v="138", "Google Chrome";v="138"',
  'sec-ch-ua-mobile': '?1',
  'sec-ch-ua-platform': '"Android"',
}

// ─── Helpers ─────────────────────────────────────────────────
function decodeCipher(cipherStr) {
  if (!cipherStr) return null
  const params = new URLSearchParams(cipherStr)
  const urlBase = params.get('url')
  const signature = params.get('s') || params.get('sig')
  const sp = params.get('sp') || 'sig'
  if (!urlBase) return null
  return signature ? `${urlBase}&${sp}=${signature}` : urlBase
}

function extractJson(html, varName) {
  const patterns = [
    new RegExp(`${varName}\\s*=\\s*({.*?});`, 's'),
    new RegExp(`${varName}\\s*=\\s*({.*?})[\\s<]`, 's'),
    new RegExp(`window\\[['"]${varName}['"]\\]\\s*=\\s*({.*?});`, 's'),
    new RegExp(`window\\[['"]${varName}['"]\\]\\s*=\\s*({.*?})[\\s<]`, 's'),
  ]

  for (const regex of patterns) {
    const match = html.match(regex)
    if (!match) continue
    try { return JSON.parse(match[1].trim()) } catch {}
    try { return JSON.parse(match[1].trim().replace(/;$/, '')) } catch {}
  }
  return null
}

function parseMedias(streamingData = {}) {
  const all = [...(streamingData.formats || []), ...(streamingData.adaptiveFormats || [])]

  return all.map(fmt => {
    const rawUrl = fmt.url || decodeCipher(fmt.signatureCipher || fmt.cipher || '')
    const mimeType = fmt.mimeType || ''
    const isAudio = mimeType.includes('audio')

    let ext = 'unknown'
    if (mimeType.includes('video/mp4') || mimeType.includes('audio/mp4')) ext = 'mp4'
    else if (mimeType.includes('webm')) ext = 'webm'
    else if (mimeType.includes('3gp')) ext = '3gp'

    return {
      itag: fmt.itag,
      type: isAudio ? 'audio' : 'video',
      ext,
      mimeType,
      quality: fmt.qualityLabel || fmt.audioQuality || fmt.quality || null,
      width: fmt.width || null,
      height: fmt.height || null,
      fps: fmt.fps || null,
      bitrate: fmt.bitrate || null,
      fileSize: fmt.contentLength ? parseInt(fmt.contentLength) : null,
      durationMs: fmt.approxDurationMs ? parseInt(fmt.approxDurationMs) : null,
      url: rawUrl,
      hasCipher: !!(fmt.signatureCipher || fmt.cipher),
    }
  })
}

function extractId(input) {
  if (!input) return null
  // Ya es un ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input
  // URL larga
  try {
    const u = new URL(input)
    if (u.searchParams.get('v')) return u.searchParams.get('v')
    // youtu.be/ID
    const parts = u.pathname.split('/').filter(Boolean)
    return parts[0] || null
  } catch {
    return null
  }
}

// ─── Core ─────────────────────────────────────────────────────
async function getYoutubeInfo(videoId) {
  const url = `https://m.youtube.com/watch?v=${videoId}`

  const { data: html } = await axios.get(url, {
    headers: HEADERS,
    timeout: 20000,
  })

  if (html.includes('Our systems have detected unusual traffic'))
    throw new Error('YouTube bloqueó la request — intenta con otra IP o más tarde')

  const player = extractJson(html, 'ytInitialPlayerResponse')
  if (!player) throw new Error('No se pudo extraer ytInitialPlayerResponse')

  // OG tags con cheerio
  const $ = cheerio.load(html)
  const og = {}
  $('meta').each((_, el) => {
    const key = $(el).attr('property') || $(el).attr('name')
    if (key && (key.startsWith('og:') || key.startsWith('twitter:'))) {
      og[key] = $(el).attr('content')
    }
  })

  const details = player.videoDetails || {}
  const micro = player.microformat?.playerMicroformatRenderer || {}
  const medias = parseMedias(player.streamingData)

  return {
    videoId: details.videoId || videoId,
    title: details.title || og['og:title'] || null,
    author: {
      name: details.author || null,
      channelId: details.channelId || null,
      url: details.channelId ? `https://www.youtube.com/channel/${details.channelId}` : null,
    },
    description: details.shortDescription || micro.description?.simpleText || og['og:description'] || null,
    viewCount: parseInt(details.viewCount || '0'),
    durationSeconds: parseInt(details.lengthSeconds || '0'),
    publishDate: micro.publishDate || null,
    uploadDate: micro.uploadDate || null,
    category: micro.category || null,
    isLive: details.isLiveContent || false,
    thumbnails: details.thumbnail?.thumbnails || [],
    tags: details.keywords || [],
    og,
    totalMedias: medias.length,
    medias,
  }
}

// ─── Endpoints ────────────────────────────────────────────────
module.exports = function (app) {

  // 📖 INFO + MEDIAS
  // GET /yt/info2?url=https://youtu.be/xxx
  // GET /yt/info2?url=dQw4w9WgXcQ
  app.get('/download/ytvideo', async (req, res) => {
    try {
      const { url } = req.query
      if (!url)
        return res.status(400).json({
          status: false,
          message: 'Falta ?url= (ID o URL de YouTube)',
        })

      const id = extractId(url)
      if (!id)
        return res.status(400).json({
          status: false,
          message: 'URL o ID de YouTube inválido',
        })

      const result = await getYoutubeInfo(id)

      return res.json({ status: true, ...result })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // 🎬 SOLO VIDEO FORMATS
  // GET /yt/formats?url=xxx&type=video
  app.get('/download/ytvideo/formats', async (req, res) => {
    try {
      const { url, type = 'all' } = req.query
      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const id = extractId(url)
      if (!id)
        return res.status(400).json({ status: false, message: 'URL o ID inválido' })

      const result = await getYoutubeInfo(id)

      let medias = result.medias
      if (type === 'video') medias = medias.filter(m => m.type === 'video')
      else if (type === 'audio') medias = medias.filter(m => m.type === 'audio')

      return res.json({
        status: true,
        videoId: result.videoId,
        title: result.title,
        total: medias.length,
        medias,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}