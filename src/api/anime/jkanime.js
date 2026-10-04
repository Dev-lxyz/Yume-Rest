const axios = require('axios')
const cheerio = require('cheerio')
const { JSDOM } = require('jsdom')

const BASE = 'https://jkanime.net'
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Referer': `${BASE}/`,
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
}

// ─── Helpers ─────────────────────────────────────────────────
function fixUrl(url) {
  if (!url) return ''
  if (url.startsWith('//')) return 'https:' + url
  if (url.startsWith('/')) return BASE + url
  return url
}

async function get(url) {
  const { data } = await axios.get(url, { headers: HEADERS, timeout: 30000 })
  return cheerio.load(data)
}

async function getHtml(url) {
  const { data } = await axios.get(url, { headers: HEADERS, timeout: 30000 })
  return data
}

// ─── Search ──────────────────────────────────────────────────
async function searchAnime(query) {
  const url = `${BASE}/buscador?q=${encodeURIComponent(query)}`
  const $ = await get(url)
  const result = []

  // JKAnime usa .anime__item para los cards del buscador
  $('.anime__item').each((_, el) => {
    const a = $(el).find('a').first()
    const link = fixUrl(a.attr('href') || '')
    const image = fixUrl($(el).find('img').attr('src') || $(el).find('img').attr('data-src') || '')
    const title = $(el).find('h5, h3, .title, .anime__title').text().trim() || a.attr('title') || ''

    if (title && link) result.push({ title, link, image })
  })

  // Fallback si no hay .anime__item
  if (!result.length) {
    $('a[href*="/anime/"]').each((_, el) => {
      const href = $(el).attr('href') || ''
      const title = $(el).attr('title') || $(el).text().trim()
      // Excluir links de episodios (terminan en número)
      if (title && !href.match(/\/\d+\/?$/)) {
        result.push({
          title,
          link: fixUrl(href),
          image: null
        })
      }
    })
  }

  // Deduplicar por link
  const seen = new Set()
  return result.filter(item => {
    if (seen.has(item.link)) return false
    seen.add(item.link)
    return true
  })
}

// ─── Detail ──────────────────────────────────────────────────
async function getDetail(url) {
  const $ = await get(url)

  const title = $('h1, .anime__title, .title').first().text().trim() || 'Anime JKAnime'
  const image = fixUrl(
    $('.anime__image img, .poster img, .thumb img').first().attr('src') ||
    $('meta[property="og:image"]').attr('content') || ''
  )
  const synopsis =
    $('.anime__sinopsis, .sinopsis, .description').first().text().trim() ||
    $('meta[property="og:description"]').attr('content') || ''

  const genres = []
  $('.generos a, .genres a, a[href*="/genero/"]').each((_, el) => {
    const g = $(el).text().trim()
    if (g && !genres.includes(g)) genres.push(g)
  })

  // Info extra (Tipo, Estado, Episodios, Año, Estudio)
  const info = {}
  $('li, p, .anime__info li, .info-list li').each((_, el) => {
    const text = $(el).text().trim()
    const match = text.match(/(Tipo|Estado|Episodios|Año|Estudio|Género|Genero)\s*:\s*(.+)/i)
    if (match) {
      info[match[1].toLowerCase()] = match[2].trim()
    }
  })

  // Slug para armar links de episodios
  const slugMatch = url.match(/\/anime\/([^\/]+)/)
  const slug = slugMatch ? slugMatch[1] : ''

  // Episodios: en JKAnime los caps aparecen como links tipo /anime/{slug}/{num}/
  const episodes = []
  $(`a[href*="/anime/${slug}/"]`).each((_, el) => {
    const href = $(el).attr('href') || ''
    const text = $(el).text().trim()
    const match = href.match(new RegExp(`/anime/${slug}/(\\d+)/?$`))
    if (match) {
      episodes.push({
        episode: parseInt(match[1], 10),
        title: text || `Episodio ${match[1]}`,
        link: fixUrl(href)
      })
    }
  })

  episodes.sort((a, b) => a.episode - b.episode)

  return {
    title,
    image,
    synopsis,
    genres,
    info,
    slug,
    totalEpisodes: episodes.length,
    episodes
  }
}

