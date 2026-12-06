module.exports = function (app) {
  const axios = require('axios')
  const http = require('http')
  const https = require('https')

  const YT = 'https://www.youtube.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  const FALLBACK = {
    key: 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8',
    version: '2.20261002.10.00'
  }

  // ─── Agent con keep-alive: reutiliza conexiones TLS (ahorra 100-300ms por request) ───
  const httpsAgent = new https.Agent({
    keepAlive: true,
    keepAliveMsecs: 30000,
    maxSockets: 64,
    maxFreeSockets: 16,
    timeout: 15000
  })

  const client = axios.create({
    timeout: 12000,
    httpsAgent,
    httpAgent: new http.Agent({ keepAlive: true, maxSockets: 64 }),
    // dejamos que axios parsee JSON nativamente (más rápido que string + JSON.parse)
    validateStatus: s => s < 600,
    maxRedirects: 5,
    // compresión: acelera la transferencia
    decompress: true
  })

  // ─── Caché con límite LRU-ish (evita crecimiento infinito) ───
  const CACHE_TTL = 5 * 60 * 1000
  const CACHE_MAX = 500
  const cache = new Map()

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    // refrescar orden LRU
    cache.delete(key); cache.set(key, item)
    return item.data
  }

  function setCache(key, data) {
    if (cache.size >= CACHE_MAX) {
      const oldest = cache.keys().next().value
      if (oldest !== undefined) cache.delete(oldest)
    }
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  // ─── Config con stale-while-revalidate (nunca bloquea si ya hay valor) ───
  let configCache = { key: FALLBACK.key, version: FALLBACK.version, at: 0 }
  let configPromise = null

  async function refreshConfig() {
    if (configPromise) return configPromise // dedupe: solo 1 refresh a la vez
    configPromise = (async () => {
      try {
        const res = await client.get(YT + '/?hl=es', {
          timeout: 8000,
          headers: { 'User-Agent': UA, 'Cookie': 'CONSENT=YES+1; SOCS=CAI', 'Accept-Language': 'es-ES,es;q=0.9' }
        })
        const html = typeof res.data === 'string' ? res.data : String(res.data)
        const key = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1]
        const version = html.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1]
        if (key || version) {
          configCache = {
            key: key || configCache.key || FALLBACK.key,
            version: version || configCache.version || FALLBACK.version,
            at: Date.now()
          }
        }
      } catch { /* mantiene el valor anterior */ }
      finally { configPromise = null }
      return configCache
    })()
    return configPromise
  }

  function getConfig() {
    // Si aún es fresco (< 30 min) → devuelve al instante
    if (configCache.key && Date.now() - configCache.at < 30 * 60 * 1000) {
      return configCache
    }
    // Stale pero existe → devuelve al instante y refresca en background
    if (configCache.key && configCache.at > 0) {
      refreshConfig().catch(() => {})
      return configCache
    }
    // Primera vez → espera (solo ocurre al arrancar)
    return refreshConfig()
  }

  const text = (o) => (o ? o.simpleText || (o.runs ? o.runs.map(r => r.text).join('') : null) : null) || null

  function formatDuration(raw) {
    if (!raw) return null
    const s = String(raw).trim()
    if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(s)) return s
    const dot = s.match(/^(\d+)\.(\d+)$/)
    if (dot) {
      const min = dot[1]
      const sec = String(dot[2]).padStart(2, '0')
      if (parseInt(min, 10) >= 60) {
        const h = Math.floor(parseInt(min, 10) / 60)
        const m = String(parseInt(min, 10) % 60).padStart(2, '0')
        return `${h}:${m}:${sec}`
      }
      return `${min}:${sec}`
    }
    if (/^\d+$/.test(s)) {
      const n = parseInt(s, 10)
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

  // ─── collect ITERATIVO (sin recursión profunda → más rápido y sin stack overflow) ───
  function collect(root, out) {
    const stack = [root]
    while (stack.length) {
      const node = stack.pop()
      if (Array.isArray(node)) {
        for (let i = node.length - 1; i >= 0; i--) stack.push(node[i])
        continue
      }
      if (!node || typeof node !== 'object') continue
      if (node.videoRenderer) out.push(node.videoRenderer)
      for (const k in node) {
        if (k !== 'videoRenderer') stack.push(node[k])
      }
    }
  }

  // ─── continuation: búsqueda recursiva directa SIN JSON.stringify ───
  function extractContinuation(root) {
    const stack = [root]
    while (stack.length) {
      const node = stack.pop()
      if (Array.isArray(node)) {
        for (let i = node.length - 1; i >= 0; i--) stack.push(node[i])
        continue
      }
      if (!node || typeof node !== 'object') continue
      if (node.continuationCommand && node.continuationCommand.token) {
        return node.continuationCommand.token
      }
      for (const k in node) stack.push(node[k])
    }
    return null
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
      url: `https://youtu.be/${v.videoId}`,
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

  // ─── POST al innertube con reintento rápido ───
  async function innertube(cfg, body) {
    const url = `${YT}/youtubei/v1/search?key=${cfg.key}&prettyPrint=false`
    const headers = {
      'Content-Type': 'application/json',
      'X-Youtube-Client-Name': '1',
      'X-Youtube-Client-Version': cfg.version,
      'User-Agent': UA,
      'Accept-Language': 'es-ES,es;q=0.9'
    }
    try {
      return (await client.post(url, body, { headers, timeout: 10000 })).data
    } catch (e) {
      // 1 reintento SOLO si fue timeout/red (no si fue 4xx/5xx de lógica)
      if (e.code === 'ECONNABORTED' || e.code === 'ETIMEDOUT' || !e.response) {
        return (await client.post(url, body, { headers, timeout: 10000 })).data
      }
      throw e
    }
  }

  async function search(query, limit = 20, continuation = null) {
    const cfg = await getConfig()

    const context = {
      client: {
        clientName: 'WEB',
        clientVersion: cfg.version,
        hl: 'es',
        gl: 'ES'
      }
    }

    const body = continuation
      ? { context, continuation }
      : { context, query, params: 'EgIQAQ==' }

    const data = await innertube(cfg, body)
    if (!data) throw new Error('Respuesta vacía de YouTube')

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

    return {
      query: query || null,
      total: results.length,
      results,
      continuation: extractContinuation(data)
    }
  }

  // ─── DEDUPE: si dos usuarios piden lo mismo al mismo tiempo, 1 solo va a YouTube ───
  const inflight = new Map()

  function dedupe(key, fn) {
    if (inflight.has(key)) return inflight.get(key)
    const p = fn().finally(() => inflight.delete(key))
    inflight.set(key, p)
    return p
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
      const data = await dedupe(cacheKey, () => search(keyword, lim, continuation))
      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: err.message || String(err) })
    }
  })
}