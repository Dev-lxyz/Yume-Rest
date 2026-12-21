
import axios from 'axios'

const BASE_URL = 'https://www.instagram.com/'

const DEFAULT_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9,id;q=0.8',
  'X-IG-App-ID': '936619743392459',
  'X-IG-D': 'www',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Dest': 'document'
}

function extractShortcode(url) {
  try {
    const parsed = new URL(url)
    return parsed.pathname.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/)?.[1] || null
  } catch {
    return String(url || '').match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/)?.[1] || null
  }
}

function unescapeIgString(str) {
  if (typeof str !== 'string') return ''

  return str
    .replace(/\\u0026/g, '&')
    .replace(/\\\//g, '/')
    .replace(/\\n/g, '\n')
    .replace(/\\"/g, '"')
    .replace(/\\u([\dA-Fa-f]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
}

function collectJsonObjects(root, maxNodes = 4000) {
  const results = []
  const queue = [root]
  const seen = new Set()
  let count = 0

  while (queue.length && count < maxNodes) {
    const curr = queue.shift()
    count++

    if (!curr || typeof curr !== 'object' || seen.has(curr)) continue

    seen.add(curr)
    results.push(curr)

    if (Array.isArray(curr)) {
      for (const item of curr) {
        if (item && typeof item === 'object') queue.push(item)
      }
    } else {
      for (const value of Object.values(curr)) {
        if (value && typeof value === 'object') queue.push(value)
      }
    }
  }

  return results
}

function findBestMediaNode(html) {
  const regex = /<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi
  const candidates = []
  let match

  while ((match = regex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1])

      for (const obj of collectJsonObjects(parsed)) {
        if (
          obj.edge_sidecar_to_children ||
          obj.carousel_media ||
          obj.display_url ||
          obj.video_url ||
          Array.isArray(obj.video_versions) ||
          Array.isArray(obj.image_versions2?.candidates)
        ) {
          candidates.push(obj)
        }
      }
    } catch {}
  }

  candidates.sort((a, b) => {
    const score = obj =>
      (obj.edge_sidecar_to_children?.edges?.length || obj.carousel_media?.length || 0) * 10 +
      (obj.video_url || obj.video_versions ? 5 : 0) +
      (obj.display_url || obj.image_versions2 ? 2 : 0)

    return score(b) - score(a)
  })

  return candidates[0] || null
}

function getBestImageUrl(node) {
  if (!node || typeof node !== 'object') return null

  const candidates = node.image_versions2?.candidates

  if (Array.isArray(candidates) && candidates.length) {
    const sorted = [...candidates].sort((a, b) => (b.width || 0) - (a.width || 0))
    if (sorted[0]?.url) return unescapeIgString(sorted[0].url)
  }

  if (node.display_url) return unescapeIgString(node.display_url)

  return null
}

function getBestVideoUrl(node) {
  if (!node || typeof node !== 'object') return null

  if (node.video_url) return unescapeIgString(node.video_url)

  const versions = node.video_versions

  if (Array.isArray(versions) && versions.length) {
    const sorted = [...versions].sort((a, b) => (b.width || 0) - (a.width || 0))
    if (sorted[0]?.url) return unescapeIgString(sorted[0].url)
  }

  return null
}

function getDuration(node) {
  if (!node || typeof node !== 'object') return 0
  return node.video_duration || node.duration || 0
}

function extractCaption(node, html) {
  const caption =
    node?.edge_media_to_caption?.edges?.[0]?.node?.text ||
    node?.caption?.text ||
    node?.caption

  if (typeof caption === 'string' && caption.trim()) return caption.trim()

  const description = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([\s\S]*?)["']/i)

  if (description?.[1]) {
    const decoded = unescapeIgString(description[1]).trim()
    const quoted = decoded.match(/:\s*["“]([\s\S]*?)["”]\s*$/)
    return quoted ? quoted[1].trim() : decoded
  }

  return ''
}

function extractAuthor(node, html) {
  const owner = node?.owner || node?.user || node?.caption?.user || {}

  let username = owner.username || ''

  if (!username) {
    const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([\s\S]*?)["']/i)

    if (ogTitle?.[1]) {
      const decoded = unescapeIgString(ogTitle[1])
      username = decoded.match(/^([^\s(]+)\s+on Instagram/i)?.[1] ||
        decoded.match(/\(@([^)]+)\)/)?.[1] || ''
    }
  }

  return {
    id: owner.id || owner.pk || null,
    username,
    full_name: owner.full_name || '',
    profile_picture: owner.profile_pic_url || owner.profile_pic_url_hd || '',
    verified: Boolean(owner.is_verified),
    private: Boolean(owner.is_private)
  }
}

function extractStats(node) {
  const likes =
    node?.edge_media_preview_like?.count ??
    node?.edge_liked_by?.count ??
    node?.like_count ??
    node?.likes ??
    0

  const comments =
    node?.edge_media_to_comment?.count ??
    node?.comment_count ??
    node?.comments ??
    0

  const views =
    node?.video_view_count ??
    node?.view_count ??
    0

  const plays =
    node?.play_count ??
    node?.video_play_count ??
    0

  return {
    likes: Number(likes) || 0,
    comments: Number(comments) || 0,
    views: Number(views) || 0,
    plays: Number(plays) || 0
  }
}

function extractDate(node) {
  const timestamp =
    node?.taken_at_timestamp ||
    node?.taken_at ||
    node?.created_at ||
    null

  if (!timestamp) return null

  const date = new Date(Number(timestamp) * 1000)

  return isNaN(date.getTime()) ? null : date.toISOString()
}

function buildMediaList(node, html) {
  const media = []

  const addMedia = item => {
    if (!item) return

    const videoUrl = getBestVideoUrl(item)
    const imageUrl = getBestImageUrl(item)
    const isVideo = Boolean(item.is_video || item.media_type === 2 || videoUrl)

    if (isVideo && videoUrl) {
      media.push({
        type: 'video',
        url: videoUrl,
        thumbnail: imageUrl || '',
        duration: getDuration(item)
      })
    } else if (imageUrl) {
      media.push({
        type: 'image',
        url: imageUrl,
        thumbnail: imageUrl,
        duration: 0
      })
    }
  }

  const edges = node?.edge_sidecar_to_children?.edges

  if (Array.isArray(edges) && edges.length) {
    for (const edge of edges) addMedia(edge?.node)
  } else if (Array.isArray(node?.carousel_media) && node.carousel_media.length) {
    for (const item of node.carousel_media) addMedia(item)
  } else {
    addMedia(node)
  }

  if (!media.length && typeof html === 'string') {
    const video = html.match(/<meta[^>]+property=["']og:video(?::secure_url)?["'][^>]+content=["']([\s\S]*?)["']/i)
    const image = html.match(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([\s\S]*?)["']/i)

    if (video?.[1]) {
      media.push({
        type: 'video',
        url: unescapeIgString(video[1]),
        thumbnail: image?.[1] ? unescapeIgString(image[1]) : '',
        duration: 0
      })
    } else if (image?.[1]) {
      media.push({
        type: 'image',
        url: unescapeIgString(image[1]),
        thumbnail: unescapeIgString(image[1]),
        duration: 0
      })
    }
  }

  return media
}

function getPostType(node, media) {
  if (node?.edge_sidecar_to_children || node?.carousel_media?.length > 1) {
    return 'carousel'
  }

  if (media.some(item => item.type === 'video')) {
    return 'video'
  }

  return 'image'
}

async function scrapeInstagram(url) {
  if (!url || typeof url !== 'string') {
    throw new Error('El parámetro url es obligatorio.')
  }

  const shortcode = extractShortcode(url.trim())

  if (!shortcode) {
    throw new Error('URL de Instagram inválida. No se encontró el shortcode.')
  }

  const canonicalUrl = `${BASE_URL}p/${shortcode}/`

  const response = await axios.get(url.trim(), {
    headers: {
      ...DEFAULT_HEADERS,
      Referer: canonicalUrl
    },
    timeout: 20000,
    maxRedirects: 5,
    responseType: 'text',
    validateStatus: () => true
  })

  const html = typeof response.data === 'string'
    ? response.data
    : JSON.stringify(response.data || '')

  if (response.status >= 400 || !html) {
    throw new Error(`Instagram respondió con HTTP ${response.status}`)
  }

  const node = findBestMediaNode(html)

  if (!node) {
    throw new Error('No se pudo encontrar información del post. Puede ser privado o requerir autenticación.')
  }

  const media = buildMediaList(node, html)
  const title = extractCaption(node, html)
  const author = extractAuthor(node, html)
  const stats = extractStats(node)

  const thumbnail =
    getBestImageUrl(node) ||
    media.find(item => item.thumbnail)?.thumbnail ||
    ''

  const date = extractDate(node)
  const type = getPostType(node, media)

  if (!media.length && !title && !author.username) {
    throw new Error('No se encontraron datos del contenido.')
  }

  return {
    shortcode,
    title,
    author,
    stats,
    date,
    link: canonicalUrl,
    type,
    thumbnail,
    total_media: media.length,
    media
  }
}

export default function (app) {
  app.get('/dl/instagram/v3', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'El parámetro url es obligatorio.'
        })
      }

      const data = await scrapeInstagram(url)

      return res.json({
        status: true,
        data
      })

    } catch (err) {
      return res.status(err.response?.status || 500).json({
        status: false,
        error: {
          message: err.message || 'Error al obtener información de Instagram.',
          code: err.code || null,
          httpStatus: err.response?.status || null,
          response: err.response?.data || null
        }
      })
    }
  })
}
