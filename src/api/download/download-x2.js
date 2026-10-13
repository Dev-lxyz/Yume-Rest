/*
 * X (Twitter) Downloader
 * Base  : https://x.com
 * Route : GET /download/twitter
 *
 * Author : I'am shadow
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const HEADERS = {
    'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'accept-language': 'id-ID,id;q=0.9,en-US;q=0.6',
    'sec-ch-ua': '"Chromium";v="140", "Not?A_Brand";v="8"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Linux"',
    'sec-fetch-site': 'none',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-user': '?1',
    'sec-fetch-dest': 'document',
    'upgrade-insecure-requests': '1'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5,
    headers: HEADERS
  })

  // ─── Cache 5 min ───
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  async function fetchHtml(url) {
    try {
      const res = await client.get(url)
      return typeof res.data === 'string' ? res.data : String(res.data)
    } catch {
      return null
    }
  }

  function parseMeta(html) {
    const meta = {}
    for (const m of html.matchAll(/<meta\s+(?:property|name)="([^"]+)"\s+content="([^"]*)"/g)) meta[m[1]] = m[2]
    for (const m of html.matchAll(/<meta\s+content="([^"]*)"\s+(?:property|name)="([^"]+)"/g)) meta[m[2]] = m[1]
    return meta
  }

  // ─── Author completo ───
  function parseAuthor(html) {
    const store = {}

    for (const m of html.matchAll(/"client:(VXNlcj[^"]+):core":\$R\[\d+\]=\{[^}]*name:"([^"]+)",screen_name:"([^"]+)"\}/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].name = m[2]
      store[k].screen_name = m[3]
    }

    for (const m of html.matchAll(/"client:(VXNlcj[^"]+):avatar":\$R\[\d+\]=\{[^}]*image_url:"(https?:\/\/[^"]+)"\}/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].avatar_url = m[2].replace(/_normal\./, '_400x400.')
    }

    for (const m of html.matchAll(/"client:(VXNlcj[^"]+):relationship_counts":\$R\[\d+\]=\{[^}]*followers:(\d+),following:(\d+)\}/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].followers = parseInt(m[2])
      store[k].following = parseInt(m[3])
    }

    for (const m of html.matchAll(/"client:(VXNlcj[^"]+):tweet_counts":\$R\[\d+\]=\{[^}]*tweets:(\d+)\}/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].tweet_count = parseInt(m[2])
    }

    for (const m of html.matchAll(/"client:(VXNlcj[^"]+):verification":\$R\[\d+\]=\{[^}]*is_blue_verified:(!0|!1|true|false)[^}]*verified_type:([^,}]+)/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].is_blue_verified = m[2] === '!0' || m[2] === 'true'
      const vt = m[3].trim()
      store[k].verified_type = vt === 'null' ? null : vt.replace(/"/g, '')
    }

    for (const m of html.matchAll(/"client:(VXNlcj[^"]+):privacy":\$R\[\d+\]=\{[^}]*protected:(!0|!1|true|false)/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].is_protected = m[2] === '!0' || m[2] === 'true'
    }

    for (const m of html.matchAll(/"client:(VXNlcj[^"]+):profile_bio":\$R\[\d+\]=\{[^}]*description:"([^"]*)"\}/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].bio = m[2].replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\')
    }

    for (const m of html.matchAll(/__id:"(VXNlcj[^"]+)",__typename:"User",rest_id:"(\d+)"/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].user_id = m[2]
    }

    // Location + website + join date
    for (const m of html.matchAll(/"client:(VXNlcj[^"]+):location":\$R\[\d+\]=\{[^}]*location:"([^"]*)"/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].location = m[2].replace(/\\n/g, ' ').replace(/\\"/g, '"')
    }

    for (const m of html.matchAll(/"client:(VXNlcj[^"]+):website":\$R\[\d+\]=\{[^}]*url:"([^"]*)"/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].website = m[2]
    }

    for (const m of html.matchAll(/"client:(VXNlcj[^"]+):profile_metadata":\$R\[\d+\]=\{[^}]*created_at:(\d+)/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].joined_at = parseInt(m[2])
    }

    // Banner
    for (const m of html.matchAll(/"client:(VXNlcj[^"]+):banner":\$R\[\d+\]=\{[^}]*url:"(https?:\/\/[^"]+)"/g)) {
      const k = 'client:' + m[1]
      store[k] = store[k] || {}
      store[k].banner_url = m[2]
    }

    const users = Object.values(store).filter(v => v.name && v.screen_name)
    if (!users.length) return null

    const u = users[0]
    return {
      user_id: u.user_id || null,
      name: u.name,
      screen_name: u.screen_name,
      bio: u.bio || null,
      location: u.location || null,
      website: u.website || null,
      joined_at: u.joined_at || null,
      joined_at_iso: u.joined_at ? new Date(u.joined_at).toISOString() : null,
      avatar_url: u.avatar_url || null,
      banner_url: u.banner_url || null,
      is_blue_verified: u.is_blue_verified || false,
      verified_type: u.verified_type || null,
      is_protected: u.is_protected || false,
      followers: u.followers || 0,
      following: u.following || 0,
      tweet_count: u.tweet_count || 0
    }
  }

  // ─── Stats del tweet ───
  function parseTweetStats(html) {
    const stats = {
      replies: 0,
      retweets: 0,
      likes: 0,
      quotes: 0,
      bookmarks: 0
    }

    // Patrón de stats en el HTML de X
    const m = html.match(/"VHdlZXQ6[^"]*":details[^}]*?(?:reply_count|replyCount):(\d+)[^}]*?(?:retweet_count|retweetCount):(\d+)[^}]*?(?:favorite_count|favoriteCount):(\d+)/)
    if (m) {
      stats.replies = parseInt(m[1])
      stats.retweets = parseInt(m[2])
      stats.likes = parseInt(m[3])
    }

    // Alternativa: buscar cada uno por separado
    if (!stats.replies) {
      const r = html.match(/reply_count:(\d+)/)
      if (r) stats.replies = parseInt(r[1])
    }
    if (!stats.retweets) {
      const r = html.match(/retweet_count:(\d+)/)
      if (r) stats.retweets = parseInt(r[1])
    }
    if (!stats.likes) {
      const r = html.match(/favorite_count:(\d+)/)
      if (r) stats.likes = parseInt(r[1])
    }
    if (!stats.quotes) {
      const r = html.match(/quote_count:(\d+)/)
      if (r) stats.quotes = parseInt(r[1])
    }
    if (!stats.bookmarks) {
      const r = html.match(/bookmark_count:(\d+)/)
      if (r) stats.bookmarks = parseInt(r[1])
    }

    // Verificado como "stats" de interacciones por si acaso
    if (!stats.likes) {
      const r = html.match(/"likeCount":(\d+)/)
      if (r) stats.likes = parseInt(r[1])
    }

    return stats
  }

  function parseVideoVariants(html, tweetRelayId) {
    const variants = []

    if (tweetRelayId) {
      const variantRe = new RegExp(
        `"client:${tweetRelayId}:media_entities2:\\d+:video_info:variants:\\d+":\\$R\\[\\d+\\]=\\{[^}]*bitrate:(\\d+|null),content_type:"([^"]+)",url:"([^"]+)"\\}`,
        'g'
      )

      for (const m of html.matchAll(variantRe)) {
        variants.push({
          bitrate: m[1] === 'null' ? null : parseInt(m[1]),
          content_type: m[2],
          url: m[3]
        })
      }
    }

    if (!variants.length) {
      const genericRe = /"ApiMediaEntityVideoVariant",bitrate:(\d+|null),content_type:"([^"]+)",url:"(https?:\/\/video\.twimg\.com[^"]+)"/g
      for (const m of html.matchAll(genericRe)) {
        variants.push({
          bitrate: m[1] === 'null' ? null : parseInt(m[1]),
          content_type: m[2],
          url: m[3]
        })
      }
    }

    const seen = new Set()
    const deduped = []
    for (const v of variants) {
      if (!seen.has(v.url)) {
        seen.add(v.url)
        deduped.push(v)
      }
    }

    return deduped.sort((a, b) => {
      if (a.bitrate === null) return 1
      if (b.bitrate === null) return -1
      return b.bitrate - a.bitrate
    })
  }

  // ─── Obtener size + resolución con HEAD ───
  async function enrichVariants(variants) {
    if (!variants.length) return variants

    const results = await Promise.allSettled(
      variants.map(async (v) => {
        try {
          const head = await client.head(v.url, {
            timeout: 8000,
            headers: HEADERS,
            validateStatus: () => true
          })

          const length = head.headers['content-length']
          const size = length ? parseInt(length) : null

          // Extraer resolución de la URL (ej: /1280x720/)
          const resMatch = v.url.match(/\/(\d{2,4})x(\d{2,4})\//)
          const width = resMatch ? parseInt(resMatch[1]) : null
          const height = resMatch ? parseInt(resMatch[2]) : null

          return {
            ...v,
            size,
            size_mb: size ? +(size / 1024 / 1024).toFixed(2) : null,
            width,
            height,
            resolution: width && height ? `${width}x${height}` : null
          }
        } catch {
          const resMatch = v.url.match(/\/(\d{2,4})x(\d{2,4})\//)
          const width = resMatch ? parseInt(resMatch[1]) : null
          const height = resMatch ? parseInt(resMatch[2]) : null

          return {
            ...v,
            size: null,
            size_mb: null,
            width,
            height,
            resolution: width && height ? `${width}x${height}` : null
          }
        }
      })
    )

    return results.map((r, i) => r.status === 'fulfilled' ? r.value : variants[i])
  }

  function parseMedia(html, meta, tweetRelayId) {
    const mediaItems = []

    const hasVideo = html.includes('video.twimg.com/amplify_video') ||
      html.includes('video.twimg.com/ext_tw_video') ||
      html.includes('video.twimg.com/tweet_video')

    if (hasVideo) {
      const thumbMatch =
        html.match(/itemProp="thumbnailUrl"\s+content="([^"]+)"/) ||
        html.match(/content="([^"]+)"\s+itemProp="thumbnailUrl"/) ||
        html.match(/amplify_video_thumb\/[^/]+\/img\/([A-Za-z0-9_.-]+\.jpg)/)

      const thumbUrl = thumbMatch
        ? (thumbMatch[0].includes('http') ? thumbMatch[1] : `https://pbs.twimg.com/amplify_video_thumb/${thumbMatch[0].match(/amplify_video_thumb\/(\d+)/)?.[1]}/img/${thumbMatch[1]}`)
        : null

      const durationMatch = html.match(/itemProp="duration"\s+content="([^"]+)"/) ||
        html.match(/content="([^"]+)"\s+itemProp="duration"/)

      const widthMatch = html.match(/itemProp="width"\s+content="(\d+)"/) ||
        html.match(/content="(\d+)"\s+itemProp="width"/)

      const heightMatch = html.match(/itemProp="height"\s+content="(\d+)"/) ||
        html.match(/content="(\d+)"\s+itemProp="height"/)

      const variants = parseVideoVariants(html, tweetRelayId)

      const mp4Variants = variants.filter(v => v.content_type === 'video/mp4')
      const m3u8Variants = variants.filter(v => v.content_type !== 'video/mp4')

      const isGif = html.includes('tweet_video') && !html.includes('amplify_video')

      mediaItems.push({
        type: isGif ? 'gif' : 'video',
        thumbnail_url: thumbUrl,
        duration_iso: durationMatch ? durationMatch[1] : null,
        width: widthMatch ? parseInt(widthMatch[1]) : null,
        height: heightMatch ? parseInt(heightMatch[1]) : null,
        variants: mp4Variants,
        playlist: m3u8Variants.length ? m3u8Variants[0].url : null,
        best_url: mp4Variants.length ? mp4Variants[0].url : (m3u8Variants.length ? m3u8Variants[0].url : null)
      })
    }

    if (!hasVideo || !mediaItems.length) {
      const photoUrls = new Set()

      if (meta['og:image']) {
        const url = meta['og:image'].replace(/:[a-z]+$/, '')
        photoUrls.add({
          type: 'photo',
          url,
          width: parseInt(meta['og:image:width'] || '0') || null,
          height: parseInt(meta['og:image:height'] || '0') || null
        })
      }

      for (const m of html.matchAll(/pbs\.twimg\.com\/media\/([A-Za-z0-9_-]+\.\w+)/g)) {
        const url = `https://pbs.twimg.com/media/${m[1]}`
        if (![...photoUrls].some(p => p.url === url)) {
          photoUrls.add({ type: 'photo', url, width: null, height: null })
        }
      }

      for (const p of photoUrls) mediaItems.push(p)
    }

    return mediaItems
  }

  function getTweetRelayId(tweetId) {
    return Buffer.from(`Tweet:${tweetId}`).toString('base64')
  }

  function extractTweetId(url) {
    const m = String(url).match(/status\/(\d+)/)
    return m ? m[1] : null
  }

  async function xdl(tweetUrl) {
    const cleanUrl = String(tweetUrl).split('?')[0]
    const html = await fetchHtml(cleanUrl)

    if (!html) throw new Error('No se pudo obtener el HTML de X')

    const meta = parseMeta(html)

    const tweetId = extractTweetId(cleanUrl)
    const tweetRelayId = tweetId ? getTweetRelayId(tweetId) : null

    const author = parseAuthor(html)
    const stats = parseTweetStats(html)

    const viewsMatch = html.match(/"ViewCountInfo"[^}]*count:"(\d+)"/)
    const views = viewsMatch ? parseInt(viewsMatch[1]) : null

    const tweetTextRe = html.match(/full_text:"((?:[^"\\]|\\.)*)"/g)
    let tweetText = meta['og:description'] || null
    if (tweetTextRe) {
      const candidates = tweetTextRe
        .map(s => s.slice('full_text:"'.length, -1).replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\'))
        .filter(t => t.length > 0 && !t.includes('\\u'))
      if (candidates.length) tweetText = candidates[0]
    }

    const createdAt = meta['article:published_time'] || null
    const createdAtMs = (() => {
      const m = html.match(/"VHdlZXQ6[^"]*":details[^}]*created_at_ms:(\d+)/)
      if (m) return parseInt(m[1])
      return createdAt ? new Date(createdAt).getTime() : null
    })()

    let media = parseMedia(html, meta, tweetRelayId)

    // Enriquecer variants con size + resoluciones
    for (const item of media) {
      if (item.variants && item.variants.length) {
        item.variants = await enrichVariants(item.variants)
        if (item.variants.length) {
          item.best_url = item.variants[0].url
          item.best_size = item.variants[0].size
          item.best_size_mb = item.variants[0].size_mb
          item.best_resolution = item.variants[0].resolution
        }
      }
    }

    const mediaType = (() => {
      if (!media.length) return 'text'
      const types = [...new Set(media.map(m => m.type))]
      if (types.includes('video')) return 'video'
      if (types.includes('gif')) return 'gif'
      return 'photo'
    })()

    return {
      tweet: {
        tweet_id: tweetId,
        url: `https://x.com/${meta['twitter:creator']?.replace('@', '') || 'i'}/status/${tweetId}`,
        text: tweetText,
        created_at: createdAt,
        timestamp_ms: createdAtMs,
        views,
        stats,
        media_type: mediaType,
        media
      },
      author
    }
  }

  // ============================
  //  GET /download/twitter
  // ============================
  app.get('/download/twitter', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!/^https?:\/\/(www\.)?(x\.com|twitter\.com)\/.+/i.test(url)) {
        return res.json({
          status: false,
          message: '❀ URL de X/Twitter inválida'
        })
      }

      const cached = getCache(url)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          data: cached
        })
      }

      const started = Date.now()
      const result = await xdl(url)

      setCache(url, result)

      res.json({
        status: true,
        cached: false,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}