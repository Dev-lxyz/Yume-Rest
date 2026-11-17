const axios = require('axios')
const cheerio = require('cheerio')

const BASE = 'https://www.animedbs.online'
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }
const SEARCH_PAGES_TO_SCAN = 8
const MAX_RESULTS = 10

const HOST_PATTERNS = [
  { name: 'Mediafire', regex: /https?:\/\/(www\.)?mediafire\.com\/[^\s"'<>]+/gi },
  { name: 'Mega', regex: /https?:\/\/mega\.(nz|co\.nz)\/[^\s"'<>]+/gi },
  { name: 'Zippyshare', regex: /https?:\/\/[a-z0-9]+\.zippyshare\.com\/[^\s"'<>]+/gi },
  { name: 'TeraBox', regex: /https?:\/\/(www\.)?terabox\.com\/[^\s"'<>]+/gi },
  { name: '1fichier', regex: /https?:\/\/(www\.)?1fichier\.com\/[^\s"'<>]+/gi },
  { name: 'Google Drive', regex: /https?:\/\/drive\.google\.com\/[^\s"'<>]+/gi },
  { name: 'Pixeldrain', regex: /https?:\/\/pixeldrain\.com\/[^\s"'<>]+/gi },
]

// ─── Helpers ───
function normalize(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

// Permite que "re:zero", "re zero" y "rezero" matcheen lo mismo
function normalizeCompact(str) {
  return normalize(str).replace(/[^a-z0-9]/g, '')
}

function matchesQuery(title, normalizedQuery) {
  if (!title || !normalizedQuery) return false
  if (normalize(title).includes(normalizedQuery)) return true
  return normalizeCompact(title).includes(normalizeCompact(normalizedQuery))
}

// Convierte href relativo → absoluto (CLAVE para el nuevo HTML)
function absolutize(href) {
  if (!href) return null
  href = String(href).trim()
  if (!href) return null
  if (/^https?:\/\//i.test(href)) return href
  if (href.startsWith('//')) return 'https:' + href
  if (href.startsWith('/')) return BASE + href
  return BASE + '/' + href
}

async function get(url) {
  const { data } = await axios.get(url, { headers: HEADERS, timeout: 20000 })
  return cheerio.load(data)
}

function isRealAnimeLink(href, titulo) {
  if (!href || !titulo) return false
  if (!/\/anime\/[^/?]+/i.test(href)) return false
  if (!/animedbs\.online/i.test(href)) return false
  const ignorados = ['directorio', 'audio latino', '1080p', 'emisión', 'emision', 'pedidos', 'inicio', 'ver todo', 'modo de texto']
  if (ignorados.includes(titulo.trim().toLowerCase())) return false
  if (titulo.trim().length < 2) return false
  return true
}

// ─── Extractor compatible con la NUEVA estructura ───
function extractSearchResults($) {
  const resultados = []
  const seen = new Set()

  // Primario: nueva estructura .catalog-item / .bsx / .bs
  $('.catalog-item, .bsx, .bs').each((_, el) => {
    const $a = $(el).find('a[href*="/anime/"]').first()
    if (!$a.length) return

    const href = absolutize($a.attr('href'))
    const titulo = ($a.attr('title') || $(el).find('.tt h2, h2, .title').first().text() || $a.text()).trim()

    if (!isRealAnimeLink(href, titulo) || seen.has(href)) return
    seen.add(href)

    const $img = $(el).find('img').first()
    const imagen = absolutize($img.attr('src') || $img.attr('data-src'))
    const tipo = $(el).find('.typez').first().text().trim() || null
    const estado = $(el).find('.epx').first().text().trim() || null

    resultados.push({ titulo, url: href, imagen, tipo, estado })
  })

  // Fallback: cualquier <a> hacia /anime/
  if (resultados.length === 0) {
    $("a[href*='/anime/']").each((_, el) => {
      const href = absolutize($(el).attr('href'))
      const titulo = ($(el).attr('title') || $(el).find('h2, h3').first().text() || $(el).text()).trim()
      if (!isRealAnimeLink(href, titulo) || seen.has(href)) return
      seen.add(href)
      resultados.push({ titulo, url: href, imagen: null, tipo: null, estado: null })
    })
  }

  return resultados
}

// Lee "1 / 8" del nuevo paginador
function getTotalPages($) {
  const t = $('.page-count').first().text().trim()
  const m = t.match(/(\d+)\s*\/\s*(\d+)/)
  return m ? parseInt(m[2], 10) : null
}

// ─── Search ───
async function searchViaNativeSearch(query, normalizedQuery) {
  const resultados = []
  const maxPages = 5

  for (let page = 1; page <= maxPages; page++) {
    const url = page === 1
      ? `${BASE}/?s=${encodeURIComponent(query)}`
      : `${BASE}/?s=${encodeURIComponent(query)}&page=${page}`

    let $
    try { $ = await get(url) } catch (_) { break }

    const pageResults = extractSearchResults($)
    if (pageResults.length === 0) break // sin resultados

    resultados.push(...pageResults.filter(r => matchesQuery(r.titulo, normalizedQuery)))

    const total = getTotalPages($)
    if (total && page >= total) break
    if (resultados.length >= MAX_RESULTS * 2) break
  }

  return Array.from(new Map(resultados.map(r => [r.url, r])).values())
}

async function searchViaDirectory(normalizedQuery) {
  const resultados = []

  for (let page = 1; page <= SEARCH_PAGES_TO_SCAN; page++) {
    const url = page === 1
      ? `${BASE}/anime/?order=title`
      : `${BASE}/anime/?order=title&page=${page}`

    let $
    try { $ = await get(url) } catch (_) { break }

    const pageResults = extractSearchResults($)
    if (pageResults.length === 0) break // fin del directorio

    resultados.push(...pageResults.filter(r => matchesQuery(r.titulo, normalizedQuery)))

    const total = getTotalPages($)
    if (total && page >= total) break
    if (resultados.length >= MAX_RESULTS * 2) break
  }

  return Array.from(new Map(resultados.map(r => [r.url, r])).values())
}

async function searchAnimeDBS(query) {
  const normalizedQuery = normalize(query).trim()
  if (!normalizedQuery) return []

  let resultados = await searchViaNativeSearch(query, normalizedQuery)
  if (resultados.length === 0) {
    resultados = await searchViaDirectory(normalizedQuery)
  }

  resultados.sort((a, b) => {
    const aS = normalize(a.titulo).startsWith(normalizedQuery) ? 0 : 1
    const bS = normalize(b.titulo).startsWith(normalizedQuery) ? 0 : 1
    return aS - bS
  })

  return resultados.slice(0, MAX_RESULTS)
}

// ─── Detail ───
function getAnchorKeyword(title, slug) {
  const slugWords = slug.split('-').filter(w => w.length >= 4)
  if (slugWords.length > 0) return slugWords[0]
  const titleWords = normalize(title).split(/\s+/).filter(w => w.length >= 4)
  return titleWords[0] || normalize(title)
}

async function getDetail(url) {
  const $ = await get(url)

  const title = $('h1').first().text().trim()
    || $('.entry-title, .post-title, .tt h2, h2').first().text().trim()
    || 'Anime'

  const slugMatch = url.match(/\/anime\/([^/?]+)/)
  const slug = slugMatch ? slugMatch[1] : normalize(title).replace(/\s+/g, '-')
  const anchorKeyword = getAnchorKeyword(title, slug)

  const info = {}

  const posterImg = $('meta[property="og:image"]').attr('content')
    || $('.thumb img, .poster img, .bsx img, .limit img').first().attr('src')
    || $('.thumb img, .poster img, .bsx img, .limit img').first().attr('data-src')
  if (posterImg) info.poster = absolutize(posterImg)

  const synopsisSelectors = ['.description', '.synopsis', '.sinopsis', '.desc', '.entry-content p']
  for (const sel of synopsisSelectors) {
    const t = $(sel).first().text().trim()
    if (t && t.length > 50) { info.synopsis = t; break }
  }
  if (!info.synopsis) {
    $('p').each((_, el) => {
      const t = $(el).text().trim()
      if (t.length > 100 && !$(el).find('a[href*="mediafire"], a[href*="mega"]').length) {
        if (!info.synopsis) info.synopsis = t
      }
    })
  }

  const altTitle = $('h2, h3').filter((_, el) => {
    const t = $(el).text().toLowerCase()
    return t.includes('japonés') || t.includes('japones') || t.includes('romaji') || t.includes('inglés') || t.includes('ingles')
  }).first().text().trim()
  if (altTitle) info.alternativeTitle = altTitle

  const bodyText = $('body').text()
  const estrenoMatch = bodyText.match(/(?:estreno|inicio|comenzó|comenzo)\s*:?\s*(\d{1,2}\s+de\s+\w+\s+de\s+\d{4})/i)
  if (estrenoMatch) info.premiereDate = estrenoMatch[1]

  const finalMatch = bodyText.match(/(?:finalizó|finalizo|terminó|termino|fin)\s*:?\s*(\d{1,2}\s+de\s+\w+\s+de\s+\d{4})/i)
  if (finalMatch) info.endDate = finalMatch[1]

  const rankMatch = bodyText.match(/Ranking\s*:?\s*#?(\d+)/i)
  if (rankMatch) info.ranking = parseInt(rankMatch[1], 10)

  const typeMatch = bodyText.match(/Tipo\s*:?\s*(TV|OVA|ONA|Película|Pelicula|Especial|Movie)/i)
  if (typeMatch) info.type = typeMatch[1]

  const statusMatch = bodyText.match(/Estado\s*:?\s*(En emisión|En emision|Finalizado|Próximamente|Proximamente)/i)
  if (statusMatch) info.status = statusMatch[1]

  // Episodios
  const episodios = []
  const seen = new Set()

  $('a').each((_, el) => {
    const href = absolutize($(el).attr('href'))
    if (!href || seen.has(href)) return
    if (!/animedbs\.online/i.test(href)) return
    if (href.includes('/anime/')) return

    const texto = $(el).text().trim()
    const match = texto.match(/Episodio\s*(\d+)/i)
    if (!match) return
    if (!normalize(href).includes(anchorKeyword)) return

    seen.add(href)
    const $container = $(el).closest('.catalog-item, .bsx, .bs, li, article').first()
    const epImg = absolutize(
      $(el).find('img').attr('data-src') ||
      $(el).find('img').attr('src') ||
      $container.find('img').first().attr('data-src') ||
      $container.find('img').first().attr('src')
    )

    episodios.push({ numero: parseInt(match[1], 10), url: href, imagen: epImg })
  })

  const unicos = episodios.sort((a, b) => a.numero - b.numero)

  if (!unicos.length) {
    return {
      title, url, info, totalEpisodes: 0, episodes: [],
      warning: 'No se encontraron episodios listados. El anime puede no tener episodios aún o el sitio cambió su estructura.'
    }
  }

  return { title, url, info, totalEpisodes: unicos.length, episodes: unicos }
}

// ─── Download links ───
async function getEpisodeLinks(url) {
  const { data: html } = await axios.get(url, { headers: HEADERS, timeout: 20000 })
  const $ = cheerio.load(html)

  const title = $('h1').first().text().trim()
    || $('.entry-title, .post-title, h2').first().text().trim()
    || 'Episodio'

  const foundLinks = {}
  for (const host of HOST_PATTERNS) {
    const matches = [...html.matchAll(host.regex)].map(m => m[0])
    if (matches.length > 0) foundLinks[host.name] = [...new Set(matches)]
  }

  if (!Object.keys(foundLinks).length) {
    throw new Error(`No se encontraron links de descarga para "${title}". El sitio pudo haber cambiado su estructura.`)
  }

  return { title, url, hosts: foundLinks }
}

// ─── Latest ───
async function getLatest() {
  const $ = await get(`${BASE}/`)
  const episodios = []
  const seen = new Set()

  $('a').each((_, el) => {
    const href = absolutize($(el).attr('href'))
    if (!href || seen.has(href)) return
    if (!/animedbs\.online/i.test(href)) return
    if (href.includes('/anime/')) return

    const match = $(el).text().trim().match(/Episodio\s*(\d+)/i)
    if (!match) return

    seen.add(href)
    const $container = $(el).closest('.catalog-item, .bsx, .bs, li, article').first()
    const titulo = $container.find('.tt h2, h2').first().text().trim()
      || $container.find('a[href*="/anime/"]').first().attr('title')
      || null
    const imagen = absolutize(
      $container.find('img').first().attr('data-src') ||
      $container.find('img').first().attr('src')
    )

    episodios.push({ titulo, episodio: parseInt(match[1], 10), url: href, imagen })
  })

  // Fallback: series cards
  if (!episodios.length) {
    $('.catalog-item, .bsx').each((_, el) => {
      const $a = $(el).find('a[href*="/anime/"]').first()
      if (!$a.length) return
      const href = absolutize($a.attr('href'))
      if (!href || seen.has(href)) return
      seen.add(href)

      const titulo = ($a.attr('title') || $(el).find('.tt h2, h2').first().text()).trim()
      if (!titulo) return
      const imagen = absolutize(
        $(el).find('img').first().attr('src') ||
        $(el).find('img').first().attr('data-src')
      )
      episodios.push({ titulo, episodio: null, url: href, imagen })
    })
  }

  if (!episodios.length) throw new Error('No se encontraron episodios recientes en la portada')
  return episodios
}

// ─── API ───
module.exports = function (app) {
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  const getCache = k => { const i = cache.get(k); if (!i) return null; if (Date.now() > i.exp) { cache.delete(k); return null } return i.data }
  const setCache = (k, d) => cache.set(k, { data: d, exp: Date.now() + CACHE_TTL })

  app.get('/anime/search/animedbs', async (req, res) => {
    try {
      const { q } = req.query
      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })
      if (q.trim().length < 3) return res.json({ status: false, message: '🍡 Escribe al menos 3 letras para buscar' })

      const key = `search:${q}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, total: cached.length, result: cached })

      const result = await searchAnimeDBS(q)
      if (!result.length) return res.json({ status: false, message: `No se encontraron resultados para "${q}"` })

      setCache(key, result)
      res.json({ status: true, total: result.length, result })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  app.get('/anime/detail/animedbs', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const key = `detail:${url}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, result: cached })

      const result = await getDetail(url)
      setCache(key, result)
      res.json({ status: true, result })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  app.get('/anime/download/animedbs', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

      const key = `download:${url}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, result: cached })

      const result = await getEpisodeLinks(url)
      setCache(key, result)
      res.json({ status: true, result })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  app.get('/anime/latest/animedbs', async (req, res) => {
    try {
      const key = 'latest'
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, total: cached.length, result: cached })

      const result = await getLatest()
      setCache(key, result)
      res.json({ status: true, total: result.length, result })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}