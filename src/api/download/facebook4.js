const fetch = globalThis.fetch

const RE_URL = /(?:https?:\/\/)?(?:www\.|m\.|web\.|l\.)?facebook\.com\/[^\s<>"']+|fb\.watch\/[^\s<>"']+/i
const RE_ID = /\/reel\/(\d+)|[?&]v=(\d+)|\/videos\/(\d+)/
const RE_SHORT = /\/share\/(?:v|r|p)\/|fb\.watch\//

const HDR = {
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'accept-language': 'es-ES,es;q=0.9,en;q=0.8',
  'cache-control': 'no-cache',
  pragma: 'no-cache',
  'sec-fetch-dest': 'document',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-site': 'none',
  'sec-fetch-user': '?1',
  'upgrade-insecure-requests': '1',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'
}

const fb = async (url, { headers = {}, timeout = 45e3, binary = false } = {}) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: { ...HDR, ...headers },
      signal: controller.signal
    })
    const body = binary ? Buffer.from(await res.arrayBuffer()) : await res.text()
    return { status: res.status, url: res.url, body }
  } finally {
    clearTimeout(timer)
  }
}

const reelPage = id => `https://www.facebook.com/reel/${id}`
const reelId = u => (u.match(RE_ID) || []).slice(1).find(Boolean)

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
const beforePost = (h, pid, re) => h.match(new RegExp(`${re.source}[\\s\\S]{0,8000}?"post_id":"${pid}"`))?.[1]

function parseAuthor(h, id) {
  const idx = id ? h.indexOf(`"id":"${id}"`) : -1
  const scope = idx !== -1 ? h.slice(idx, idx + 40e3) : h

  const pick = (...patterns) => {
    for (const [src, re] of patterns) {
      const m = src.match(re)
      if (m && m[1]) return m[1]
    }
    return null
  }

  const name = pick(
    [scope, /"owner":\{"name":"((?:\\.|[^"\\])+)"/],
    [scope, /"actor":\{"name":"((?:\\.|[^"\\])+)"/],
    [scope, /"actors":\[\{"name":"((?:\\.|[^"\\])+)"/],
    [scope, /"author":\{"name":"((?:\\.|[^"\\])+)"/],
    [h, /"author":\{"name":"((?:\\.|[^"\\])+)"/],
    [h, /"owner":\{"name":"((?:\\.|[^"\\])+)"/],
    [h, /property="og:title" content="([^"]+)"/]
  )

  const uname = pick(
    [scope, /"owner":\{[^}]*"username":"((?:\\.|[^"\\])+)"/],
    [scope, /"owner":\{[^}]*"vanity_name":"((?:\\.|[^"\\])+)"/],
    [scope, /"actor":\{[^}]*"username":"((?:\\.|[^"\\])+)"/],
    [scope, /"actors":\[\{[^}]*"username":"((?:\\.|[^"\\])+)"/],
    [scope, /"actors":\[\{[^}]*"vanity_name":"((?:\\.|[^"\\])+)"/],
    [scope, /"user":\{[^}]*"username":"((?:\\.|[^"\\])+)"/],
    [scope, /"profile_owner":\{[^}]*"username":"((?:\\.|[^"\\])+)"/],
    [scope, /"username":"((?:\\.|[^"\\])+)"/],
    [scope, /"vanity_name":"((?:\\.|[^"\\])+)"/],
    [h, /"owner":\{[^}]*"username":"((?:\\.|[^"\\])+)"/],
    [h, /"actor":\{[^}]*"username":"((?:\\.|[^"\\])+)"/],
    [h, /"username":"((?:\\.|[^"\\])+)"/],
    [h, /"vanity_name":"((?:\\.|[^"\\])+)"/]
  )

  const unameFromUrl = pick(
    [h, /property="og:url" content="https:\/\/www\.facebook\.com\/([^\/"]+)\//],
    [scope, /"profile_url":"https:\/\/www\.facebook\.com\/([^\/"]+)\//],
    [scope, /"url":"https:\/\/www\.facebook\.com\/([^\/"]+)\/"/]
  )

  const uid = pick(
    [h, new RegExp(`facebook\\.com/(\\d+)/videos/[^"']*${id}`)],
    [scope, /"owner":\{"id":"(\d+)"/],
    [scope, /"actor":\{"id":"(\d+)"/],
    [scope, /"actors":\[\{"id":"(\d+)"/],
    [h, /"owner":\{"id":"(\d+)"/]
  )

  const avatar = pick(
    [scope, /"owner":\{[^}]*"profile_picture":\{"uri":"((?:\\.|[^"\\])+)"/],
    [scope, /"actor":\{[^}]*"profile_picture":\{"uri":"((?:\\.|[^"\\])+)"/],
    [scope, /"actors":\[\{[^}]*"profile_picture":\{"uri":"((?:\\.|[^"\\])+)"/],
    [scope, /"profile_picture":\{"uri":"((?:\\.|[^"\\])+)"/],
    [scope, /"profile_image_url":"((?:\\.|[^"\\])+)"/],
    [scope, /"avatar":"((?:\\.|[^"\\])+)"/],
    [h, /"profile_picture":\{"uri":"((?:\\.|[^"\\])+)"/]
  )

  const finalName = name
    ? decodeHtml(unesc(name)).split(/[|-]/)[0].trim()
    : null

  const finalUname = uname || unameFromUrl
  const cleanUname = finalUname ? decodeHtml(unesc(finalUname)) : null

  return {
    name: finalName || null,
    username: cleanUname,
    id: uid || null,
    url: cleanUname
      ? `https://www.facebook.com/${cleanUname}`
      : (uid ? `https://www.facebook.com/profile.php?id=${uid}` : null),
    avatar: avatar ? decodeHtml(unesc(avatar)) : null
  }
}

