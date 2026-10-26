const axios = require('axios')
const cheerio = require('cheerio')

const BASE = 'https://apkpure.net'
const DL_BASE = 'https://d.apkpure.net'

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 11)',
  'Referer': BASE
}

// 🔹 extraer package
function extractPkg(href) {
  const m = href?.match(/\/((?:com|org|net|io|co)\.[a-z0-9.]+)(?:\/|$)/i)
  return m ? m[1] : ''
}

// 🔍 SEARCH (solo 1 resultado, optimizado)
async function apkSearch(query) {
  const { data } = await axios.get(`${BASE}/search?q=${encodeURIComponent(query)}`, {
    headers: HEADERS,
    timeout: 10000
  })

  const $ = cheerio.load(data)
  const el = $('.search-brand-container').first()

  if (!el.length) throw new Error('No resultados')

  const name = el.find('a.top').text().trim()
  const dev = el.find('a.developer').text().trim()
  const appHref = el.find('a.top').attr('href') || ''
  const pkg = extractPkg(appHref)

  if (!name || !pkg) throw new Error('Resultado inválido')

  const img = el.find('img.app-icon-img')
  const icon =
    img.attr('data-original') ||
    img.attr('src') ||
    img.attr('data-src') ||
    ''

  // 🔥 SIZE directo del search (sin request extra)
  const size =
    el.find('.size').text().trim() ||
    el.find('.additional-info').text().match(/[\d.]+\s?(MB|GB)/i)?.[0] ||
    'Unknown'

  return {
    name,
    developer: dev,
    package: pkg,
    size,
    icon,
    page: appHref.startsWith('http') ? appHref : BASE + appHref,
    apk_url: `${DL_BASE}/b/APK/${pkg}?version=latest`,
    xapk_url: `${DL_BASE}/b/XAPK/${pkg}?version=latest`
  }
}

// 🚀 ENDPOINT
module.exports = function (app) {

  app.get('/search/apkpure', async (req, res) => {
    try {
      const { q } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          error: 'Falta query ?q='
        })
      }

      const result = await apkSearch(q)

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