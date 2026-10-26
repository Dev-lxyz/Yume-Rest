/*
 * APKPure Detail (App info + download)
 * Base  : https://apkpure.net
 * Route : GET /download/apkpure
 *
 * Author original: xDonzCode
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const BASE = 'https://apkpure.net'

  const HEADERS = {
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'accept-language': 'en-US,en;q=0.9,id;q=0.8',
    'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'sec-fetch-dest': 'document',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'none',
    'upgrade-insecure-requests': '1'
  }

  const client = axios.create({
    timeout: 30000,
    headers: HEADERS,
    validateStatus: () => true,
    transformResponse: [v => v]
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

  async function fetchHtml(url) {
    const { data } = await client.get(url)
    return cheerio.load(String(data))
  }

  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  async function cmdDetail(slugOrUrl) {
    // Construir URL completa
    let url = slugOrUrl
    if (!/^https?:\/\//i.test(url)) {
      url = url.startsWith('/') ? BASE + url : `${BASE}/${url.replace(/^\/|\/$/g, '')}`
    }

    const $ = await fetchHtml(url)

    // ─── Info básica ───
    const title = $('h1').first().text().trim() ||
                  $('meta[property="og:title"]').attr('content') || null

    const description = $('meta[name="description"]').attr('content') ||
                        $('meta[property="og:description"]').attr('content') ||
                        $('.description').first().text().trim() || null

    const icon = $('meta[property="og:image"]').attr('content') ||
                 $('img.app-icon').first().attr('data-original') ||
                 $('img.app-icon').first().attr('src') || null

    const pkg = $('body').attr('data-dt-pkg') ||
                $('.detail').attr('data-dt-pkg') ||
                $('meta[name="package_name"]').attr('content') || null

    // ─── Info técnica ───
    const info = {}
    $('.detail-info li, .app-info li, .details-list li').each((_, el) => {
      const text = $(el).text().trim()
      const [k, ...v] = text.split(':')
      if (k && v.length) info[k.trim().toLowerCase()] = v.join(':').trim()
    })

    // ─── Versiones disponibles ───
    const versions = []
    $('.ver-item, .version-item').each((_, el) => {
      const $el = $(el)
      const vLink = $el.find('a').first().attr('href')
      const vText = $el.find('.name, .ver').first().text().trim() ||
                    $el.text().trim().slice(0, 40)
      const vSize = $el.find('.size').first().text().trim() || null

      if (vLink) {
        versions.push({
          version: vText || null,
          size: vSize,
          url: vLink.startsWith('http') ? vLink : BASE + vLink
        })
      }
    })

    // ─── Screenshots ───
    const screenshots = []
    $('.screenshot img, .screenshots img, .gallery img').each((_, el) => {
      const src = $(el).attr('data-original') || $(el).attr('src')
      if (src && !screenshots.includes(src)) screenshots.push(src)
    })

    // ─── Download URL (busca el botón principal) ───
    let downloadUrl = null

    // Buscar el botón de descarga principal
    const dlBtn = $('a.download-btn, a.btn-download, #download-link, .download-start').first()
    if (dlBtn.length) {
      const href = dlBtn.attr('href')
      if (href) downloadUrl = href.startsWith('http') ? href : BASE + href
    }

    // Fallback: agregar /download a la URL
    if (!downloadUrl) {
      downloadUrl = url.replace(/\/$/, '') + '/download'
    }

    // ─── Rating ───
    const rating = $('.rating, .stars, .score').first().text().trim() || null

    // ─── Más apps del mismo developer ───
    const moreApps = []
    $('.more-apps .apk-item, .developer-apps .apk-item').each((_, el) => {
      const $el = $(el)
      const name = $el.find('.title, .name').first().text().trim()
      const href = $el.attr('href') || $el.find('a').first().attr('href') || ''
      const img = $el.find('img')
      const appIcon = img.attr('data-original') || img.attr('src') || ''

      if (name && href) {
        moreApps.push({
          name,
          icon: appIcon,
          url: href.startsWith('http') ? href : BASE + href
        })
      }
    })

    return {
      title,
      url,
      package: pkg,
      icon,
      description,
      rating,
      info,
      versions: versions.slice(0, 20),
      screenshots: screenshots.slice(0, 10),
      download_url: downloadUrl,
      more_apps: moreApps.slice(0, 10)
    }
  }

  // ============================
  //  GET /download/apkpure
  // ============================
  app.get('/download/apkpure', async (req, res) => {
    try {
      const { url, slug, pkg } = req.query
      const input = url || slug || pkg

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url= o ?slug='
        })
      }

      const cacheKey = input
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await cmdDetail(input)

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