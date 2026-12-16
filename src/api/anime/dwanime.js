import axios from 'axios'
import * as cheerio from 'cheerio'

const BASE = 'https://dw-anime.net'

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Linux; Android 11) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'Referer': BASE + '/'
}

function guessQuality(label) {
  const l = (label || '').toLowerCase()
  if (l.includes('fhd') || l.includes('1080')) return 'FHD'
  if (l.includes('hdl') || l.includes('720')) return 'HDL'
  if (l.includes('hd')) return 'HD'
  if (l.includes('sd')) return 'SD'
  return null
}

function absolute(u) {
  if (!u) return null
  try {
    return new URL(u, BASE).href
  } catch {
    return null
  }
}

function clean(t) {
  return String(t || '').replace(/\s+/g, ' ').trim()
}

async function dwSearch(query, page = 1) {
  const url = `${BASE}/page/${page}/?s=${encodeURIComponent(query)}`
  const { data } = await axios.get(url, { headers: HEADERS, timeout: 15000 })
  const $ = cheerio.load(data)

  const results = []
  const seen = new Set()

  $('article, .post-item, .result-item, .search-item').each((_, el) => {
    const $el = $(el)
    const a = $el.find('a[href]').first()
    const href = a.attr('href')
    const link = absolute(href)
    if (!link || seen.has(link)) return

    const title = clean(
      $el.find('.post-title, .entry-title, h2, h3').first().text() ||
      $el.find('img').first().attr('alt') ||
      a.attr('title')
    )
    if (!title) return

    const image = absolute(
      $el.find('img.post-thumbnail, img').first().attr('data-src') ||
      $el.find('img.post-thumbnail, img').first().attr('src')
    )

    const ratingRaw = $el.find('.tmdb-badge-rating, .rating').first().text().replace(/[^\d.]/g, '')
    const type = clean($el.find('.type, .badge-type').first().text()) || null

    seen.add(link)
    results.push({
      title,
      url: link,
      slug: link.split('/').filter(Boolean).pop(),
      poster: image,
      rating: ratingRaw ? parseFloat(ratingRaw) : null,
      type
    })
  })

  let totalPages = 1
  const pag = $('.pagination a, .page-numbers a').map((_, a) => {
    const n = parseInt($(a).text())
    return isNaN(n) ? 0 : n
  }).get()
  if (pag.length) totalPages = Math.max(...pag)

  return {
    query,
    page,
    totalPages,
    total: results.length,
    results
  }
}

async function dwDetail(slugOrUrl) {
  const url = slugOrUrl.startsWith('http')
    ? slugOrUrl
    : `${BASE}/${slugOrUrl.replace(/^\/+/, '').replace(/\/$/, '')}/`

  const { data } = await axios.get(url, { headers: HEADERS, timeout: 15000 })
  const $ = cheerio.load(data)

  const title =
    $('h1.featured-title').first().text().trim() ||
    ($('meta[property="og:title"]').attr('content') || '').replace(/\s*-\s*Dw-anime\s*$/i, '')

  const poster =
    $('img.featured-poster').attr('src') ||
    $('meta[property="og:image"]').attr('content') ||
    ''

  const backdrop = (() => {
    const style = $('.featured-hero').attr('style') || ''
    const m = style.match(/url\(["']?([^"')]+)["']?\)/)
    return m ? m[1] : null
  })()

  const synopsis =
    $('.featured-synopsis-section .synopsis-text').first().text().trim() ||
    $('meta[name="description"]').attr('content') ||
    ''

  const rating = parseFloat($('.featured-rating-badge').text().replace(/[^\d.]/g, '')) || null
  const qualityBadge = $('.featured-quality-badge').first().text().trim() || null

  const languages = []
  $('.languages-list .language-badge').each((_, el) => {
    const lang = $(el).find('.lang-code').text().trim()
    const flag = $(el).find('img.lang-flag').attr('src')
    if (lang) languages.push({ language: lang, flag })
  })

  const trailer = $('button.featured-trailer-btn').first().attr('data-trailer-url') || null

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

  const genres = []
  $('.post-tags .tag-list a.tag-item').each((_, a) => {
    const name = $(a).text().trim()
    const href = $(a).attr('href') || ''
    if (name) genres.push({ name, url: href.startsWith('http') ? href : BASE + href })
  })

  const notices = []
  $('.aviso').each((_, el) => {
    notices.push({
      type: ($(el).attr('class') || '').replace('aviso', '').trim() || 'default',
      text: $(el).text().trim()
    })
  })

  const password = $('#pw').first().text().trim() || null

  const screenshots = []
  $('.galeria').each((_, el) => {
    const raw = $(el).attr('data-imgs')
    if (!raw) return
    try {
      const parsed = JSON.parse(raw)
      parsed.forEach(img => { if (img.full) screenshots.push(img.full) })
    } catch {}
  })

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

function flattenDownloads(detail) {
  const out = []

  for (const ep of (detail.episodes || [])) {
    const links = (ep.links || []).map(l => ({
      server: l.server,
      quality: l.quality,
      quality_short: l.quality_short,
      color: l.color,
      url: l.url
    }))
    if (links.length) {
      out.push({
        type: 'episode',
        chapter: ep.chapter,
        version: ep.version,
        links
      })
    }
  }

  for (const f of (detail.folders || [])) {
    const links = (f.links || []).map(l => ({
      server: l.server,
      quality: l.quality,
      quality_short: l.quality_short,
      color: l.color,
      url: l.url
    }))
    if (links.length) {
      out.push({
        type: 'folder',
        chapter: f.chapter,
        version: f.version,
        links
      })
    }
  }

  return out
}

export default function (app) {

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

  app.get('/anime/dwanime/search', async (req, res) => {
    try {
      const { q, query, page = 1 } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.status(400).json({ status: false, error: 'Falta ?q=' })
      }

      const pg = Math.max(parseInt(page) || 1, 1)
      const started = Date.now()
      const result = await dwSearch(keyword, pg)

      res.json({
        status: true,
        ...result,
        time_ms: Date.now() - started
      })

    } catch (e) {
      res.status(500).json({ status: false, error: e.message })
    }
  })

  app.get('/anime/dwanime/dl', async (req, res) => {
    try {
      const { slug, url } = req.query
      const target = url || slug

      if (!target) {
        return res.status(400).json({ status: false, error: 'Falta ?slug= o ?url=' })
      }

      const started = Date.now()
      const detail = await dwDetail(target)
      const downloads = flattenDownloads(detail)

      res.json({
        status: true,
        title: detail.title,
        url: detail.url,
        slug: detail.slug,
        poster: detail.poster,
        password: detail.password,
        total_downloads: downloads.length,
        downloads,
        time_ms: Date.now() - started
      })

    } catch (e) {
      res.status(500).json({ status: false, error: e.message })
    }
  })

}