function parseDate(h, id) {
  const idx = id ? h.indexOf(`"id":"${id}"`) : -1
  const scope = idx !== -1 ? h.slice(idx, idx + 30e3) : h

  const ts =
    scope.match(/"publish_time":(\d+)/)?.[1] ||
    scope.match(/"creation_time":(\d+)/)?.[1] ||
    scope.match(/"taken_at_timestamp":(\d+)/)?.[1] ||
    h.match(/"publish_time":(\d+)/)?.[1] ||
    h.match(/"creation_time":(\d+)/)?.[1]

  if (ts) {
    const d = new Date(Number(ts) * 1000)
    return {
      timestamp: Number(ts),
      iso: d.toISOString(),
      human: d.toLocaleString('es-ES', { timeZone: 'UTC' })
    }
  }

  const meta =
    h.match(/property="article:published_time" content="([^"]+)"/)?.[1] ||
    h.match(/"datePublished":"([^"]+)"/)?.[1]

  if (meta) {
    const d = new Date(meta)
    return {
      timestamp: Math.floor(d.getTime() / 1000),
      iso: d.toISOString(),
      human: d.toLocaleString('es-ES', { timeZone: 'UTC' })
    }
  }

  return null
}

function parseStats(h, id) {
  const ogT = h.match(/property="og:title" content="([^"]+)"/i)?.[1]
  const ogD = h.match(/property="og:description" content="([^"]+)"/i)?.[1]
  const ogI = h.match(/property="og:image" content="([^"]+)"/i)?.[1]
  const pid = h.match(new RegExp(`"video":\\{"id":"${id}"[\\s\\S]{0,12000}?"post_id":"(\\d+)"`))?.[1]
    || h.match(/"post_id":"(\d+)"/)?.[1]
  const last = ogT?.split('|').pop()?.trim()

  const viewsNum =
    +(h.match(/"(?:play|video_view|view)_count":(\d+)/)?.[1] || '') ||
    +(h.match(/"video_view_count":\{"count":(\d+)/)?.[1] || '') ||
    +(h.match(/"play_count":\{"count":(\d+)/)?.[1] || '') ||
    +(h.match(/"view_count":\{"count":(\d+)/)?.[1] || '') ||
    null

  const viewsText =
    fromTitle(ogT, 'reproducciones|views?|reproduciones') ||
    parseNum(
      h.match(/([\d.,]+\s*(?:mil|k|m)?)\s*(?:reproducciones|reproduciones|views|reproducción)/i)?.[1]
    ) ||
    null

  const views = viewsNum || viewsText || 0

  return {
    reelId: id,
    url: reelPage(id),
    thumbnail: ogI ? decodeHtml(ogI) : null,
    description: decodeHtml(ogD || (last && !/views|reproducciones|reactions|reacciones/i.test(last) ? last : null)),
    views,
    reactions: pid ? +(beforePost(h, pid, /"unified_reactors":\{"count":(\d+)/) || '') : null,
    comments: pid ? +(beforePost(h, pid, /"total_comment_count":(\d+)/) || '') : null,
    shares: pid ? parseNum(beforePost(h, pid, /"share_count_reduced":"([^"]+)"/)) : null,
    ownerId: h.match(new RegExp(`facebook\\.com/(\\d+)/videos/[^"']*${id}`))?.[1],
  }
}

function parseVideo(h, id) {
  const idx = h.indexOf(`"id":"${id}"`)
  const c = idx !== -1 ? h.slice(idx, idx + 25e3) : h
  const m = re => (c.match(re) || h.match(re))?.[1]
  return decodeHtml(unesc(
    m(/"browser_native_hd_url":"((?:\\.|[^"\\])+)"/) ||
    m(/"browser_native_sd_url":"((?:\\.|[^"\\])+)"/) ||
    m(/"playable_url_quality_hd":"((?:\\.|[^"\\])+)"/) ||
    m(/"playable_url":"((?:\\.|[^"\\])+)"/) ||
    ''
  ))
}

