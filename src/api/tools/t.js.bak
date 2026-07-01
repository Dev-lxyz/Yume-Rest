const axios = require('axios')
const cheerio = require('cheerio')

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
  'Accept-Encoding': 'gzip, deflate, br',
  'Connection': 'keep-alive',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'none',
  'Sec-Fetch-User': '?1',
  'Cache-Control': 'max-age=0',
  'DNT': '1',
}

// ─── Parsear datos desde og:title ─────────────────────────────
// Formato: "FullName on Instagram: "caption""
function parseOgTitle(title) {
  if (!title) return { fullName: null, username: null, caption: null }
  const match = title.match(/^(.+?) on Instagram:\s*["""'](.+?)["""']?$/)
  return {
    fullName: match?.[1]?.trim() || null,
    caption: match?.[2]?.trim() || null,
  }
}

// ─── Parsear datos desde og:description ───────────────────────
// Formato: "123 likes, 10 comments - username on May 4, 2026: "caption""
function parseOgDescription(desc) {
  if (!desc) return { likes: null, comments: null, username: null, date: null, caption: null }

  const likesMatch    = desc.match(/(\d[\d,]*)\s+likes?/i)
  const commentsMatch = desc.match(/(\d[\d,]*)\s+comments?/i)
  const userMatch     = desc.match(/- ([a-zA-Z0-9._]+) on /)
  const dateMatch     = desc.match(/on ([A-Za-z]+ \d+, \d{4})/)
  const captionMatch  = desc.match(/:\s*["""'](.+?)["""']?\s*$/)

  return {
    likes:    likesMatch    ? parseInt(likesMatch[1].replace(/,/g, ''))    : null,
    comments: commentsMatch ? parseInt(commentsMatch[1].replace(/,/g, '')) : null,
    username: userMatch?.[1] || null,
    date:     dateMatch?.[1] || null,
    caption:  captionMatch?.[1]?.trim() || null,
  }
}

async function igInfo(url) {
  const cleanUrl = url.split('?')[0].replace(/\/$/, '') + '/'

  const { data: html } = await axios.get(cleanUrl, {
    headers: HEADERS,
    timeout: 15000,
    maxRedirects: 5,
    validateStatus: (s) => s < 400,
  })

  const $ = cheerio.load(html)

  // ─── OG tags ──────────────────────────────────────────────
  const ogTitle    = $('meta[property="og:title"]').attr('content') || null
  const ogDesc     = $('meta[property="og:description"]').attr('content') || null
  const image      = $('meta[property="og:image"]').attr('content') || null
  const video      = $('meta[property="og:video:secure_url"]').attr('content')
                  || $('meta[property="og:video"]').attr('content') || null
  const siteName   = $('meta[property="og:site_name"]').attr('content') || null
  const twitterImg = $('meta[name="twitter:image"]').attr('content') || null

  // ─── Shortcode ────────────────────────────────────────────
  const shortcode = url.match(/\/(p|reel|tv)\/([A-Za-z0-9_-]+)/)?.[2] || null

  // ─── Parsear og:title y og:description ───────────────────
  const fromTitle = parseOgTitle(ogTitle)
  const fromDesc  = parseOgDescription(ogDesc)

  // ─── Regex fallback en el HTML crudo ─────────────────────
  const takenMatch   = html.match(/"taken_at"\s*:\s*(\d+)/)
  const viewMatch    = html.match(/"video_view_count"\s*:\s*(\d+)/)
  const playMatch    = html.match(/"play_count"\s*:\s*(\d+)/)
  const followMatch  = html.match(/"edge_followed_by"\s*:\s*\{"count"\s*:\s*(\d+)/)
  const fullNameMatch = html.match(/"full_name"\s*:\s*"([^"]+)"/)

  const takenAt  = takenMatch ? new Date(parseInt(takenMatch[1]) * 1000).toISOString() : null
  const views    = viewMatch  ? parseInt(viewMatch[1]) : (playMatch ? parseInt(playMatch[1]) : null)
  const followers = followMatch ? parseInt(followMatch[1]) : null

  // ─── Detectar tipo ────────────────────────────────────────
  const isVideo = !!video || ogTitle?.toLowerCase().includes('reel') || url.includes('/reel/')
  const type    = isVideo ? 'video' : 'image'

  // ─── Formatear fecha legible ──────────────────────────────
  let dateFormatted = null
  if (takenAt) {
    dateFormatted = new Date(takenAt).toLocaleString('es-ES', {
      day: '2-digit', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    })
  } else if (fromDesc.date) {
    dateFormatted = fromDesc.date
  }

  const hasData = !!(ogTitle || fromDesc.username || image)

  return {
    shortcode,
    hasData,
    type,
    siteName,
    title: ogTitle || null,
    caption: fromTitle.caption || fromDesc.caption || null,
    author: {
      fullName: fromTitle.fullName || fullNameMatch?.[1] || null,
      username: fromDesc.username || null,
      followers: followers || null,
    },
    stats: {
      likes:    fromDesc.likes    || null,
      comments: fromDesc.comments || null,
      views:    views             || null,
    },
    media: {
      image: image || twitterImg || null,
      video: video || null,
    },
    date: {
      raw:       takenAt,
      formatted: dateFormatted,
    },
  }
}

module.exports = function (app) {

  app.get('/tools/iginfo', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      if (!url.includes('instagram.com'))
        return res.status(400).json({ status: false, message: 'URL debe ser de Instagram' })

      const result = await igInfo(url)

      if (!result.hasData) {
        return res.json({
          status: false,
          message: 'Instagram bloqueó la solicitud o el contenido es privado.',
          shortcode: result.shortcode,
          url
        })
      }

      return res.json({ status: true, url, ...result })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}