const axios = require('axios')
const cheerio = require('cheerio')

const BASE = 'https://apkpure.net'
const DL_BASE = 'https://d.apkpure.net'

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 11)',
  'Referer': BASE
}

// 🔹 Extraer package desde URL o slug
function extractPkg(input) {
  if (!input) return ''
  const m = input.match(/\/((?:com|org|net|io|co)\.[a-z0-9._]+)(?:\/|$|\?)/i)
  return m ? m[1] : ''
}

// 🚀 Descarga / detalle desde slug o package
async function apkDownload(slugOrPkg) {
  // Si solo viene el package (ej: com.whatsapp), armamos la URL de búsqueda
  // Si viene slug completo (ej: whatsapp-android/com.whatsapp), usamos directo
  let url

  if (slugOrPkg.startsWith('http')) {
    url = slugOrPkg
  } else if (slugOrPkg.includes('/')) {
    url = `${BASE}/${slugOrPkg.replace(/^\/+/, '')}`
  } else {
    // Solo package → primero buscamos el slug real
    const { data: searchHtml } = await axios.get(
      `${BASE}/search?q=${encodeURIComponent(slugOrPkg)}`,
      { headers: HEADERS, timeout: 10000 }
    )
    const $$ = cheerio.load(searchHtml)
    const href =
      $$('.search-brand-container a.top').attr('href') ||
      $$('.apk-list .apk-item').first().attr('href') ||
      ''
    if (!href) throw new Error('App no encontrada')
    url = href.startsWith('http') ? href : BASE + href
  }

  // 📥 Fetch de la página de detalle
  const { data } = await axios.get(url, { headers: HEADERS, timeout: 15000 })
  const $ = cheerio.load(data)

  // 🎯 Datos desde JSON-LD (más confiable que el HTML)
  let ld = {}
  try {
    const raw = $('script[type="application/ld+json"]').last().html()
    const parsed = JSON.parse(raw)
    ld = Array.isArray(parsed)
      ? parsed.find(x => x['@type'] === 'MobileApplication') || {}
      : parsed
  } catch {}

  // 📦 Datos generales
  const packageName =
    $('.details_sdk_box .ver-item, .details_sdk_box')
      .text()
      .match(/(?:com|org|net|io|co)\.[a-z0-9._]+/i)?.[0] ||
    extractPkg(url)

  const name =
    $('h1.dt-appName').text().trim() ||
    $('h1').first().text().trim() ||
    ld.name ||
    ''

  const developer =
    $('p.dt-developer a, .dt-developer').first().text().trim() ||
    ld.publisher?.name ||
    ''

  const icon =
    $('.apk_icon img, .icon img').first().attr('src') ||
    $('link[rel="preload"][as="image"]').attr('href') ||
    ''

  const version =
    $('.version').first().text().replace(/[^\d.]/g, '') ||
    ld.version ||
    ''

  const size =
    $('.dt-fileSize, .file-size').first().text().trim() ||
    (ld.fileSize ? ld.fileSize : '') ||
    'Unknown'

  const updated =
    $('.dt-updated, .update-date').first().text().trim() ||
    ld.datePublished ||
    ''

  const androidReq =
    $('.dt-androidReq, .android-required').first().text().trim() ||
    ld.operatingSystem ||
    ''

  // ⭐ Rating
  const rating =
    ld.aggregateRating?.ratingValue ||
    $('.rating-num, .average-rating').first().text().trim() ||
    null

  const ratingCount =
    ld.aggregateRating?.ratingCount ||
    $('.rating-count').first().text().trim() ||
    null

  // 👇 Descargas
  const downloads =
    ld.interactionStatistic?.userInteractionCount ||
    $('.dt-downloads .num, .download-count').first().text().trim() ||
    null

  // 🖼️ Screenshots
  const screenshots = (ld.screenshot || [])
    .map(s => s.url)
    .filter(Boolean)

  // 🏷️ Categoría
  const category =
    $('.dt-cate a, .category a').first().text().trim() ||
    ld.applicationCategory ||
    ''

  // 📝 Descripción
  const description =
    $('.translate-content, .description').first().text().trim() ||
    ld.description ||
    ''

  // 🔗 Links de descarga
  const apk_url = `${DL_BASE}/b/APK/${packageName}?version=latest`
  const xapk_url = `${DL_BASE}/b/XAPK/${packageName}?version=latest`

  return {
    name,
    package: packageName,
    developer,
    version,
    size,
    rating: rating ? parseFloat(rating) : null,
    rating_count: ratingCount ? parseInt(String(ratingCount).replace(/\D/g, '')) : null,
    downloads: downloads ? parseInt(String(downloads).replace(/\D/g, '')) : null,
    updated,
    android: androidReq,
    category,
    icon,
    screenshots,
    description: description.slice(0, 500),
    page: url,
    apk_url,
    xapk_url
  }
}

// 🚀 ENDPOINT
module.exports = function (app) {

  // GET /download/apkpure?slug=whatsapp-android/com.whatsapp
  // GET /download/apkpure?package=com.whatsapp
  // GET /download/apkpure?url=https://apkpure.net/...
  app.get('/download/apkpure', async (req, res) => {
    try {
      const { slug, package: pkg, url } = req.query
      const query = url || slug || pkg

      if (!query) {
        return res.status(400).json({
          status: false,
          error: 'Falta ?slug= o ?package= o ?url='
        })
      }

      const result = await apkDownload(query)

      res.json({
        status: true,
        result
      })

    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })

}