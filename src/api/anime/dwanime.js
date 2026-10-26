const axios = require('axios')
const cheerio = require('cheerio')

const BASE = 'https://dw-anime.net'

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'Referer': BASE + '/'
}

// 🎬 Detectar calidad
function guessQuality(label) {
  const l = (label || '').toLowerCase()
  if (l.includes('fhd') || l.includes('1080')) return 'FHD'
  if (l.includes('hdl') || l.includes('720')) return 'HDL'
  if (l.includes('hd')) return 'HD'
  if (l.includes('sd')) return 'SD'
  return null
}

// 🎯 Detalle completo (sin base64)
async function dwDetail(slugOrUrl) {
  const url = slugOrUrl.startsWith('http')
    ? slugOrUrl
    : `${BASE}/${slugOrUrl.replace(/^\/+/, '').replace(/\/$/, '')}/`

  const { data } = await axios.get(url, { headers: HEADERS, timeout: 15000 })
  const $ = cheerio.load(data)

  // 🏷️ Título
  const title =
    $('h1.featured-title').first().text().trim() ||
    ($('meta[property="og:title"]').attr('content') || '').replace(/\s*-\s*Dw-anime\s*$/i, '')

  // 🖼️ Poster
  const poster =
    $('img.featured-poster').attr('src') ||
    $('meta[property="og:image"]').attr('content') ||
    ''

  // 🖼️ Backdrop
  const backdrop = (() => {
    const style = $('.featured-hero').attr('style') || ''
    const m = style.match(/url\(["']?([^"')]+)["']?\)/)
    return m ? m[1] : null
  })()

  // 📝 Sinopsis
  const synopsis =
    $('.featured-synopsis-section .synopsis-text').first().text().trim() ||
    $('meta[name="description"]').attr('content') ||
    ''

  // ⭐ Rating / calidad
  const rating = parseFloat($('.featured-rating-badge').text().replace(/[^\d.]/g, '')) || null
  const qualityBadge = $('.featured-quality-badge').first().text().trim() || null

  // 🌐 Idiomas
  const languages = []
  $('.languages-list .language-badge').each((_, el) => {
    const lang = $(el).find('.lang-code').text().trim()
    const flag = $(el).find('img.lang-flag').attr('src')
    if (lang) languages.push({ language: lang, flag })
  })

  // 🎬 Trailer
  const trailer = $('button.featured-trailer-btn').first().attr('data-trailer-url') || null

  // 📌 Metadata
  const meta = {}
  $('.featured-content .wp-block-list li').each((_, li) => {
    const text = $(li).text().trim()
    const idx = text.indexOf(':')
    if (idx > 0 && idx < 40) {
      const key = text.slice(0, idx).trim().toLowerCase()
      const value = text.slice(idx + 1).trim()
      if (key && value) meta[key] = value
    }
  })

  // 📂 Géneros
  const genres = []
  $('.post-tags .tag-list a.tag-item').each((_, a) => {
    const name = $(a).text().trim()
    const href = $(a).attr('href') || ''
    if (name) genres.push({ name, url: href.startsWith('http') ? href : BASE + href })
  })

  // 📢 Avisos
  const notices = []
  $('.aviso').each((_, el) => {
    notices.push({
      type: ($(el).attr('class') || '').replace('aviso', '').trim() || 'default',
      text: $(el).text().trim()
    })
  })

  // 🔑 Contraseña
  const password = $('#pw').first().text().trim() || null

  // 📸 Screenshots
  const screenshots = []
  $('.galeria').each((_, el) => {
    const raw = $(el).attr('data-imgs')
    if (!raw) return
    try {
      const parsed = JSON.parse(raw)
      parsed.forEach(img => { if (img.full) screenshots.push(img.full) })
    } catch {}
  })

  // 🎞️ Capítulos (links crudos, sin decodificar)
  const chapters = []
  $('details.chapter-accordion').each((_, acc) => {
    const version = $(acc).find('summary').first().text().trim()

    $(acc).find('table.chapter-table tr').each((_, tr) => {
      const $tr = $(tr)
      const chapterLabel = $tr.find('td.chapter-td').text().trim()
      const $links = $tr.find('td.chapter-links')
      if (!chapterLabel) return

      let currentQuality = null
      const links = []

      $links.contents().each((_, node) => {
        if (node.type === 'tag' && node.name === 'strong') {
          currentQuality = $(node).text().replace(':', '').trim()
          return
        }
        if (node.type === 'tag' && node.name === 'a') {
          const $a = $(node)
          const label = $a.text().trim()
          const href = $a.attr('href') || ''
          const classes = ($a.attr('class') || '').split(/\s+/)
          const color = classes.find(c => c.startsWith('srv-'))?.replace('srv-', '') || null

          links.push({
            server: label,
            quality: currentQuality,
            quality_short: guessQuality(currentQuality || label),
            color,
            url: href
          })
        }
      })

      chapters.push({
        chapter: chapterLabel,
        version: version || null,
        links
      })
    })
  })

  const folders = chapters.filter(c => /carpeta/i.test(c.chapter))
  const episodes = chapters.filter(c => !/carpeta/i.test(c.chapter))

  // 📚 Relacionados
  const related = []
  $('.related-posts .post-item').each((_, el) => {
    const $el = $(el)
    const href = $el.find('.post-title a').attr('href') || ''
    const name = $el.find('.post-title a').text().trim()
    const img = $el.find('img.post-thumbnail').attr('src') || ''
    const relRating = $el.find('.tmdb-badge-rating').text().replace(/[^\d.]/g, '')
    if (name && href) {
      related.push({
        title: name,
        url: href.startsWith('http') ? href : BASE + href,
        poster: img,
        rating: relRating ? parseFloat(relRating) : null
      })
    }
  })

  // 🗓️ Fechas
  let publishedAt = null, modifiedAt = null
  try {
    const ldRaw = $('script[type="application/ld+json"]').first().html()
    const ld = JSON.parse(ldRaw)
    const article = (ld['@graph'] || []).find(x => x['@type'] === 'Article')
    publishedAt = article?.datePublished || null
    modifiedAt = article?.dateModified || null
  } catch {}

  return {
    title,
    slug: url.split('/').filter(Boolean).pop(),
    url,
    poster,
    backdrop,
    synopsis,
    rating,
    quality: qualityBadge,
    languages,
    trailer,
    meta,
    genres,
    notices,
    password,
    screenshots,
    published_at: publishedAt,
    modified_at: modifiedAt,
    total_episodes: episodes.length,
    episodes,
    folders,
    related
  }
}

// 🚀 ENDPOINTS
module.exports = function (app) {

  app.get('/anime/dwanime/detail', async (req, res) => {
    try {
      const { slug, url } = req.query
      const target = url || slug

      if (!target) {
        return res.status(400).json({ status: false, error: 'Falta ?slug= o ?url=' })
      }

      const result = await dwDetail(target)
      res.json({ status: true, result })

    } catch (e) {
      res.status(500).json({ status: false, error: e.message })
    }
  })

}