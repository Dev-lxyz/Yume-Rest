const axios = require('axios')

const HDR = {
  'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'accept-language': 'es-ES,es;q=0.9,en;q=0.8',
  'cache-control': 'no-cache',
  'pragma': 'no-cache',
  'sec-fetch-dest': 'document',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-site': 'none',
  'sec-fetch-user': '?1',
  'upgrade-insecure-requests': '1',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
}

const RE_URL = /(?:https?:\/\/)?(?:www\.|m\.|web\.|l\.)?facebook\.com\/[^\s<>"']+|fb\.watch\/[^\s<>"']+/i
const RE_ID = /\/reel\/(\d+)|[?&]v=(\d+)|\/videos\/(\d+)/
const RE_SHORT = /\/share\/(?:v|r|p)\/|fb\.watch\//

const unesc = s => String(s || '')
  .replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
  .replace(/\\\//g, '/')

const decodeHtml = s => String(s || '')
  .replace(/&amp;/g, '&')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
  .replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>')
  .replace(/&nbsp;/g, ' ')
  .trim()

const parseNum = v => {
  if (v == null || v === '') return null
  const n = parseFloat(String(v).replace(/[^\d.,KMB]/gi, '').replace(',', '.'))
  if (Number.isNaN(n)) return null
  const u = String(v).toUpperCase()
  if (/K|MIL/.test(u)) return Math.round(n * 1e3)
  if (/M/.test(u)) return Math.round(n * 1e6)
  return Math.round(n)
}

const fromTitle = (t, k) => parseNum(t?.match(new RegExp(`([\\d.,]+)\\s*(mil|k|m)?\\s*${k}`, 'i'))?.[0])

function reelId(u) {
  return (u.match(RE_ID) || []).slice(1).find(Boolean)
}

// ─── Fetch ────────────────────────────────────────────────────
async function fbFetch(url) {
  const { data, status, request } = await axios.get(url, {
    headers: HDR,
    timeout: 45000,
    maxRedirects: 10,
    validateStatus: () => true,
  })
  return { status, url: request?.res?.responseUrl || url, body: data }
}

// ─── Parsear video URL ────────────────────────────────────────
function parseVideo(h, id) {
  const c = h.includes(`"id":"${id}"`)
    ? h.slice(h.indexOf(`"id":"${id}"`), h.indexOf(`"id":"${id}"`) + 25000)
    : h

  const m = re => (c.match(re) || h.match(re))?.[1]

  return decodeHtml(unesc(
    m(/"browser_native_hd_url":"((?:\\.|[^"\\])+)"/) ||
    m(/"browser_native_sd_url":"((?:\\.|[^"\\])+)"/) ||
    ''
  ))
}

// ─── Parsear thumbnail/imagen ─────────────────────────────────
function parseThumbnail(h) {
  return (
    h.match(/property="og:image" content="([^"]+)"/i)?.[1] ||
    h.match(/property="og:image:secure_url" content="([^"]+)"/i)?.[1] ||
    h.match(/"thumbnailUrl":"([^"]+)"/)?.[1] ||
    h.match(/"preferred_thumbnail":\{"image":\{"uri":"([^"]+)"/)?.[1] ||
    null
  )
}

// ─── Parsear stats ────────────────────────────────────────────
function parseStats(h, id) {
  const ogT = h.match(/property="og:title" content="([^"]+)"/i)?.[1]
  const ogD = h.match(/property="og:description" content="([^"]+)"/i)?.[1]
  const pid = h.match(new RegExp(`"video":\\{"id":"${id}"[\\s\\S]{0,12000}?"post_id":"(\\d+)"`))?.[1]
    || h.match(/"post_id":"(\d+)"/)?.[1]

  const last = ogT?.split('|').pop()?.trim()

  return {
    reelId: id,
    description: decodeHtml(ogD || (last && !/views|reproducciones|reactions|reacciones/i.test(last) ? last : null)),
    views: +(h.match(/"(?:play|video_view|view)_count":(\d+)/)?.[1] || '') || fromTitle(ogT, 'reproducciones|views?') || null,
    reactions: pid
      ? +(h.match(new RegExp(`"unified_reactors":\\{"count":(\\d+)[\\s\\S]{0,8000}?"post_id":"${pid}"`))?.[1] || '') || null
      : fromTitle(ogT, 'reacciones|reactions?') || null,
    comments: pid
      ? +(h.match(new RegExp(`"total_comment_count":(\\d+)[\\s\\S]{0,8000}?"post_id":"${pid}"`))?.[1] || '') || null
      : null,
    author: h.match(/"ownerName":"([^"]+)"/)?.[1] || h.match(/"name":"([^"]+)"/)?.[1] || null,
  }
}

// ─── Core ─────────────────────────────────────────────────────
async function getFbInfo(input) {
  const raw = String(input || '').trim()
  const link = (raw.match(RE_URL)?.[0] || raw.split(/\s+/)[0])?.replace(/[.,;:!?)]+$/, '')
  if (!link) throw new Error('No se detectó una URL de Facebook válida')

  const source = link.startsWith('http') ? link : `https://${link}`
  let id = reelId(source)
  let html

  // Resolver short URLs
  if (!id && RE_SHORT.test(source)) {
    const r = await fbFetch(source)
    id = reelId(r.url) || r.body.match(/\/reel\/(\d+)/)?.[1]
    html = r.body
  }

  if (!id) throw new Error('No se pudo extraer el ID del reel/video')

  // Intentar varias variantes de URL
  if (!html || !parseVideo(html, id)) {
    const pages = [...new Set([
      source,
      `https://www.facebook.com/reel/${id}`,
      `https://m.facebook.com/reel/${id}`,
      `https://web.facebook.com/reel/${id}`,
      `https://www.facebook.com/watch/?v=${id}`,
    ])]

    for (const page of pages) {
      try {
        const r = await fbFetch(page)
        if (/login|two_step_verification/i.test(r.url)) continue
        if (r.body && (r.status === 200 || r.body.includes(`"id":"${id}"`))) {
          html = r.body
          break
        }
      } catch {}
    }
  }

  if (!html) throw new Error('No se pudo acceder al reel — puede ser privado o requiere login')

  const stats = parseStats(html, id)
  const videoUrl = parseVideo(html, id)
  const thumbnail = parseThumbnail(html)

  return {
    id,
    url: `https://www.facebook.com/reel/${id}`,
    description: stats.description,
    author: stats.author,
    stats: {
      views: stats.views,
      reactions: stats.reactions,
      comments: stats.comments,
    },
    thumbnail,      // imagen del post
    video: videoUrl || null,   // URL directa del video (sin descargar)
  }
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /download/facebook?url=https://www.facebook.com/reel/xxx
  app.get('/download/facebook-photo', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      if (!url.match(/facebook\.com|fb\.watch/))
        return res.status(400).json({ status: false, message: 'URL debe ser de Facebook' })

      const result = await getFbInfo(url)

      return res.json({ status: true, ...result })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}