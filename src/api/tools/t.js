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

async function igInfo(url) {
  // Limpiar URL de parámetros extra
  const cleanUrl = url.split('?')[0].replace(/\/$/, '') + '/'

  const { data: html } = await axios.get(cleanUrl, {
    headers: HEADERS,
    timeout: 15000,
    maxRedirects: 5,
    validateStatus: (s) => s < 400,
  })

  const $ = cheerio.load(html)

  // ─── OG tags ───────────────────────────────────────────────
  const title       = $('meta[property="og:title"]').attr('content') || null
  const description = $('meta[property="og:description"]').attr('content') || null
  const image       = $('meta[property="og:image"]').attr('content') || null
  const video       = $('meta[property="og:video:secure_url"]').attr('content')
                   || $('meta[property="og:video"]').attr('content') || null
  const type        = $('meta[property="og:type"]').attr('content') || null
  const siteName    = $('meta[property="og:site_name"]').attr('content') || null

  // ─── Twitter tags (fallback) ───────────────────────────────
  const twitterTitle = $('meta[name="twitter:title"]').attr('content') || null
  const twitterDesc  = $('meta[name="twitter:description"]').attr('content') || null
  const twitterImage = $('meta[name="twitter:image"]').attr('content') || null

  // ─── Extraer shortcode ────────────────────────────────────
  const shortcode = url.match(/\/(p|reel|tv)\/([A-Za-z0-9_-]+)/)?.[2] || null

  // ─── Buscar __additionalData o window.__initialData ──────
  let sharedData = null

  // Método 1: window._sharedData
  const sharedMatch = html.match(/window\._sharedData\s*=\s*(\{.+?\});<\/script>/s)
  if (sharedMatch) {
    try { sharedData = JSON.parse(sharedMatch[1]) } catch {}
  }

  // Método 2: __additionalDataLoaded
  const addMatch = html.match(/__additionalDataLoaded\s*\(\s*['"][^'"]+['"]\s*,\s*(\{.+?\})\s*\)\s*;/s)
  if (!sharedData && addMatch) {
    try { sharedData = JSON.parse(addMatch[1]) } catch {}
  }

  // Método 3: script type application/json
  let postData = null
  $('script[type="application/json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).html())
      const str = JSON.stringify(parsed)
      if (str.includes('like_count') || str.includes('video_view_count')) {
        postData = parsed
      }
    } catch {}
  })

  // ─── Regex como último fallback ───────────────────────────
  const likeMatch    = html.match(/"like_count"\s*:\s*(\d+)/)
  const viewMatch    = html.match(/"video_view_count"\s*:\s*(\d+)/)
  const playMatch    = html.match(/"play_count"\s*:\s*(\d+)/)
  const commMatch    = html.match(/"comment_count"\s*:\s*(\d+)/)
  const takenMatch   = html.match(/"taken_at"\s*:\s*(\d+)/)
  const userMatch    = html.match(/"username"\s*:\s*"([^"]+)"/)
  const nameMatch    = html.match(/"full_name"\s*:\s*"([^"]+)"/)
  const followMatch  = html.match(/"edge_followed_by"\s*:\s*\{"count"\s*:\s*(\d+)/)
  const captionMatch = html.match(/"text"\s*:\s*"([^"]{10,})"/)

  const likes     = likeMatch   ? parseInt(likeMatch[1])   : null
  const views     = viewMatch   ? parseInt(viewMatch[1])   : (playMatch ? parseInt(playMatch[1]) : null)
  const comments  = commMatch   ? parseInt(commMatch[1])   : null
  const takenAt   = takenMatch  ? new Date(parseInt(takenMatch[1]) * 1000).toISOString() : null
  const username  = userMatch?.[1] || null
  const fullName  = nameMatch?.[1]  || null
  const followers = followMatch ? parseInt(followMatch[1]) : null
  const caption   = captionMatch?.[1] || description || null

  // ─── JSON-LD ───────────────────────────────────────────────
  let jsonLd = null
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).html())
      if (['VideoObject', 'ImageObject', 'SocialMediaPosting'].includes(parsed['@type'])) {
        jsonLd = parsed
      }
    } catch {}
  })

  // ─── Detectar si hay datos o no ───────────────────────────
  const hasData = !!(title || username || likes !== null || video || image)

  return {
    shortcode,
    hasData,
    title: title || twitterTitle || null,
    caption,
    username,
    fullName,
    followers,
    type,
    siteName,
    image: image || twitterImage || null,
    video,
    stats: {
      likes,
      views,
      comments,
    },
    takenAt,
    jsonLd,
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

      // Avisar si Instagram bloqueó la solicitud
      if (!result.hasData) {
        return res.json({
          status: false,
          message: 'Instagram bloqueó la solicitud o el contenido es privado. Intenta de nuevo.',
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