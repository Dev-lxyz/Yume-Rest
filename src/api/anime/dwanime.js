/*
 * DW-Anime Scraper
 * Base  : https://dw-anime.net
 * Routes: GET /search/dwanime
 *         GET /detail/dwanime
 *         GET /download/dwanime
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const BASE = 'https://dw-anime.net'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    headers: { 'User-Agent': UA },
    validateStatus: () => true,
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

  function safeHtml(d) {
    return typeof d === 'string' ? d : String(d)
  }

  // ==================== SEARCH ====================
  async function searchAnime(query, page = 1) {
    const url = page > 1
      ? `${BASE}/page/${page}/?s=${encodeURIComponent(query)}`
      : `${BASE}/?s=${encodeURIComponent(query)}`

    const res = await client.get(url)
    const $ = cheerio.load(safeHtml(res.data))

    // Total de resultados
    const totalText = $('.search-results-header p').text().trim()
    const totalMatch = totalText.match(/(\d+)/)
    const totalResults = totalMatch ? parseInt(totalMatch[1]) : null

    const results = []

    $('article.search-result-item').each((_, el) => {
      const $el = $(el)

      // Título + link
      const $titleLink = $el.find('h3.post-title a')
      const title = $titleLink.text().trim()
      const link = $titleLink.attr('href')

      if (!title || !link) return

      // Portada
      const $img = $el.find('img.post-thumbnail')
      const image = $img.attr('src') || null

      // Badges
      const quality = $el.find('.tmdb-badge-quality').text().trim() || null
      const rating = $el.find('.tmdb-badge-rating').text().trim() || null

      // Idioma
      const languages = []
      $el.find('.language-item').each((_, langEl) => {
        const abbr = $(langEl).find('.language-abbr').text().trim()
        const flag = $(langEl).find('.language-flag').attr('src') || null
        const name = $(langEl).find('.language-flag').attr('alt') || null
        if (abbr) languages.push({ code: abbr, name, flag })
      })

      // Categorías (géneros desde class="category-xxx")
      const classList = $el.attr('class') || ''
      const categories = classList
        .split(/\s+/)
        .filter(c => c.startsWith('category-'))
        .map(c => c.replace('category-', '').replace(/-/g, ' '))

      // Tags (tag-xxx)
      const tags = classList
        .split(/\s+/)
        .filter(c => c.startsWith('tag-'))
        .map(c => c.replace('tag-', '').replace(/-/g, ' '))

      results.push({
        title,
        link,
        slug: link.replace(BASE, '').replace(/^\/|\/$/g, ''),
        image,
        quality,
        rating,
        languages,
        categories,
        tags
      })
    })

    // Paginación
    const pagination = { current: page, total: null, pages: [] }
    $('.pagination .page-numbers').each((_, el) => {
      const $el = $(el)
      if ($el.hasClass('current')) return
      const num = parseInt($el.text().trim())
      if (!isNaN(num)) pagination.pages.push(num)
    })
    if (pagination.pages.length) {
      pagination.total = Math.max(...pagination.pages)
    }

    return {
      query,
      page,
      total_results: totalResults,
      total_on_page: results.length,
      results,
      pagination
    }
  }

  // ==================== DETAIL ====================
  async function detailAnime(url) {
    // Si no es URL, construirla
    if (!/^https?:\/\//i.test(url)) {
      url = url.startsWith('/') ? BASE + url : `${BASE}/${url}/`
    }

    const res = await client.get(url)
    const $ = cheerio.load(safeHtml(res.data))

    // Título principal
    const title =
      $('h1.entry-title, h1.post-title, h1').first().text().trim() ||
      $('meta[property="og:title"]').attr('content') || null

    // Sinopsis
    const synopsis =
      $('.entry-content p').first().text().trim() ||
      $('meta[property="og:description"]').attr('content') ||
      $('meta[name="description"]').attr('content') || null

    // Portada
    const cover =
      $('meta[property="og:image"]').attr('content') ||
      $('.post-thumbnail img').first().attr('src') || null

    // Rating
    const rating = $('.tmdb-badge-rating, .rating-value').first().text().trim() || null

    // Categorías / géneros
    const categories = []
    $('.category-list a, .genres a, .entry-meta a[rel="category tag"]').each((_, el) => {
      const g = $(el).text().trim()
      if (g && !categories.includes(g)) categories.push(g)
    })

    // Info adicional
    const info = {}
    $('.anime-info li, .entry-meta li, .info-list li').each((_, el) => {
      const text = $(el).text().trim()
      const [k, ...v] = text.split(':')
      if (k && v.length) info[k.trim().toLowerCase()] = v.join(':').trim()
    })

    // Episodios
    const episodes = []

    // Tabla de capítulos típica de dw-anime
    $('.chapter-table tr, .chapter-accordion table tr').each((_, el) => {
      const $el = $(el)
      const chapterTd = $el.find('.chapter-td').first().text().trim()

      if (!chapterTd) return

      const links = []
      $el.find('a.srv').each((_, a) => {
        const $a = $(a)
        const serverName = $a.text().trim()
        const href = $a.attr('href')
        const cls = $a.attr('class') || ''

        // Detectar servidor por color
        let server = 'unknown'
        if (cls.includes('srv-blue')) server = 'mega'
        else if (cls.includes('srv-green')) server = 'mediafire'
        else if (cls.includes('srv-red')) server = 'drive'
        else if (cls.includes('srv-black')) server = 'otros'
        else if (cls.includes('srv-orange')) server = 'otros'

        if (href) {
          links.push({
            server,
            label: serverName,
            url: href
          })
        }
      })

      // Capturar la resolución (texto en strong antes de los links)
      const resolutions = []
      $el.find('strong').each((_, s) => {
        const r = $(s).text().trim()
        if (r) resolutions.push(r)
      })

      episodes.push({
        chapter: chapterTd,
        resolutions,
        links
      })
    })

    // Alternativa: links directos de descarga (si no hay tabla)
    if (episodes.length === 0) {
      $('a.srv, a.download-link, a[href*="mega.nz"], a[href*="mediafire"], a[href*="drive.google"]').each((_, a) => {
        const $a = $(a)
        const href = $a.attr('href')
        if (!href) return

        let server = 'otros'
        if (href.includes('mega.nz')) server = 'mega'
        else if (href.includes('mediafire')) server = 'mediafire'
        else if (href.includes('drive.google')) server = 'drive'

        episodes.push({
          chapter: 'N/A',
          resolutions: [],
          links: [{
            server,
            label: $a.text().trim() || server,
            url: href
          }]
        })
      })
    }

    // Trailer
    const trailer = $('.featured-trailer-btn').attr('data-trailer-url') || null

    return {
      title,
      url,
      synopsis,
      cover,
      rating,
      categories,
      info,
      trailer,
      total_episodes: episodes.length,
      episodes
    }
  }

  // ==================== DOWNLOAD (solo links) ====================
  async function downloadAnime(url, chapter = null) {
    const detail = await detailAnime(url)

    let episodes = detail.episodes

    // Filtrar por capítulo específico si se pide
    if (chapter) {
      const ch = String(chapter).trim()
      episodes = episodes.filter(e => String(e.chapter).includes(ch))
    }

    return {
      title: detail.title,
      url: detail.url,
      cover: detail.cover,
      total: episodes.length,
      downloads: episodes
    }
  }

  // ============================
  //  GET /search/dwanime
  // ============================
  app.get('/search/dwanime', async (req, res) => {
    try {
      const { q, page = 1 } = req.query

      if (!q) {
        return res.json({ status: false, message: '❀ Falta parametro ?q=' })
      }

      const pageNum = Math.max(parseInt(page) || 1, 1)
      const cacheKey = `search::${q.toLowerCase().trim()}::${pageNum}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, ...cached })
      }

      const started = Date.now()
      const data = await searchAnime(q, pageNum)

      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        ...data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // ============================
  //  GET /detail/dwanime
  // ============================
  app.get('/detail/dwanime', async (req, res) => {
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
      const data = await detailAnime(input)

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
  //  GET /download/dwanime
  // ============================
  app.get('/download/dwanime', async (req, res) => {
    try {
      const { url, slug, chapter } = req.query
      const input = url || slug

      if (!input) {
        return res.json({ status: false, message: '❀ Falta parametro ?url= o ?slug=' })
      }

      const cacheKey = `download::${input}::${chapter || 'all'}`
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await downloadAnime(input, chapter)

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