/*
 * Downr.org Downloader (v2)
 * Base  : https://downr.org
 * Route : GET /download/downr-v2
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const BASE = 'https://downr.org'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: () => true,
    maxRedirects: 5,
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

  // ─── Obtener cookie de sesión ───
  async function getSession() {
    const res = await client.get(`${BASE}/.netlify/functions/analytics`, {
      headers: {
        'User-Agent': UA,
        'Referer': `${BASE}/`
      }
    })

    const raw = res.headers['set-cookie'] || []
    const arr = Array.isArray(raw) ? raw : [raw]
    return arr
      .filter(Boolean)
      .map(c => String(c).split(';')[0])
      .join('; ')
  }

  // ─── Convertir URL ───
  async function convert(url, cookie) {
    return client.post(
      `${BASE}/.netlify/functions/bbc`,
      { url },
      {
        headers: {
          'Content-Type': 'application/json',
          'Origin': BASE,
          'Referer': `${BASE}/`,
          'User-Agent': UA,
          ...(cookie ? { 'Cookie': cookie } : {})
        }
      }
    )
  }

  // ─── Flujo principal ───
  async function fetchDownr(url) {
    let cookie = await getSession()
    let res = await convert(url, cookie)

    // Retry si 403
    if (res.status === 403) {
      cookie = await getSession()
      res = await convert(url, cookie)
    }

    if (res.status === 429) throw new Error('Demasiadas requests, intenta más tarde')
    if (res.status >= 400) throw new Error(`HTTP ${res.status}`)

    const json = safeJson(res.data)
    if (!json) throw new Error('Respuesta no JSON: ' + String(res.data).slice(0, 200))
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
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!/^https?:\/\//i.test(url)) {
        return res.json({
          status: false,
          message: '❀ URL inválida'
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
      const json = await fetchDownr(url)

      // Normalizar la respuesta (igual que el JSON original pero más limpio)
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
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}