function parseImage(h, id) {
  const patterns = [
    /"image":\{"uri":"([^"]+)"/,
    /"photo_image":\{"uri":"([^"]+)"/,
    /"image_url":"([^"]+)"/,
    /"display_url":"([^"]+)"/,
    /"src":"(https:\\\/\\\/[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/i
  ]

  const idx = id ? h.indexOf(`"id":"${id}"`) : -1
  const scope = idx !== -1 ? h.slice(idx, idx + 25e3) : h

  for (const re of patterns) {
    const m = scope.match(re) || h.match(re)
    if (m) {
      const url = decodeHtml(unesc(m[1]))
      if (/^https?:\/\//.test(url) && /\.(jpg|jpeg|png|webp)/i.test(url)) return url
    }
  }

  const og = h.match(/property="og:image" content="([^"]+)"/i)?.[1]
  return og ? decodeHtml(og) : null
}

async function getReel(text) {
  const raw = String(text || '').trim()
  const link = (raw.match(RE_URL)?.[0] || raw.split(/\s+/)[0])?.replace(/[.,;:!?)]+$/g, '')
  if (!link) return null

  const source = link.startsWith('http') ? link : `https://${link}`
  let id = reelId(source)
  let html
  let lastError

  if (!id && RE_SHORT.test(source)) {
    try {
      const r = await fb(source)
      id = reelId(r.url) || r.body.match(/\/reel\/(\d+)/)?.[1]
      html = r.body
    } catch (e) {
      lastError = e
    }
    if (!id) return null
  }

  if (!id) return null

  const url = reelPage(id)

  const pages = [...new Set([
    source,
    url,
    `https://m.facebook.com/reel/${id}`,
    `https://web.facebook.com/reel/${id}`,
    `https://www.facebook.com/watch/?v=${id}`,
    `https://m.facebook.com/watch/?v=${id}`
  ])]

  if (!html || (!parseVideo(html, id) && !parseImage(html, id))) {
    html = null
    for (const page of pages) {
      try {
        const r = await fb(page)
        if (/login|two_step_verification/i.test(r.url)) {
          lastError = new Error('Contenido privado o requiere login')
          continue
        }
        if (
          r.body &&
          (
            r.status === 200 ||
            r.body.includes(`"id":"${id}"`) ||
            r.body.includes('browser_native_hd_url') ||
            r.body.includes('browser_native_sd_url') ||
            r.body.includes('og:image')
          )
        ) {
          html = r.body
          break
        }
        lastError = new Error(`HTTP ${r.status}`)
      } catch (e) {
        lastError = e
      }
    }
  }

  if (!html) throw lastError || new Error('No se pudo abrir el contenido')

  const stats = parseStats(html, id)
  stats.sourceUrl = source !== url ? source : undefined
  stats.videoUrl = parseVideo(html, id) || null
  stats.imageUrl = stats.videoUrl ? null : parseImage(html, id)
  stats.author = parseAuthor(html, id)
  stats.date = parseDate(html, id)

  return stats
}

function detectType(target) {
  if (target.videoUrl) return { type: 'video', url: target.videoUrl }
  if (target.imageUrl) return { type: 'image', url: target.imageUrl }
  return null
}

export default function (app) {

  app.get('/dl/facebook/v4', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) return res.json({ status: false, error: 'Falta el parámetro url' })
      if (!/facebook\.com|fb\.watch|video\.fb\.com/.test(url)) {
        return res.json({ status: false, message: 'Enlace de Facebook inválido' })
      }

      const target = await getReel(url)
      if (!target) return res.json({ status: false, message: 'No se pudo obtener el contenido' })

      const media = detectType(target)
      if (!media) return res.json({ status: false, message: 'Contenido no soportado' })

      res.json({
        status: true,
        type: media.type,
        title: target.description || 'Facebook ' + media.type,
        description: target.description || null,
        thumbnail: target.thumbnail || null,
        resolution: media.type === 'video' ? 'HD' : null,
        format: media.type === 'video' ? 'mp4' : 'jpg',
        mimetype: media.type === 'video' ? 'video/mp4' : 'image/jpeg',
        url: media.url,
        author: target.author || null,
        date: target.date || null,
        stats: {
          views: target.views || 0,
          reactions: target.reactions || 0,
          comments: target.comments || 0,
          shares: target.shares || 0
        },
        sourceUrl: target.sourceUrl || target.url
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}