const axios = require('axios')
const cheerio = require('cheerio')

const BASE = 'https://dw-anime.net'

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'Referer': BASE + '/'
}

// 🎬 Detectar idioma / calidad / episodios desde el título
function parseTitle(title) {
  const audio = []
  if (/audio\s*latino/i.test(title)) audio.push('Latino')
  if (/castellano/i.test(title)) audio.push('Castellano')
  if (/sub\s*espa[ñn]ol/i.test(title)) audio.push('Sub Español')
  if (!audio.length) audio.push('Desconocido')

  const quality = []
  if (/FHD/i.test(title)) quality.push('FHD')
  if (/\bHD\b/.test(title)) quality.push('HD')
  if (/HDL/i.test(title)) quality.push('HDL')
  if (/HDTV/i.test(title)) quality.push('HDTV')

  const eps = title.match(/\[(\d+)-(\d+)\]/) || []
  const servers = title.match(/\[([^\]]*(?:Mega|Mediafire|Drive|Zippy|1fichier)[^\]]*)\]/i)

  return {
    audio,
    quality: [...new Set(quality)],
    episodes: eps.length ? { from: parseInt(eps[1]), to: parseInt(eps[2]) } : null,
    servers: servers
      ? servers[1].split('-').map(s => s.trim()).filter(Boolean)
      : []
  }
}

// 🔍 Búsqueda en DW-Anime
async function dwSearch(query, limit = 10) {
  const { data } = await axios.get(`${BASE}/?s=${encodeURIComponent(query)}`, {
    headers: HEADERS,
    timeout: 15000
  })

  const $ = cheerio.load(data)
  const results = []

  // 📊 Info del header (opcional)
  const found = $('.search-results-header p').text().match(/(\d+)/)
  const totalFound = found ? parseInt(found[1]) : null

  $('.search-results-grid .post-item').each((_, el) => {
    if (results.length >= limit) return false

    const $el = $(el)
    const $link = $el.find('.post-title a').first()
    const href = $link.attr('href') || ''
    const title = $link.text().trim()

    const img = $el.find('img.post-thumbnail')
    const poster =
      img.attr('src') ||
      img.attr('data-src') ||
      ''

    // 📌 Categorías y tags desde las clases del <article>
    const classes = ($el.attr('class') || '').split(/\s+/)
    const categories = classes
      .filter(c => c.startsWith('category-'))
      .map(c => c.replace('category-', '').replace(/-/g, ' '))
    const tags = classes
      .filter(c => c.startsWith('tag-'))
      .map(c => c.replace('tag-', '').replace(/-/g, ' '))

    // 🔎 Extras desde el título
    const meta = parseTitle(title)

    if (!title || !href) return

    results.push({
      title,
      url: href.startsWith('http') ? href : BASE + href,
      slug: href.split('/').filter(Boolean).pop() || '',
      poster,
      categories,
      tags,
      ...meta
    })
  })

  if (!results.length) throw new Error('No resultados')

  return { totalFound, results }
}

// 🎬 Detalle de un anime (capítulos / servidores)
async function dwDetail(slugOrUrl) {
  const url = slugOrUrl.startsWith('http')
    ? slugOrUrl
    : `${BASE}/${slugOrUrl.replace(/^\/+/, '')}/`

  const { data } = await axios.get(url, { headers: HEADERS, timeout: 15000 })
  const $ = cheerio.load(data)

  // 📝 Título
  const title =
    $('h1.entry-title, h1.post-title, article h1').first().text().trim() ||
    $('meta[property="og:title"]').attr('content') ||
    ''

  // 🖼️ Poster
  const poster =
    $('meta[property="og:image"]').attr('content') ||
    $('.post-thumbnail img, .entry-content img').first().attr('src') ||
    ''

  // 📄 Sinopsis
  const synopsis =
    $('.entry-content p').first().text().trim() ||
    $('meta[name="description"]').attr('content') ||
    ''

  // 📚 Capítulos (dentro de acordeones / tablas)
  const chapters = []
  $('.chapter-accordion, details').each((_, acc) => {
    const groupTitle = $(acc).find('summary').text().trim()

    $(acc).find('tr, .chapter-row').each((_, row) => {
      const $row = $(row)
      const chapName = $row.find('.chapter-td, .chapter-name').text().trim()

      // 🔗 Links de servidores
      const links = []
      $row.find('a.srv, a[href]').each((_, a) => {
        const href = $(a).attr('href')
        const label = $(a).text().trim()
        if (href && label && !href.startsWith('#')) {
          links.push({
            server: label,
            url: href.startsWith('http') ? href : BASE + href
          })
        }
      })

      if (chapName || links.length) {
        chapters.push({
          group: groupTitle || null,
          chapter: chapName || null,
          links
        })
      }
    })
  })

  // 🖼️ Galería de screenshots
  const gallery = []
  $('.galeria img, .gallery img').each((_, img) => {
    const src = $(img).attr('data-full') || $(img).attr('src')
    if (src) gallery.push(src)
  })

  return {
    title,
    slug: url.split('/').filter(Boolean).pop(),
    url,
    poster,
    synopsis: synopsis.slice(0, 800),
    chapters,
    gallery
  }
}

// 🚀 ENDPOINTS
module.exports = function (app) {

  // 🔍 /anime/search/dwanime?q=solo+leveling&limit=10
  app.get('/anime/search/dwanime', async (req, res) => {
    try {
      const { q, limit = 10 } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          error: 'Falta query ?q='
        })
      }

      const { totalFound, results } = await dwSearch(q, parseInt(limit))

      res.json({
        status: true,
        query: q,
        total_found: totalFound,
        total: results.length,
        result: results
      })

    } catch (e) {
      res.status(500).json({ status: false, error: e.message })
    }
  })

  // 🎬 /anime/dwanime/detail?slug=solo-leveling
  app.get('/anime/dwanime/detail', async (req, res) => {
    try {
      const { slug, url } = req.query
      const target = url || slug

      if (!target) {
        return res.status(400).json({
          status: false,
          error: 'Falta ?slug= o ?url='
        })
      }

      const result = await dwDetail(target)

      res.json({ status: true, result })

    } catch (e) {
      res.status(500).json({ status: false, error: e.message })
    }
  })

}