// ─── Episode (con JSDOM) ─────────────────────────────────────
// Extrae iframes, links de descarga y también intenta ejecutar el JS inline
// para capturar los reproductores dinámicos de JKAnime.
async function getEpisode(url) {
  const html = await getHtml(url)

  // 1) Parseamos con cheerio para lo estático (rápido)
  const $ = cheerio.load(html)
  const title = $('h1, .episode-title, .title').first().text().trim() || 'Episodio JKAnime'

  const servers = []
  const downloads = []

  // Iframes presentes en el HTML inicial
  $('iframe').each((_, el) => {
    const src = fixUrl($(el).attr('src') || $(el).attr('data-src') || '')
    if (src) servers.push({ server: 'iframe', url: src })
  })

  // Links de descarga visibles
  $('a.btn-download, .download-links a, a[href*=".mp4"], a[href*="download"]').each((_, el) => {
    const href = fixUrl($(el).attr('href') || '')
    const label = $(el).text().trim() || 'download'
    if (href) downloads.push({ label, url: href })
  })

  // 2) Buscamos en los scripts inline: URLs de reproductores (ok.ru, streamtape, etc.)
  const scriptContent = $('script').map((_, el) => $(el).html() || '').get().join('\n')

  // Patrones comunes de reproductores embebidos
  const embedPatterns = [
    /https?:\/\/[^\s"'<>]+\.(?:mp4|m3u8)[^\s"'<>]*/gi,
    /https?:\/\/(?:www\.)?ok\.ru\/videoembed\/[^\s"'<>]+/gi,
    /https?:\/\/streamtape\.com\/[^\s"'<>]+/gi,
    /https?:\/\/[^\s"'<>]*desu\.online[^\s"'<>]*/gi,
    /https?:\/\/[^\s"'<>]*fembed[^\s"'<>]*/gi,
    /https?:\/\/[^\s"'<>]*mp4upload[^\s"'<>]*/gi,
    /https?:\/\/[^\s"'<>]*yourupload[^\s"'<>]*/gi,
    /https?:\/\/[^\s"'<>]*streamsb[^\s"'<>]*/gi,
    /https?:\/\/[^\s"'<>]*uqload[^\s"'<>]*/gi,
  ]

  for (const pat of embedPatterns) {
    const matches = scriptContent.match(pat) || []
    for (const m of matches) {
      const clean = m.replace(/\\/g, '').replace(/["']$/, '')
      if (!servers.some(s => s.url === clean)) {
        servers.push({ server: 'embed', url: clean })
      }
    }
  }

  // 3) JSDOM: ejecutar scripts inline y capturar los iframes que se inyectan
  try {
    const dom = new JSDOM(html, {
      url,
      runScripts: 'dangerously',
      resources: 'usable',
      pretendToBeVisual: true,
      virtualConsole: new (require('jsdom').VirtualConsole)().sendTo(console, { omitJSDOMErrors: true }),
    })

    // Esperamos un poco a que los scripts se ejecuten
    await new Promise(resolve => setTimeout(resolve, 1500))

    const doc = dom.window.document

    // Iframes que aparecieron tras ejecutar scripts
    doc.querySelectorAll('iframe').forEach(iframe => {
      const src = iframe.src || iframe.getAttribute('data-src') || ''
      if (src && !servers.some(s => s.url === src)) {
        servers.push({ server: 'iframe-js', url: src })
      }
    })

    // Videos con <video><source>
    doc.querySelectorAll('video, source').forEach(v => {
      const src = v.src || v.getAttribute('src') || ''
      if (src && !downloads.some(d => d.url === src)) {
        downloads.push({ label: 'video-tag', url: src })
      }
    })

    // Links de descarga inyectados
    doc.querySelectorAll('a[href*=".mp4"], a[href*="download"], a.download').forEach(a => {
      const href = a.href || ''
      if (href && !downloads.some(d => d.url === href)) {
        downloads.push({ label: a.innerText?.trim() || 'download', url: href })
      }
    })

    dom.window.close()
  } catch (e) {
    // Si JSDOM falla, seguimos con lo que tengamos
  }

  // Deduplicar servers por URL
  const seenS = new Set()
  const serversUniq = servers.filter(s => {
    if (seenS.has(s.url)) return false
    seenS.add(s.url)
    return true
  })

  // Deduplicar downloads por URL
  const seenD = new Set()
  const downloadsUniq = downloads.filter(d => {
    if (seenD.has(d.url)) return false
    seenD.add(d.url)
    return true
  })

  return { title, url, servers: serversUniq, downloads: downloadsUniq }
}

// ─── Últimos episodios (portada) ─────────────────────────────
async function getLatest() {
  const $ = await get(`${BASE}/`)
  const result = []

  // En la portada, JKAnime muestra los caps recientes en .anime__item o similar
  $('.anime__item, .card, article, .item, .episode').each((_, el) => {
    const a = $(el).find('a').first()
    const link = fixUrl(a.attr('href') || '')
    const title = $(el).find('h5, h3, .title, .anime__title').text().trim() || a.attr('title') || ''
    const image = fixUrl($(el).find('img').attr('src') || $(el).find('img').attr('data-src') || '')
    const episode = $(el).find('.episode, .cap, .badge').text().trim() || ''

    if (title && link) result.push({ title, episode, link, image })
  })

  // Fallback: buscar links de episodios directamente
  if (!result.length) {
    $('a[href*="/anime/"]').each((_, el) => {
      const href = $(el).attr('href') || ''
      const title = $(el).text().trim()
      if (title && href.match(/\/anime\/[^/]+\/\d+\/?$/)) {
        result.push({
          title,
          episode: href.match(/\/(\d+)\/?$/)?.[1] || '',
          link: fixUrl(href),
          image: null
        })
      }
    })
  }

  // Deduplicar
  const seen = new Set()
  return result.filter(item => {
    if (seen.has(item.link)) return false
    seen.add(item.link)
    return true
  })
}

// ─── Directorio ──────────────────────────────────────────────
async function getDirectory(page = 1) {
  const url = page > 1 ? `${BASE}/directorio?p=${page}` : `${BASE}/directorio`
  const $ = await get(url)
  const result = []

  $('.anime__item, .card, .item, article').each((_, el) => {
    const a = $(el).find('a').first()
    const link = fixUrl(a.attr('href') || '')
    const title = $(el).find('h5, h3, .title').text().trim() || a.attr('title') || ''
    const image = fixUrl($(el).find('img').attr('src') || $(el).find('img').attr('data-src') || '')
    const type = $(el).find('.type, .badge').text().trim() || ''

    if (title && link) result.push({ title, type, link, image })
  })

  return result
}

// ─── Búsqueda por género ─────────────────────────────────────
async function getByGenre(genre, page = 1) {
  const url = page > 1
    ? `${BASE}/genero/${encodeURIComponent(genre)}?p=${page}`
    : `${BASE}/genero/${encodeURIComponent(genre)}`
  const $ = await get(url)
  const result = []

  $('.anime__item, .card, .item, article').each((_, el) => {
    const a = $(el).find('a').first()
    const link = fixUrl(a.attr('href') || '')
    const title = $(el).find('h5, h3, .title').text().trim() || a.attr('title') || ''
    const image = fixUrl($(el).find('img').attr('src') || $(el).find('img').attr('data-src') || '')
    const type = $(el).find('.type, .badge').text().trim() || ''

    if (title && link) result.push({ title, type, link, image })
  })

  return result
}

// ─── Lista de géneros ────────────────────────────────────────
async function getGenres() {
  const $ = await get(`${BASE}/`)
  const genres = []

  $('a[href*="/genero/"]').each((_, el) => {
    const href = $(el).attr('href') || ''
    const name = $(el).text().trim()
    const slug = href.match(/\/genero\/([^\/\?#]+)/)?.[1]
    if (name && slug && !genres.some(g => g.slug === slug)) {
      genres.push({ name, slug, url: fixUrl(href) })
    }
  })

  return genres
}

// ─── Endpoints ───────────────────────────────────────────────
module.exports = function (app) {

  // 🔍 SEARCH
  app.get('/anime/search/jkanime', async (req, res) => {
    try {
      const { q } = req.query
      if (!q) return res.status(400).json({ status: false, message: 'Falta ?q=' })
      const result = await searchAnime(q)
      return res.json({ status: true, total: result.length, result })
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })

  // 📖 DETAIL
  app.get('/anime/detail/jkanime', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
      const result = await getDetail(url)
      return res.json({ status: true, result })
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })

  // 🎬 EPISODE (con JSDOM)
  app.get('/anime/episode/jkanime', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
      const result = await getEpisode(url)
      return res.json({ status: true, result })
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })

  // 🆕 ÚLTIMOS EPISODIOS
  app.get('/anime/latest/jkanime', async (req, res) => {
    try {
      const result = await getLatest()
      return res.json({ status: true, total: result.length, result })
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })

  // 📋 DIRECTORIO
  app.get('/anime/directory/jkanime', async (req, res) => {
    try {
      const { page = '1' } = req.query
      const result = await getDirectory(parseInt(page))
      return res.json({ status: true, page: parseInt(page), total: result.length, result })
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })

  // 🏷️ LISTA DE GÉNEROS
  app.get('/anime/genres/jkanime', async (req, res) => {
    try {
      const result = await getGenres()
      return res.json({ status: true, total: result.length, result })
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })

  // 🎯 ANIMES POR GÉNERO
  app.get('/anime/genre/jkanime', async (req, res) => {
    try {
      const { genre, page = '1' } = req.query
      if (!genre) return res.status(400).json({ status: false, message: 'Falta ?genre=' })
      const result = await getByGenre(genre, parseInt(page))
      return res.json({ status: true, genre, page: parseInt(page), total: result.length, result })
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })

}