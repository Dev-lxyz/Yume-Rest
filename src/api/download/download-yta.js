/*
 * YouTube Downloader (convertytmp3.org)
 * Routes: GET /download/ytmp3-v2
 *         GET /download/ytmp4-v2
 *
 * Author original: alfidev
 * Channel: https://www.whatsapp.com/channel/0029VbCOLKRKrWQtIO1vzN0E
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const SITE = 'https://convertytmp3.org'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  const SLEEP = ms => new Promise(r => setTimeout(r, ms))

  function hdr(extra = {}) {
    return {
      'User-Agent': UA,
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
      'Origin': SITE,
      'Referer': SITE + '/',
      ...extra
    }
  }

  async function get(url, { headers = hdr(), json = true, timeout = 60000 } = {}) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeout)

    try {
      const res = await fetch(url, {
        headers,
        redirect: 'follow',
        signal: controller.signal
      })

      const body = json
        ? await res.json().catch(() => null)
        : await res.text()

      return { status: res.status, body, headers: res.headers }
    } finally {
      clearTimeout(timer)
    }
  }

  // ─── Cache del sitio (apiKey + endpoints) 30 min ───
  let siteCache = { apiKey: null, endpoint: null, fallback: null, at: 0 }
  const SITE_CACHE_TTL = 30 * 60 * 1000

  // ─── Cache de descargas 5 min ───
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

  // ═══════════════════════════════════════════
  //  1. Homepage: apiKey + path JS bundle
  // ═══════════════════════════════════════════
  async function scrapeHome() {
    const { status, body } = await get(SITE, { json: false })
    if (status !== 200 || typeof body !== 'string') throw new Error(`homepage HTTP ${status}`)

    const key = body.match(/var\s+apiKey\s*=\s*'([^']+)'/)?.[1]
    const jsPath = body.match(/<script[^>]+src="(\/js\/[^"]+\.js)"/)?.[1]

    if (!key) throw new Error('apiKey no encontrada en homepage')
    if (!jsPath) throw new Error('path JS bundle no encontrado')

    return { apiKey: key, jsPath }
  }

  // ═══════════════════════════════════════════
  //  2. JS bundle: endpoints (atob)
  // ═══════════════════════════════════════════
  async function scrapeEndpoints(jsPath) {
    const { status, body } = await get(SITE + jsPath, { json: false })
    if (status !== 200 || typeof body !== 'string') throw new Error(`JS bundle HTTP ${status}`)

    const atobs = [...body.matchAll(/atob\("([A-Za-z0-9+/=]+)"\)/g)].map(m => m[1])

    const decoded = atobs.map(s => {
      try { return Buffer.from(s, 'base64').toString('utf8') } catch { return '' }
    })

    const endpoint = decoded.find(s => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(s))
    const fallback = decoded.find(s => s.startsWith('https://') && s.includes('workers.dev'))

    if (!endpoint) throw new Error('endpoint no encontrado en JS bundle')

    return { endpoint, fallback: fallback || null }
  }

  // ═══════════════════════════════════════════
  //  Obtener config del sitio (con cache)
  // ═══════════════════════════════════════════
  async function getSiteConfig(force = false) {
    if (!force && siteCache.apiKey && Date.now() - siteCache.at < SITE_CACHE_TTL) {
      return siteCache
    }

    const home = await scrapeHome()
    const { endpoint, fallback } = await scrapeEndpoints(home.jsPath)

    siteCache = {
      apiKey: home.apiKey,
      endpoint,
      fallback,
      at: Date.now()
    }

    return siteCache
  }

  // ═══════════════════════════════════════════
  //  3. auth → init
  // ═══════════════════════════════════════════
  async function authInit(apiKey, endpoint) {
    const ts = Date.now()

    const auth = await get(`https://epsilon.${endpoint}/api/v1/auth?api_key=${apiKey}&_=${ts}`)
    if (auth.status === 403) throw new Error('auth HTTP 403 — IP bloqueada')
    if (!auth.body || auth.body.error > 0 || !auth.body.key) {
      throw new Error('auth falló: ' + JSON.stringify(auth.body).slice(0, 200))
    }

    const init = await get(`https://epsilon.${endpoint}/api/v1/init?_=${Date.now()}`, {
      headers: hdr({ Authorization: `Bearer ${auth.body.key}` })
    })

    if (!init.body || init.body.error > 0 || !init.body.convertURL) {
      throw new Error('init falló: ' + JSON.stringify(init.body).slice(0, 200))
    }

    return init.body.convertURL
  }

  // ═══════════════════════════════════════════
  //  4. convert (siguiendo redirects)
  // ═══════════════════════════════════════════
  async function convert(convertURL, id, format) {
    let url = `${convertURL}&v=${id}&f=${format}&_=${Date.now()}`

    for (let n = 0; n < 5; n++) {
      const { status, body } = await get(url)
      if (status === 429) throw new Error('HTTP 429 — rate limited')
      if (!body || body.error > 0) throw new Error('convert falló: ' + JSON.stringify(body).slice(0, 200))

      if (body.redirect && body.redirectURL) {
        url = `${body.redirectURL}&v=${id}&f=${format}&_=${Date.now()}`
        continue
      }
      return body
    }

    throw new Error('convert demasiados redirects')
  }

  // ═══════════════════════════════════════════
  //  5. poll progress
  // ═══════════════════════════════════════════
  async function pollProgress(progressURL) {
    for (let n = 0; n < 100; n++) {
      const { status, body } = await get(`${progressURL}&_=${Date.now()}`)
      if (status === 429) throw new Error('HTTP 429 — rate limited')
      if (!body || body.error > 0) throw new Error('progress falló: ' + JSON.stringify(body).slice(0, 200))

      if (body.progress >= 3 || !body.progress) return body.title || ''
      await SLEEP(3000)
    }

    throw new Error('progress timeout (5 min)')
  }

  // ═══════════════════════════════════════════
  //  6. fallback (workers.dev)
  // ═══════════════════════════════════════════
  async function viaFallback(fallback, apiKey, id, format) {
    const url = `${fallback}&k=${apiKey}&v=${id}&f=${format}&_=${Date.now()}`
    const { status, body } = await get(url)

    if (status !== 200 || !body) throw new Error(`fallback HTTP ${status}`)
    if (body.error > 0) throw new Error(`fallback error ${body.error}`)

    return body
  }

  // ═══════════════════════════════════════════
  //  VIDEO ID
  // ═══════════════════════════════════════════
  function videoId(url) {
    const m = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|live\/|shorts\/)|[?&]v=)([A-Za-z0-9_-]{11})/.exec(url)
    if (m) return m[1]
    if (/^[A-Za-z0-9_-]{11}$/.test(url)) return url
    throw new Error('link de YouTube no reconocido')
  }

  // ═══════════════════════════════════════════
  //  FLUJO PRINCIPAL
  // ═══════════════════════════════════════════
  async function ytmp3(link, format = 'mp3', fast = false) {
    if (!/^(mp3|mp4)$/.test(format)) throw new Error('format debe ser mp3 o mp4')

    const id = videoId(link)
    const config = await getSiteConfig()

    let result

    try {
      const convertURL = await authInit(config.apiKey, config.endpoint)
      result = await convert(convertURL, id, format)

      if (result.progressURL && !fast) {
        const title = await pollProgress(result.progressURL)
        result.title = result.title || title
      }
    } catch (e) {
      if (!config.fallback) throw e

      result = await viaFallback(config.fallback, config.apiKey, id, format)

      if (result.progressURL && !fast) {
        const title = await pollProgress(result.progressURL)
        result.title = result.title || title
      }
    }

    if (!result.downloadURL) throw new Error('downloadURL no encontrado')

    const download = `${result.downloadURL}&v=${id}&f=${format}&r=new.convertytmp3.org`

    return {
      title: result.title || '',
      id,
      format,
      download
    }
  }

  // ═══════════════════════════════════════════
  //  HANDLER REUTILIZABLE
  // ═══════════════════════════════════════════
  function createHandler(format) {
    return async (req, res) => {
      try {
        const { url, fast } = req.query

        if (!url) {
          return res.json({
            status: false,
            message: '❀ Falta parametro ?url='
          })
        }

        const useFast = String(fast) === '1'
        const cacheKey = `${format}::${url}::${useFast}`

        const cached = getCache(cacheKey)
        if (cached) {
          return res.json({ status: true, cached: true, data: cached })
        }

        const started = Date.now()
        const data = await ytmp3(url, format, useFast)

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
    }
  }

  // ============================
  //  GET /download/ytmp3-v2
  // ============================
  app.get('/download/yta', createHandler('mp3'))

  // ============================
  //  GET /download/ytmp4-v2
  // ============================
  app.get('/download/ytmp4-v2', createHandler('mp4'))

}