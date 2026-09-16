/*
# Scrape : TikTok Search Video
# Url : https://www.revid.ai
*/

const http = require('http')
const https = require('https')
const axiosBase = require('axios')

const DEFAULT_TIMEOUT = 30000
const SEARCH_CACHE_TTL = 15 * 1000
const MAX_RESULTS = 20
const DEFAULT_RESULTS = 10

const axios = axiosBase.create({
  httpAgent: new http.Agent({ keepAlive: true, maxSockets: 50 }),
  httpsAgent: new https.Agent({ keepAlive: true, maxSockets: 50 }),
  timeout: DEFAULT_TIMEOUT,
  headers: {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/116 Mobile Safari/537.36',
    Accept: 'application/json, text/plain, */*'
  }
})

const formatNumber = (num) => new Intl.NumberFormat('en-US').format(num || 0)

const formatDuration = (sec) => {
  if (!sec) return '0:00'
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

const formatDate = (timestamp) => {
  if (!timestamp) return ''
  const date = new Date(timestamp * 1000)
  return date.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

const tameText = (txt, fallback = 'Unknown') => {
  if (!txt || typeof txt !== 'string') return fallback
  return txt.trim().replace(/\s+/g, ' ')
}

const cache = new Map()
function cacheGet(key) {
  const it = cache.get(key)
  if (!it) return null
  if (Date.now() > it.expire) { cache.delete(key); return null }
  return it.value
}
function cacheSet(key, value, ttlMs) {
  cache.set(key, { value, expire: Date.now() + ttlMs })
}

// ─── Scraper via revid.ai ───
async function tiktokSearch(keywords, options = {}) {
  const {
    sort = '',
    minNbChar = 10,
    lang = 'en',
    createTimeStart = 1742259708,
    createTimeEnd = Math.floor(Date.now() / 1000)
  } = options

  const payload = {
    keywords,
    filtersFast: [
      `nbChar > ${minNbChar}`,
      `lang = '${lang}'`,
      `createTime >= ${createTimeStart} AND createTime <= ${createTimeEnd}`
    ],
    extraParams: { sort }
  }

  try {
    const { data } = await axios.post('https://www.revid.ai/api/tiktok-search', payload, {
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' }
    })
    return data
  } catch (error) {
    if (error.response) {
      throw new Error(`Revid API ${error.response.status}: ${
        typeof error.response.data === 'string' ? error.response.data : JSON.stringify(error.response.data)
      }`)
    }
    throw error
  }
}

// ─── Normaliza items sin importar la forma exacta que devuelva revid.ai ───
function extractItems(raw) {
  if (Array.isArray(raw)) return raw
  if (Array.isArray(raw?.items)) return raw.items
  if (Array.isArray(raw?.data)) return raw.data
  if (Array.isArray(raw?.videos)) return raw.videos
  if (Array.isArray(raw?.results)) return raw.results
  return []
}

function normalizeItem(v) {
  const stats = v.stats || v.statistics || {}
  const video = v.video || {}
  const music = v.music || {}
  const author = v.author || {}

  const duration = video.duration || v.duration || 0
  const createTime = v.createTime || v.create_time || null

  const playUrl =
    video.playAddr || video.play_addr?.url_list?.[0] || v.play || v.playUrl || null
  const watermarkUrl =
    video.downloadAddr || video.download_addr?.url_list?.[0] || v.wmplay || null
  const cover =
    video.cover || video.originCover || video.cover?.url_list?.[0] || v.cover || null
  const sizeBytes = video.size || v.size || null

  return {
    title: v.desc || v.title || '',
    duration: formatDuration(duration),
    region: v.region || author.region || '',
    author: tameText(author.uniqueId || author.unique_id || author.username),
    size_mb: sizeBytes ? (sizeBytes / 1048576).toFixed(2) + ' MB' : null,
    status: playUrl ? 'Available' : 'Unavailable',
    likes: formatNumber(stats.diggCount ?? stats.digg_count),
    comments: formatNumber(stats.commentCount ?? stats.comment_count),
    views: formatNumber(stats.playCount ?? stats.play_count),
    favorites: formatNumber(stats.collectCount ?? stats.collect_count),
    shares: formatNumber(stats.shareCount ?? stats.share_count),
    date: formatDate(createTime),
    download: playUrl,
    watermark: watermarkUrl,
    cover,
    music: {
      title: tameText(music.title, ''),
      author: tameText(music.authorName || music.author, '')
    }
  }
}

module.exports = function (app) {
  app.get('/search/tiktok/v2', async (req, res) => {
    try {
      const q = (req.query.q || '').toString().trim()
      if (!q) return res.json({ status: false, error: "Query 'q' is required" })

      const count = Math.min(MAX_RESULTS, Math.max(1, Number(req.query.count) || DEFAULT_RESULTS))
      const lang = (req.query.lang || 'en').toString()

      const cacheKey = `tiktok:${q}:c:${count}:l:${lang}`
      const cached = cacheGet(cacheKey)
      if (cached) {
        return res.json({ status: true, query: q, count: cached.length, data: cached, cached: true })
      }

      const raw = await tiktokSearch(q, { lang })
      const items = extractItems(raw)

      if (!items.length) return res.json({ status: false, error: 'No videos found' })

      const results = items.slice(0, count).map(normalizeItem)

      cacheSet(cacheKey, results, SEARCH_CACHE_TTL)

      res.json({ status: true, query: q, count: results.length, data: results })

    } catch (err) {
      res.json({ status: false, error: err.message || 'Error processing request' })
    }
  })
}
