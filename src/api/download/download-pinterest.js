module.exports = function (app) {
  const axios = require('axios')

  const UA_MOBILE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1'
  const UA_DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 20000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // ─── Video ───
  function extractVideo(html) {
    const patterns = [
      /"contentUrl"\s*:\s*"(https:\/\/v1\.pinimg\.com\/videos\/[^"]+\.mp4)"/,
      /"url"\s*:\s*"(https:\/\/v1\.pinimg\.com\/videos\/[^"]+\.mp4)"/,
      /"videoUrl"\s*:\s*"(https:\/\/v1\.pinimg\.com\/videos\/[^"]+)"/,
      /"(https:\/\/v1\.pinimg\.com\/videos\/[^"]+\.mp4)"/,
      /"contentUrl"\s*:\s*"(https:\/\/[^"]+\.mp4)"/
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) return m[1].replace(/\\u002F/g, '/').replace(/\\\//g, '/')
    }
    return null
  }

  // ─── Imagen ───
  function extractImage(html) {
    const patterns = [
      /"imageSpec_736x"\s*:\s*\{\s*"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/736x\/[^"]+)"/,
      /"imageSpec_564x"\s*:\s*\{\s*"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/564x\/[^"]+)"/,
      /"imageSpec_474x"\s*:\s*\{\s*"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/474x\/[^"]+)"/,
      /"orig"\s*:\s*\{\s*"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/originals\/[^"]+)"/,
      /"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/originals\/[^"]+)"/,
      /"(https:\/\/i\.pinimg\.com\/originals\/[^"]+)"/,
      /"(https:\/\/i\.pinimg\.com\/[^"\s]+\.(?:jpg|jpeg|png|webp))"/
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) return m[1].replace(/\\u002F/g, '/').replace(/\\\//g, '/')
    }
    return null
  }

  function extractTitle(html) {
    const patterns = [
      /<meta\s+property="og:title"\s+content="([^"]+)"/i,
      /<meta\s+name="twitter:title"\s+content="([^"]+)"/i,
      /"grid_title"\s*:\s*"((?:[^"\\]|\\.)+)"/,
      /"title"\s*:\s*"((?:[^"\\]|\\.)+)"/,
      /"name"\s*:\s*"((?:[^"\\]|\\.)+)"/,
      /<title>([^<]+)<\/title>/i
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) {
        const t = decodeHtml(m[1])
        if (t && t !== 'Pinterest' && t !== '-') return t
      }
    }
    return null
  }

  function extractDescription(html) {
    const patterns = [
      /<meta\s+property="og:description"\s+content="([^"]+)"/i,
      /<meta\s+name="twitter:description"\s+content="([^"]+)"/i,
      /<meta\s+name="description"\s+content="([^"]+)"/i,
      /"closeupUnifiedDescription"\s*:\s*"((?:[^"\\]|\\.)+)"/,
      /"description"\s*:\s*"((?:[^"\\]|\\.)+)"/,
      /"pinDescription"\s*:\s*"((?:[^"\\]|\\.)+)"/
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) {
        const d = decodeHtml(m[1])
        if (d && d.length > 0) return d
      }
    }
    return null
  }

  // ─── Author: nombre, username, avatar, seguidores, siguiendo, pins ───
  function extractAuthor(html) {
    const out = {
      name: null,
      username: null,
      avatar: null,
      followers: 0,
      following: 0,
      pins: 0,
      verified: false,
      about: null
    }

    // fullName + username juntos
    let m = html.match(/"fullName"\s*:\s*"([^"]+)"[^}]*?"username"\s*:\s*"([^"]+)"/)
    if (m) {
      out.name = decodeHtml(m[1])
      out.username = decodeHtml(m[2])
    } else {
      m = html.match(/"username"\s*:\s*"([^"]+)"/)
      if (m) out.username = decodeHtml(m[1])
      m = html.match(/"fullName"\s*:\s*"([^"]+)"/)
      if (m) out.name = decodeHtml(m[1])
    }

    // Avatar
    const av = html.match(/"image_xlarge_url"\s*:\s*"([^"]+)"/) ||
               html.match(/"image_medium_url"\s*:\s*"([^"]+)"/) ||
               html.match(/"avatarUrl"\s*:\s*"([^"]+)"/) ||
               html.match(/"image_small_url"\s*:\s*"([^"]+)"/)
    if (av) out.avatar = av[1].replace(/\\u002F/g, '/').replace(/\\\//g, '/')

    // Followers (varios formatos)
    const fw = html.match(/"followerCount"\s*:\s*(\d+)/) ||
               html.match(/"followers"\s*:\s*(\d+)/) ||
               html.match(/"follower_count"\s*:\s*(\d+)/) ||
               html.match(/"followersCount"\s*:\s*(\d+)/)
    if (fw) out.followers = parseInt(fw[1], 10)

    // Following
    const fg = html.match(/"followingCount"\s*:\s*(\d+)/) ||
               html.match(/"following"\s*:\s*(\d+)/) ||
               html.match(/"following_count"\s*:\s*(\d+)/)
    if (fg) out.following = parseInt(fg[1], 10)

    // Pins
    const pn = html.match(/"pinCount"\s*:\s*(\d+)/) ||
               html.match(/"pins"\s*:\s*(\d+)/) ||
               html.match(/"boardCount"\s*:\s*(\d+)/)
    if (pn) out.pins = parseInt(pn[1], 10)

    // Verified
    if (/"verified"\s*:\s*true/.test(html) || /"isVerified"\s*:\s*true/.test(html)) {
      out.verified = true
    }

    // About / bio
    const bio = html.match(/"about"\s*:\s*"((?:[^"\\]|\\.)+)"/) ||
                html.match(/"bio"\s*:\s*"((?:[^"\\]|\\.)+)"/)
    if (bio) out.about = decodeHtml(bio[1])

    return out
  }

  function extractThumbnail(html) {
    const patterns = [
      /<meta\s+property="og:image"\s+content="([^"]+)"/i,
      /"imageSpec_236x"\s*:\s*\{\s*"url"\s*:\s*"(https:\/\/i\.pinimg\.com\/236x\/[^"]+)"/
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) return m[1].replace(/\\u002F/g, '/')
    }
    return null
  }

  // ─── Likes ───
  function extractLikes(html) {
    const patterns = [
      /"aggregatedPinData"\s*:\s*\{[^}]*?"likeCount"\s*:\s*(\d+)/,
      /"likeCount"\s*:\s*(\d+)/,
      /"reactionCount"\s*:\s*(\d+)/,
      /"favoriteCount"\s*:\s*(\d+)/,
      /"heartCount"\s*:\s*(\d+)/,
      /"totalLikes"\s*:\s*(\d+)/,
      /"likes"\s*:\s*(\d+)/,
      /(\d+)\s*(?:likes?|me gusta)/i
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) return parseInt(m[1], 10)
    }
    return 0
  }

  // ─── Comentarios (más patrones) ───
  function extractComments(html) {
    const patterns = [
      /"aggregatedPinData"\s*:\s*\{[^}]*?"commentCount"\s*:\s*(\d+)/,
      /"commentCount"\s*:\s*(\d+)/,
      /"commentsCount"\s*:\s*(\d+)/,
      /"comment_count"\s*:\s*(\d+)/,
      /"totalComments"\s*:\s*(\d+)/,
      /"numComments"\s*:\s*(\d+)/,
      /"comments"\s*:\s*(\d+)/,
      /"pinCommentCount"\s*:\s*(\d+)/,
      /(\d+)\s*(?:comments?|comentarios)/i
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) return parseInt(m[1], 10)
    }
    return 0
  }

  // ─── Fecha ───
  function extractDate(html) {
    const patterns = [
      /"created_at"\s*:\s*"([^"]+)"/,
      /"createdAt"\s*:\s*"([^"]+)"/,
      /"date"\s*:\s*"([^"]+)"/,
      /"publishDate"\s*:\s*"([^"]+)"/,
      /"publishedAt"\s*:\s*"([^"]+)"/,
      /<meta\s+property="article:published_time"\s+content="([^"]+)"/i,
      /"created_at"\s*:\s*(\d+)/
    ]
    for (const re of patterns) {
      const m = html.match(re)
      if (m) return m[1]
    }
    return null
  }

  // ─── Formato: MM-DD-YYYY H:MM:SS AM/PM ───
  function formatDate(raw) {
    if (!raw) return '-'
    let d
    if (/^\d+$/.test(raw)) {
      d = new Date(parseInt(raw, 10) * (raw.length <= 10 ? 1000 : 1))
    } else {
      d = new Date(raw)
    }
    if (isNaN(d.getTime())) return raw

    const pad = n => String(n).padStart(2, '0')
    const month = pad(d.getMonth() + 1)
    const day = pad(d.getDate())
    const year = d.getFullYear()
    const secs = pad(d.getSeconds())
    let hours = d.getHours()
    const minutes = pad(d.getMinutes())
    const ampm = hours >= 12 ? 'PM' : 'AM'
    hours = hours % 12
    if (hours === 0) hours = 12
    return `${month}-${day}-${year} ${hours}:${minutes}:${secs} ${ampm}`
  }

  function decodeHtml(s) {
    return String(s || '')
      .replace(/&quot;/g, '"')
      .replace(/&#039;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\\u002F/g, '/')
      .replace(/\\\//g, '/')
      .replace(/\\n/g, '\n')
      .replace(/\\"/g, '"')
      .trim()
  }

  // ─── Fetch ───
  async function fetchPinterest(url) {
    let res = await client.get(url, {
      headers: {
        'User-Agent': UA_MOBILE,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    })

    let html = typeof res.data === 'string' ? res.data : String(res.data)

    if (!extractVideo(html) && !extractImage(html)) {
      res = await client.get(url, {
        headers: {
          'User-Agent': UA_DESKTOP,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9'
        }
      })
      html = typeof res.data === 'string' ? res.data : String(res.data)
    }

    return { html, finalUrl: res.request?.res?.responseUrl || url }
  }

  async function pinterestDl(url) {
    if (!/pin\.it|pinterest\.[a-z.]+/i.test(url)) {
      throw new Error('URL debe ser de Pinterest o pin.it')
    }

    const { html, finalUrl } = await fetchPinterest(url)

    const video = extractVideo(html)
    const image = extractImage(html)

    if (!video && !image) {
      throw new Error('No se encontró media en el pin')
    }

    const author = extractAuthor(html)
    const rawDate = extractDate(html)

    // Si el título no existe, usar la descripción como fallback
    const title = extractTitle(html) || extractDescription(html) || '-'
    const description = extractDescription(html) || '-'

    return {
      type: video ? 'video' : 'image',
      title: title,
      description: description,
      author: {
        name: author.name || '-',
        username: author.username || '-',
        avatar: author.avatar || null,
        followers: author.followers,
        following: author.following,
        pins: author.pins,
        verified: author.verified,
        about: author.about || '-'
      },
      likes: extractLikes(html),
      comments: extractComments(html),
      date: formatDate(rawDate),
      media: video || image,
      thumbnail: extractThumbnail(html) || image || null,
      pinterest_url: finalUrl
    }
  }

  //  GET /download/pinterest?url=
  app.get('/download/pinterest', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const started = Date.now()
      const result = await pinterestDl(url)

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (e) {
      res.json({
        status: false,
        message: e.message
      })
    }
  })
}