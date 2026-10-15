/*
 * Uptodown Downloader
 * Base  : https://uptodown.com
 * Routes: GET /search/uptodown
 *         GET /download/uptodown
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const BASE = 'https://en.uptodown.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    headers: { 'User-Agent': UA },
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5
  })

  // ─── Cache 10 min ───
  const cache = new Map()
  const CACHE_TTL = 10 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  // ═══════════════════════════════════════════
  //  BÚSQUEDA
  // ═══════════════════════════════════════════
  async function searchApps(query) {
    const url = `${BASE}/android/search/${encodeURIComponent(query)}`

    const res = await client.get(url)
    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const $ = cheerio.load(html)

    const results = []
    const seen = new Set()

    // Los resultados de búsqueda en Uptodown
    $('div[data-url]').each((_, el) => {
      const $el = $(el)
      const dataUrl = $el.attr('data-url')
      if (!dataUrl) return
      if (seen.has(dataUrl)) return
      seen.add(dataUrl)

      const $link = $el.find('a').first()
      const title = $link.text().trim() || $el.find('h3, .name').first().text().trim()
      if (!title) return

      const image = $el.find('img').first().attr('data-src') || $el.find('img').first().attr('src') || null

      results.push({
        title,
        slug: dataUrl.replace(/^\/|\/$/g, ''),
        url: dataUrl.startsWith('http') ? dataUrl : BASE + dataUrl,
        image,
        developer: $el.find('.author, .developer').first().text().trim() || null
      })
    })

    return results
  }

  // ═══════════════════════════════════════════
  //  DETALLE DE LA APP
  // ═══════════════════════════════════════════
  async function getAppDetail(slugOrUrl) {
    let url = slugOrUrl
    if (!/^https?:\/\//i.test(url)) {
      url = url.startsWith('/') ? BASE + url : `${BASE}/${url.replace(/^\/|\/$/g, '')}`
    }

    const res = await client.get(url)
    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const $ = cheerio.load(html)

    // Info básica
    const title = $('h1').first().text().trim() || $('meta[property="og:title"]').attr('content') || null
    const description = $('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content') || null
    const image = $('meta[property="og:image"]').attr('content') || null

    // Info técnica
    const info = {}
    $('.detail .info li, .app-info li').each((_, el) => {
      const text = $(el).text().trim()
      const [k, ...v] = text.split(':')
      if (k && v.length) info[k.trim().toLowerCase()] = v.join(':').trim()
    })

    // Datos de descarga
    const downloadInfo = {}
    $('.download-info li, .detail-download li').each((_, el) => {
      const text = $(el).text().trim()
      const [k, ...v] = text.split(':')
      if (k && v.length) downloadInfo[k.trim().toLowerCase()] = v.join(':').trim()
    })

    // Screenshots
    const screenshots = []
    $('.screenshots img, .gallery img').each((_, el) => {
      const src = $(el).attr('data-src') || $(el).attr('src')
      if (src && !screenshots.includes(src)) screenshots.push(src)
    })

    // Versiones disponibles
    const versions = []
    $('.versions li, .version-item').each((_, el) => {
      const $el = $(el)
      const vLink = $el.find('a').first().attr('href')
      const vText = $el.text().trim()
      if (vLink) {
        versions.push({
          version: vText || null,
          url: vLink.startsWith('http') ? vLink : BASE + vLink
        })
      }
    })

    // Buscar el enlace de descarga directa en el HTML
    let downloadUrl = null

    // Buscar en data-url
    const dlMatch = html.match(/data-url="([^"]*(?:dwn|download)[^"]*)"/i)
    if (dlMatch) downloadUrl = dlMatch[1]

    // Buscar en el botón de descarga
    if (!downloadUrl) {
      const btnMatch = html.match(/href="([^"]*(?:dwn\.uptodown|post-download|download)[^"]*)"/i)
      if (btnMatch) downloadUrl = btnMatch[1]
    }

    // Fallback: construir URL de descarga
    if (!downloadUrl) {
      const slug = url.replace(BASE, '').replace(/^\/|\/$/g, '')
      downloadUrl = `${BASE}/${slug}/download`
    }

    return {
      title,
      url,
      slug: url.replace(BASE, '').replace(/^\/|\/$/g, ''),
      description,
      image,
      screenshots: screenshots.slice(0, 10),
      info,
      download_info: downloadInfo,
      versions: versions.slice(0, 20),
      download_url: downloadUrl
    }
  }

  // ============================
  //  GET /search/uptodown
  // ============================
  app.get('/search/uptodown', async (req, res) => {
    try {
      const { q, query } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.json({ status: false, message: '❀ Falta parametro ?q=' })
      }

      const cacheKey = `search::${keyword.toLowerCase().trim()}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const results = await searchApps(keyword)

      const data = { query: keyword, total: results.length, results }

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
  //  GET /download/uptodown
  // ============================
  app.get('/download/uptodown', async (req, res) => {
    try {
      const { url, slug } = req.query
      const input = url || slug

      if (!input) {
        return res.json({ status: false, message: '❀ Falta parametro ?url= o ?slug=' })
      }

      const cacheKey = `detail::${input}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await getAppDetail(input)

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