/*
 * YouTube Search + Downloader
 * Base  : https://www.youtube.com
 * Routes: GET /search/yt
 *         GET /download/yt
 *
 * Creator: IzzXd
 * Saluran: https://whatsapp.com/channel/0029VbCv97v9Bb5tC5cZFl0K
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const YT = 'https://www.youtube.com'
  const CNV = 'https://cnv.cx/v2'
  const FRAME = 'https://frame.y2meta-uk.com'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'

  const FALLBACK = {
    key: 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8',
    version: '2.20261002.10.00'
  }

  const yt = axios.create({
    timeout: 30000,
    headers: {
      'User-Agent': UA,
      'Content-Type': 'application/json',
      'Origin': YT,
      'Referer': YT + '/'
    },
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  const cnv = axios.create({
    timeout: 30000,
    headers: {
      'User-Agent': UA,
      'Referer': FRAME + '/',
      'Origin': FRAME
    },
    validateStatus: s => s < 600,
    transformResponse: [v => v]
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

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // ═══════════════════════════════════════════
  //  HELPERS
  // ═══════════════════════════════════════════
  async function getConfig() {
    try {
      const res = await axios.get(YT + '/?hl=en', {
        timeout: 10000,
        headers: { 'User-Agent': UA, 'Cookie': 'CONSENT=YES+1; SOCS=CAI' },
        validateStatus: () => true
      })
      const html = String(res.data)
      const key = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)
      const version = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)
      return {
        key: key ? key[1] : FALLBACK.key,
        version: version ? version[1] : FALLBACK.version
      }
    } catch {
      return FALLBACK
    }
  }

  const text = (o) => (o ? o.simpleText || (o.runs ? o.runs.map(r => r.text).join('') : null) : null) || null

  function collect(node, out) {
    if (Array.isArray(node)) {
      for (const n of node) collect(n, out)
      return
    }
    if (!node || typeof node !== 'object') return
    if (node.videoRenderer) out.push(node.videoRenderer)
    for (const k in node) {
      if (k !== 'videoRenderer') collect(node[k], out)
    }
  }

  function mapVideo(v) {
    const owner = v.ownerText && v.ownerText.runs ? v.ownerText.runs[0] : null
    const path = owner && owner.navigationEndpoint && owner.navigationEndpoint.browseEndpoint
      ? owner.navigationEndpoint.browseEndpoint.canonicalBaseUrl
      : null
    const snippet = v.detailedMetadataSnippets && v.detailedMetadataSnippets[0]
      ? text(v.detailedMetadataSnippets[0].snippetText)
      : null

    return {
      videoId: v.videoId,
      title: text(v.title),
      url: `https://www.youtube.com/watch?v=${v.videoId}`,
      duration: text(v.lengthText),
      views: text(v.viewCountText),
      published: text(v.publishedTimeText),
      description: snippet || text(v.descriptionSnippet),
      channel: {
        name: text(v.ownerText),
        url: path ? YT + path : null,
        verified: (v.ownerBadges || []).some(b => /VERIFIED/i.test((b.metadataBadgeRenderer || {}).style || ''))
      },
      thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
    }
  }

  function extractVideoId(input) {
    const s = String(input).trim()
    if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s
    const m = s.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([A-Za-z0-9_-]{11})/)
    return m ? m[1] : null
  }

  // ═══════════════════════════════════════════
  //  SEARCH
  // ═══════════════════════════════════════════
  async function search(query) {
    const cfg = await getConfig()

    const res = await yt.post(
      `${YT}/youtubei/v1/search?key=${cfg.key}&prettyPrint=false`,
      {
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: cfg.version,
            hl: 'id',
            gl: 'ID'
          }
        },
        query,
        params: 'EgIQAQ=='
      },
      {
        headers: {
          'X-Youtube-Client-Name': '1',
          'X-Youtube-Client-Version': cfg.version
        }
      }
    )

    const data = safeJson(res.data)
    if (!data) throw new Error('Respuesta no JSON de YouTube')

    const found = []
    collect(data, found)

    const seen = new Set()
    const results = []

    for (const v of found) {
      if (!v.videoId || seen.has(v.videoId)) continue
      seen.add(v.videoId)
      results.push(mapVideo(v))
    }

    if (!results.length) throw new Error('No se encontraron resultados')
    return { query, total: results.length, results }
  }

  // ═══════════════════════════════════════════
  //  DOWNLOAD
  // ═══════════════════════════════════════════
  async function getKey(videoId) {
    const res = await cnv.get(`${CNV}/sanity/key?id=${videoId}`)
    const data = safeJson(res.data)
    if (!data?.key) throw new Error('No se pudo obtener key')
    return data.key
  }

  async function convert(key, videoId, format, videoQuality, audioBitrate) {
    const res = await cnv.post(
      `${CNV}/converter`,
      new URLSearchParams({
        link: `https://youtu.be/${videoId}`,
        format,
        audioBitrate: String(audioBitrate),
        videoQuality: String(videoQuality),
        filenameStyle: 'pretty',
        vCodec: 'h264'
      }).toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'accept': '*/*',
          'key': key
        }
      }
    )

    const data = safeJson(res.data)
    return {
      url: data?.url || null,
      filename: data?.filename || null,
      status: data?.status || null
    }
  }

  async function getTitle(videoId) {
    try {
      const res = await axios.get(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
        { timeout: 10000, validateStatus: () => true }
      )
      return safeJson(res.data)?.title || 'Unknown'
    } catch {
      return 'Unknown'
    }
  }

  async function download(input, type) {
    const videoId = extractVideoId(input)
    if (!videoId) throw new Error('Video ID no válido')

    const [title, key] = await Promise.all([getTitle(videoId), getKey(videoId)])

    const mp4Qualities = [1080, 720, 360, 240, 144]
    const mp3Qualities = [320, 256, 128]

    let mp4 = []
    let mp3 = []

    const wantMp4 = !type || type === 'mp4' || type === 'all'
    const wantMp3 = !type || type === 'mp3' || type === 'all'

    if (wantMp4) {
      mp4 = await Promise.all(
        mp4Qualities.map(async (q) => {
          try {
            const { url, filename, status } = await convert(key, videoId, 'mp4', q, 128)
            return { quality: `${q}p`, format: 'mp4', url, filename, status }
          } catch (e) {
            return { quality: `${q}p`, format: 'mp4', url: null, filename: null, error: e.message }
          }
        })
      )
    }

    if (wantMp3) {
      mp3 = await Promise.all(
        mp3Qualities.map(async (q) => {
          try {
            const { url, filename, status } = await convert(key, videoId, 'mp3', 720, q)
            return { quality: `${q}kbps`, format: 'mp3', url, filename, status }
          } catch (e) {
            return { quality: `${q}kbps`, format: 'mp3', url: null, filename: null, error: e.message }
          }
        })
      )
    }

    return {
      videoId,
      title,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      mp4,
      mp3
    }
  }

  // ============================
  //  GET /search/yt
  // ============================
  app.get('/search/yt', async (req, res) => {
    try {
      const { q, query, limit } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.json({ status: false, message: '❀ Falta parametro ?q=' })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 20, 1), 50)
      const cacheKey = `search::${keyword.toLowerCase().trim()}::${lim}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await search(keyword)

      data.results = data.results.slice(0, lim)
      data.total = data.results.length

      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /download/yt
  // ============================
  app.get('/yt', async (req, res) => {
    try {
      const { url, q, type } = req.query
      const input = url || q

      if (!input) {
        return res.json({ status: false, message: '❀ Falta parametro ?url= o ?q=' })
      }

      const fmt = type ? String(type).toLowerCase() : null
      if (fmt && !['mp3', 'mp4', 'all'].includes(fmt)) {
        return res.json({ status: false, message: '❀ type debe ser mp3, mp4 o all' })
      }

      const cacheKey = `download::${input}::${fmt || 'all'}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await download(input, fmt)

      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}