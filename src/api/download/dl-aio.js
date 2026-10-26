/*
 * All-in-One Downloader (videodownloadertools.com)
 * Base  : https://www.videodownloadertools.com
 * Route : GET /download/aio-v3
 *
 * Source : https://whatsapp.com/channel/0029VbDWBmtA89MamPba8q3f
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const FormData = require('form-data')

  const BASE = 'https://www.videodownloadertools.com'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    baseURL: BASE,
    timeout: 60000,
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

  // ═══════════════════════════════════════════
  //  SCRAPER
  // ═══════════════════════════════════════════
  async function fetchDownload(url) {
    // 1. Obtener cookies de la home
    const page = await client.get('/', {
      headers: {
        'user-agent': UA,
        'accept': '*/*'
      }
    })

    let cookies = []
    if (page.headers['set-cookie']) {
      cookies = page.headers['set-cookie'].map(c => String(c).split(';')[0])
    }

    // 2. POST al fetch_api
    const form = new FormData()
    form.append('url', url)

    const res = await client.post('/fetch_api.php', form, {
      headers: {
        ...form.getHeaders(),
        'origin': BASE,
        'referer': `${BASE}/`,
        'cookie': cookies.join('; ')
      }
    })

    if (res.status >= 400) {
      throw new Error(`HTTP ${res.status}: ${String(res.data).slice(0, 200)}`)
    }

    // La API puede devolver JSON o string
    const json = safeJson(res.data)
    if (json) return json

    // Si no es JSON, devolver el string tal cual
    return { raw: String(res.data) }
  }

  // ============================
  //  GET /download/aio-v3
  // ============================
  app.get('/download/aio', async (req, res) => {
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
      const data = await fetchDownload(url)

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