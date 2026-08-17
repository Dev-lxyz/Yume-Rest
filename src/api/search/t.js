/*
TikTok Downloader
Base : https://www.tiktok.com
Support Image slide dan video
Author : ZennzXD
*/

const https = require('https')
const zlib = require('zlib')
const axios = require('axios')

const agent = new https.Agent({ keepAlive: true })

function request(url, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url)
    const opts = {
      hostname: u.hostname,
      path: u.pathname + u.search,
      method,
      headers: body ? { ...headers, 'content-length': Buffer.byteLength(body) } : headers,
      agent,
      maxHeaderSize: 1048576
    }

    const req = https.request(opts, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const newHeaders = { ...headers }
        delete newHeaders.host
        return resolve(request(res.headers.location, { method, headers: newHeaders, body }))
      }

      const chunks = []
      const encoding = res.headers['content-encoding']
      const stream =
        encoding === 'gzip' ? res.pipe(zlib.createGunzip()) :
        encoding === 'br' ? res.pipe(zlib.createBrotliDecompress()) :
        encoding === 'deflate' ? res.pipe(zlib.createInflate()) :
        res

      stream.on('data', c => chunks.push(c))
      stream.on('end', () => resolve({ text: Buffer.concat(chunks).toString('utf8'), headers: res.headers, status: res.statusCode }))
      stream.on('error', reject)
    })

    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

function extractItemStruct(html) {
  const apiMatch = html.match(/<script id="api-data"[^>]*>([\s\S]*?)<\/script>/)
  if (apiMatch) {
    try {
      const j = JSON.parse(apiMatch[1])
      let s = j?.videoDetail?.itemInfo?.itemStruct || j?.itemInfo?.itemStruct
      if (s) return s
      if (j?.ItemModule) {
        const firstId = Object.keys(j.ItemModule)[0]
        if (firstId && j.ItemModule[firstId]) return j.ItemModule[firstId]
      }
    } catch (_) {}
  }

  const uniMatch = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/)
  if (uniMatch) {
    try {
      const j = JSON.parse(uniMatch[1])
      const defaultScope = j?.__DEFAULT_SCOPE__ || {}
      for (const key of Object.keys(defaultScope)) {
        const s = defaultScope[key]?.itemInfo?.itemStruct
        if (s) return s
      }
    } catch (_) {}
  }

  return null
}

async function tiktok(url) {
  const { text, headers } = await request(url, {
    headers: {
      'sec-ch-ua': '"Mises";v="141", "Not?A_Brand";v="8", "Chromium";v="141"',
      'sec-ch-ua-mobile': '?1',
      'sec-ch-ua-platform': '"Android"',
      'upgrade-insecure-requests': '1',
      'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
      'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
      'sec-fetch-site': 'same-origin',
      'sec-fetch-mode': 'navigate',
      'sec-fetch-user': '?1',
      'sec-fetch-dest': 'document',
      'accept-encoding': 'gzip, deflate, br',
      'accept-language': 'id-ID,id;q=0.9,en-AU;q=0.8,en;q=0.7,en-US;q=0.6',
      'priority': 'u=0, i'
    }
  })

  const detail = extractItemStruct(text)
  if (!detail) throw new Error('No se pudo extraer la info del post (URL invalida o post privado)')

  const isImage = !!detail.imagePost

  let download
  if (isImage) {
    download = (detail.imagePost.images || []).reduce((acc, img) => {
      return acc.concat(img?.imageURL?.urlList || [])
    }, [])
  } else {
    download = [detail.video?.downloadAddr, detail.video?.playAddr].filter(Boolean)

    if (detail.id) {
      try {
        const pUrl = `https://www.tiktok.com/player/api/v1/items?item_ids=${detail.id}`
        const pText = await request(pUrl).then(r => r.text)
        const pJson = JSON.parse(pText)
        const directUrl = pJson.items?.[0]?.video_info?.url_list?.[0]
        if (directUrl) download.unshift(directUrl)
      } catch (e) {}
    }
  }

  return {
    cookies: (headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; '),
    id: detail.id || detail.aweme_id || null,
    isVideo: !isImage,
    title: detail.desc || detail.suggestedWords?.[0] || '',
    region: detail.locationCreated || null,
    duration: `${detail.video?.duration || detail.music?.duration || 0} second`,
    cover: detail.video?.cover || detail.video?.originCover || null,
    stats: {
      like: detail.stats?.diggCount || 0,
      views: detail.stats?.playCount || 0,
      share: detail.stats?.shareCount || 0,
      comment: detail.stats?.commentCount || 0,
      collect: detail.stats?.collectCount || 0
    },
    download,
    author: {
      id: detail.author?.id || '',
      secUid: detail.author?.secUid || '',
      username: detail.author?.uniqueId || '',
      nickname: detail.author?.nickname || '',
      avatar: detail.author?.avatarLarger || detail.author?.avatarMedium || detail.author?.avatarThumb || null,
      verified: detail.author?.verified || false,
      followers: detail.authorStats?.followerCount || detail.author?.followerCount || 0,
      following: detail.authorStats?.followingCount || detail.author?.followingCount || 0,
      like: detail.authorStats?.heartCount || detail.author?.heartCount || 0,
      videoCount: detail.authorStats?.videoCount || detail.author?.videoCount || 0
    },
    music: {
      id: detail.music?.id || null,
      title: detail.music?.title || '',
      author: detail.music?.authorName || '',
      thumbnail: detail.music?.coverLarge || detail.music?.coverMedium || detail.music?.coverThumb || null,
      duration: `${detail.music?.duration || 0} second`,
      url: detail.music?.playUrl || null
    }
  }
}

// ─── Search (via tikwm.com, ya que TikTok oficial requiere sesión/msToken) ───
async function searchTiktok(keyword, count = 10) {
  const { data } = await axios.get('https://www.tikwm.com/api/feed/search', {
    params: { keywords: keyword, count, cursor: 0 },
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    }
  })

  if (data.code !== 0 || !data.data?.videos?.length) {
    throw new Error('No se encontraron resultados para esa busqueda')
  }

  return data.data.videos.map(v => ({
    id: v.video_id,
    title: v.title,
    cover: v.cover,
    duration: v.duration,
    author: {
      username: v.author?.unique_id,
      nickname: v.author?.nickname,
      avatar: v.author?.avatar
    },
    stats: {
      views: v.play_count,
      likes: v.digg_count,
      comments: v.comment_count,
      shares: v.share_count
    },
    url: `https://www.tiktok.com/@${v.author?.unique_id}/video/${v.video_id}`,
    download: v.play || v.wmplay || null
  }))
}

module.exports = function (app) {

  // ─── Cache 5 minutos ───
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

  // GET /download/tiktok?url=...
  app.get('/download/tiktok2', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const cached = getCache(url)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await tiktok(url)

      setCache(url, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /search/tiktok?q=...&count=10
  app.get('/search/tiktok/v2', async (req, res) => {
    try {
      const { q, count = 10 } = req.query
      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })

      const key = `${q}|${count}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, count: cached.length, data: cached })

      const results = await searchTiktok(q, parseInt(count, 10) || 10)

      setCache(key, results)

      res.json({ status: true, count: results.length, data: results })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
