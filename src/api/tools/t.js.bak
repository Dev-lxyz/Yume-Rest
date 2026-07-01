const axios = require('axios')
const cheerio = require('cheerio')

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9',
}

async function igInfo(url) {
  const { data: html } = await axios.get(url, {
    headers: HEADERS,
    timeout: 15000,
  })

  const $ = cheerio.load(html)

  // ─── OG tags ──────────────────────────────────────────────
  const title       = $('meta[property="og:title"]').attr('content') || null
  const description = $('meta[property="og:description"]').attr('content') || null
  const image       = $('meta[property="og:image"]').attr('content') || null
  const video       = $('meta[property="og:video"]').attr('content')
                   || $('meta[property="og:video:secure_url"]').attr('content') || null
  const type        = $('meta[property="og:type"]').attr('content') || null
  const siteName    = $('meta[property="og:site_name"]').attr('content') || null

  // ─── Twitter tags (fallback) ───────────────────────────────
  const twitterTitle = $('meta[name="twitter:title"]').attr('content') || null
  const twitterDesc  = $('meta[name="twitter:description"]').attr('content') || null
  const twitterImage = $('meta[name="twitter:image"]').attr('content') || null

  // ─── JSON-LD ───────────────────────────────────────────────
  let jsonLd = null
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const parsed = JSON.parse($(el).html())
      if (parsed['@type'] === 'VideoObject' || parsed['@type'] === 'ImageObject') {
        jsonLd = parsed
      }
    } catch {}
  })

  // ─── Extraer shortcode de la URL ──────────────────────────
  const shortcode = url.match(/\/(p|reel|tv)\/([A-Za-z0-9_-]+)/)?.[2] || null

  // ─── Likes / views del HTML ───────────────────────────────
  const likeMatch  = html.match(/"like_count"\s*:\s*(\d+)/)
  const viewMatch  = html.match(/"video_view_count"\s*:\s*(\d+)/)
  const playMatch  = html.match(/"play_count"\s*:\s*(\d+)/)
  const commMatch  = html.match(/"comment_count"\s*:\s*(\d+)/)
  const takenMatch = html.match(/"taken_at"\s*:\s*(\d+)/)

  const likes    = likeMatch  ? parseInt(likeMatch[1])  : null
  const views    = viewMatch  ? parseInt(viewMatch[1])  : (playMatch ? parseInt(playMatch[1]) : null)
  const comments = commMatch  ? parseInt(commMatch[1])  : null
  const takenAt  = takenMatch ? new Date(parseInt(takenMatch[1]) * 1000).toISOString() : null

  // ─── Username del HTML ────────────────────────────────────
  const usernameMatch = html.match(/"username"\s*:\s*"([^"]+)"/)
  const username = usernameMatch?.[1] || null

  const fullNameMatch = html.match(/"full_name"\s*:\s*"([^"]+)"/)
  const fullName = fullNameMatch?.[1] || null

  return {
    shortcode,
    title: title || twitterTitle || null,
    description: description || twitterDesc || null,
    username,
    fullName,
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

  // GET /tools/iginfo?url=https://www.instagram.com/p/xxx
  app.get('/tools/iginfo', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      if (!url.includes('instagram.com'))
        return res.status(400).json({ status: false, message: 'URL debe ser de Instagram' })

      const result = await igInfo(url)

      return res.json({ status: true, url, ...result })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}