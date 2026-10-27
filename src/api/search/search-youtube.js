module.exports = function (app) {
  const axios = require('axios')

  const YT = 'https://www.youtube.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  const FALLBACK = {
    key: 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8',
    version: '2.20261002.10.00'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5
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

  let configCache = { key: null, version: null, at: 0 }

  async function getConfig() {
    if (configCache.key && Date.now() - configCache.at < 30 * 60 * 1000) {
      return configCache
    }

    try {
      const res = await client.get(YT + '/?hl=es', {
        headers: { 'User-Agent': UA, 'Cookie': 'CONSENT=YES+1; SOCS=CAI' }
      })

      const html = typeof res.data === 'string' ? res.data : String(res.data)
      const key = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1]
      const version = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1]

      configCache = {
        key: key || FALLBACK.key,
        version: version || FALLBACK.version,
        at: Date.now()
      }

      return configCache
    } catch {
      configCache = { ...FALLBACK, at: Date.now() }
      return configCache
    }
  }

  const text = (o) => (o ? o.simpleText || (o.runs ? o.runs.map(r => r.text).join('') : null) : null) || null

  // ─── Asegurar formato de duración: MM:SS o HH:MM:SS ───
  function formatDuration(raw) {
    if (!raw) return null
    let s = String(raw).trim()

    // Ya tiene formato correcto (con ":")
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(s)) return s

    // Formato con punto (ej: "42.07" → "42:07")
    const dot = s.match(/^(\d+)\.(\d+)$/)
    if (dot) {
      const min = dot[1]
      const sec = String(dot[2]).padStart(2, '0')
      // Si min >= 60, convertir a H:MM:SS
      if (parseInt(min, 10) >= 60) {
        const h = Math.floor(parseInt(min, 10) / 60)
        const m = String(parseInt(min, 10) % 60).padStart(2, '0')
        return `${h}:${m}:${sec}`
      }
      return `${min}:${sec}`
    }

    // Solo números (segundos o minutos)
    if (/^\d+$/.test(s)) {
      const n = parseInt(s, 10)
      // Si es mayor a 3600, asumir segundos; si es menor, asumir minutos
      if (n >= 60) {
        const h = Math.floor(n / 3600)
        const m = Math.floor((n % 3600) / 60)
        const sec = n % 60
        if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
        return `${m}:${String(sec).padStart(2, '0')}`
      }
      return `0:${String(n).padStart(2, '0')}`
    }

    return s
  }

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
    const path = owner?.navigationEndpoint?.browseEndpoint?.canonicalBaseUrl || null
    const snippet = v.detailedMetadataSnippets && v.detailedMetadataSnippets[0]
      ? text(v.detailedMetadataSnippets[0].snippetText)
      : null

    return {
      videoId: v.videoId,
      title: text(v.title),
      url: `https://www.youtube.com/watch?v=${v.videoId}`,
      duration: formatDuration(text(v.lengthText)),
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

  function extractContinuation(data) {
    const json = JSON.stringify(data)
    const match = json.match(/"continuationCommand":\{"token":"([^"]+)"/)
    return match ? match[1] : null
  }

  async function search(query, limit = 20, continuation = null) {
    const cfg = await getConfig()

    let body

    if (continuation) {
      body = {
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: cfg.version,
            hl: 'es',   // ← español
            gl: 'ES'    // ← España
          }
        },
        continuation
      }
    } else {
      body = {
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: cfg.version,
            hl: 'es',
            gl: 'ES'
          }
        },
        query,
        params: 'EgIQAQ=='
      }
    }

    const res = await client.post(
      `${YT}/youtubei/v1/search?key=${cfg.key}&prettyPrint=false`,
      body,
      {
        headers: {
          'Content-Type': 'application/json',
          'X-Youtube-Client-Name': '1',
          'X-Youtube-Client-Version': cfg.version,
          'User-Agent': UA,
          'Accept-Language': 'es-ES,es;q=0.9'
        }
      }
    )

    const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    if (!data) throw new Error('Respuesta no JSON de YouTube')

    const found = []
    collect(data, found)

    const seen = new Set()
    const results = []

    for (const v of found) {
      if (!v.videoId || seen.has(v.videoId)) continue
      seen.add(v.videoId)
      results.push(mapVideo(v))
      if (results.length >= limit) break
    }

    const nextContinuation = extractContinuation(data)

    return {
      query: query || null,
      total: results.length,
      results,
      continuation: nextContinuation
    }
  }

  app.get('/search/yts', async (req, res) => {
    try {
      const { q, query, limit = 20, continuation } = req.query
      const keyword = q || query

      if (!keyword && !continuation) {
        return res.json({ status: false, message: '❀ Falta parametro ?q= o ?continuation=' })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 20, 1), 50)
      const cacheKey = `${keyword || ''}::${lim}::${continuation || 'first'}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await search(keyword, lim, continuation)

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