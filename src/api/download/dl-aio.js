/*
 * Downr.org Downloader (v3 - Cloudflare fix)
 * Base  : https://downr.org
 * Route : GET /download/downr-v2
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const { wrapper } = require('axios-cookiejar-support')
  const { CookieJar } = require('tough-cookie')

  const BASE = 'https://downr.org'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36'

  // 🍪 Cookie jar compartido (acumula cookies de TODAS las requests)
  const jar = new CookieJar()
  const client = wrapper(axios.create({
    jar,
    withCredentials: true,
    timeout: 30000,
    validateStatus: () => true,
    maxRedirects: 5,
    transformResponse: [v => v]
  }))

  // ─── Headers base (como navegador real) ───
  const HTML_HEADERS = {
    'User-Agent': UA,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    'Accept-Encoding': 'gzip, deflate, br',
    'sec-ch-ua': '"Chromium";v="133", "Not(A:Brand";v="24"',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1'
  }

  const AJAX_HEADERS = {
    'User-Agent': UA,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    'Content-Type': 'application/json',
    'Origin': BASE,
    'Referer': `${BASE}/`,
    'sec-ch-ua': '"Chromium";v="133", "Not(A:Brand";v="24"',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
    'X-Requested-With': 'XMLHttpRequest'
  }

  // ─── Cache resultados 5 min ───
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

  // ─── Sesión: se calienta con homepage + analytics ───
  let sessionWarmAt = 0
  const SESSION_TTL = 8 * 60 * 1000

  async function warmSession(force = false) {
    if (!force && sessionWarmAt && (Date.now() - sessionWarmAt) < SESSION_TTL) return

    // 1. Homepage — Cloudflare setea cf_bm, _ga, session base
    await client.get(`${BASE}/`, { headers: HTML_HEADERS }).catch(() => {})

    // 2. Analytics — la función Netlify puede setear cookies extra
    await client.get(`${BASE}/.netlify/functions/analytics`, {
      headers: { ...AJAX_HEADERS, 'Accept': 'application/json, text/plain, */*' }
    }).catch(() => {})

    sessionWarmAt = Date.now()
  }

  // ─── Convertir URL ───
  async function convert(url) {
    // Verificar qué cookies tenemos (útil para debug)
    const cookies = await jar.getCookieString(BASE).catch(() => '')

    const res = await client.post(
      `${BASE}/.netlify/functions/bbc`,
      { url },
      { headers: { ...AJAX_HEADERS, ...(cookies ? { 'Cookie': cookies } : {}) } }
    )
    return { res, cookies }
  }

  // ─── Detectar challenge Cloudflare ───
  function isCloudflareChallenge(res) {
    if (res.status !== 403 && res.status !== 503) return false
    const body = typeof res.data === 'string' ? res.data : ''
    const headers = res.headers || {}
    return (
      body.includes('Just a moment') ||
      body.includes('cf-browser-verification') ||
      body.includes('challenge-platform') ||
      !!headers['cf-mitigated']
    )
  }

  // ─── Flujo principal ───
  async function fetchDownr(url) {
    await warmSession()
    let { res, cookies } = await convert(url)

    // 🔁 Retry con sesión forzada si 403 / 401
    if (res.status === 403 || res.status === 401) {
      await warmSession(true)
      ;({ res, cookies } = await convert(url))
    }

    // 🛡️ Detectar challenge de Cloudflare
    if (isCloudflareChallenge(res)) {
      const cfRay = res.headers['cf-ray'] || 'unknown'
      throw new Error(`Cloudflare bloqueó la request (cf-ray: ${cfRay}). Intenta de nuevo en unos minutos.`)
    }

    if (res.status === 429) throw new Error('Demasiadas requests, intenta más tarde')
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`)

    // Parsear JSON
    let json
    if (typeof res.data === 'string') {
      try { json = JSON.parse(res.data) } catch {
        throw new Error('Respuesta no JSON: ' + res.data.slice(0, 200))
      }
    } else {
      json = res.data
    }

    if (!json) throw new Error('Respuesta vacía')
    if (json.error) throw new Error(json.error)

    return json
  }

  // ============================
  //  GET /download/downr-v2
  // ============================
  app.get('/download/downr-v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      if (!/^https?:\/\//i.test(url)) {
        return res.json({ status: false, message: '❀ URL inválida' })
      }

      const cached = getCache(url)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const json = await fetchDownr(url)

      const data = {
        source: json.source || null,
        title: json.title || null,
        thumbnail: json.thumbnail || null,
        url: json.url || url,
        medias: (json.medias || []).map(m => ({
          type: m.type || null,
          quality: m.quality || null,
          extension: m.extension || null,
          is_audio: m.is_audio ?? null,
          url: m.url
        }))
      }

      setCache(url, data)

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

  // 🔥 Precalentar sesión al arrancar (opcional, pero útil)
  warmSession().catch(() => {})
}