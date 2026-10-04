const axios = require('axios')
const cheerio = require('cheerio')

const BASE = 'https://animedbs.online'
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
const SEARCH_PAGES_TO_SCAN = 8
const MAX_RESULTS = 10

// ─── Hosts de descarga que reconocemos en las paginas de AnimeDBS ───
const HOST_PATTERNS = [
  { name: 'Mediafire', regex: /https?:\/\/(www\.)?mediafire\.com\/[^\s"'<>]+/gi },
  { name: 'Mega', regex: /https?:\/\/mega\.(nz|co\.nz)\/[^\s"'<>]+/gi },
  { name: 'Zippyshare', regex: /https?:\/\/[a-z0-9]+\.zippyshare\.com\/[^\s"'<>]+/gi },
  { name: 'TeraBox', regex: /https?:\/\/(www\.)?terabox\.com\/[^\s"'<>]+/gi },
  { name: '1fichier', regex: /https?:\/\/(www\.)?1fichier\.com\/[^\s"'<>]+/gi },
  { name: 'Google Drive', regex: /https?:\/\/drive\.google\.com\/[^\s"'<>]+/gi },
  { name: 'Pixeldrain', regex: /https?:\/\/pixeldrain\.com\/[^\s"'<>]+/gi },
]

function normalize(str) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

async function get(url) {
  const { data } = await axios.get(url, { headers: HEADERS, timeout: 15000 })
  return cheerio.load(data)
}

function isRealAnimeLink(href, titulo) {
  if (!href || !titulo) return false
  if (!/^https?:\/\/(www\.)?animedbs\.online\/anime\/[^/?]+\/?$/.test(href)) return false
  const titulosIgnorados = ['directorio', 'audio latino', '1080p', 'emisión', 'emision', 'pedidos', 'inicio', 'ver todo']
  if (titulosIgnorados.includes(titulo.trim().toLowerCase())) return false
  return true
}

// ─── Search ───
async function searchViaNativeSearch(query, normalizedQuery) {
  const url = `${BASE}/?s=${encodeURIComponent(query)}`
  const $ = await get(url)
  const resultados = []

  $("a[href*='/anime/']").each((_, el) => {
    const href = $(el).attr('href')
    const titulo = $(el).attr('title') || $(el).text().trim()

    if (isRealAnimeLink(href, titulo) && normalize(titulo).includes(normalizedQuery)) {
      resultados.push({ titulo, url: href })
    }
  })

  return Array.from(new Map(resultados.map(r => [r.url, r])).values())
}

async function searchViaDirectory(normalizedQuery) {
  const resultados = []

  for (let page = 1; page <= SEARCH_PAGES_TO_SCAN; page++) {
    const url = page === 1
      ? `${BASE}/anime/?order=title`
      : `${BASE}/anime/?order=title&page=${page}`

    let $
    try {
      $ = await get(url)
    } catch (_) { break }

    $("a[href*='/anime/']").each((_, el) => {
      const href = $(el).attr('href')
      const titulo = $(el).attr('title') || $(el).text().trim()

      if (isRealAnimeLink(href, titulo) && normalize(titulo).includes(normalizedQuery)) {
        resultados.push({ titulo, url: href })
      }
    })

    const bodyText = $.html()
    if (!bodyText.includes('Siguente') && !bodyText.includes('Siguiente')) break
    if (resultados.length >= MAX_RESULTS * 2) break
  }

  return Array.from(new Map(resultados.map(r => [r.url, r])).values())
}

async function searchAnimeDBS(query) {
  const normalizedQuery = normalize(query)

  let resultados = await searchViaNativeSearch(query, normalizedQuery)
  if (resultados.length === 0) {
    resultados = await searchViaDirectory(normalizedQuery)
  }

  resultados.sort((a, b) => {
    const aStarts = normalize(a.titulo).startsWith(normalizedQuery) ? 0 : 1
    const bStarts = normalize(b.titulo).startsWith(normalizedQuery) ? 0 : 1
    return aStarts - bStarts
  })

  return resultados.slice(0, MAX_RESULTS)
}

// ─── Detail: lista de episodios de una serie ───
function getAnchorKeyword(title, slug) {
  const slugWords = slug.split('-').filter(w => w.length >= 4)
  if (slugWords.length > 0) return slugWords[0]

  const titleWords = normalize(title).split(/\s+/).filter(w => w.length >= 4)
  return titleWords[0] || normalize(title)
}

async function getDetail(url) {
  const $ = await get(url)

  const title = $('h1').first().text().trim() || 'Anime'
  const slugMatch = url.match(/\/anime\/([^/?]+)/)
  const slug = slugMatch ? slugMatch[1] : normalize(title).replace(/\s+/g, '-')
  const anchorKeyword = getAnchorKeyword(title, slug)

  const episodios = []
  $('a').each((_, el) => {
    const href = $(el).attr('href')
    const texto = $(el).text().trim()
    const match = texto.match(/Episodio\s*(\d+)/i)

    if (
      href &&
      match &&
      href.includes('animedbs.online') &&
      !href.includes('/anime/') &&
      normalize(href).includes(anchorKeyword)
    ) {
      episodios.push({ numero: parseInt(match[1], 10), url: href })
    }
  })

  const unicos = Array.from(new Map(episodios.map(e => [e.url, e])).values())
    .sort((a, b) => a.numero - b.numero)

  if (!unicos.length) throw new Error(`No se encontraron episodios listados para "${title}"`)

  return { title, url, totalEpisodes: unicos.length, episodes: unicos }
}

// ─── Links de descarga (todos los hosts encontrados, sin resolver ninguno) ───
async function getEpisodeLinks(url) {
  const { data: html } = await axios.get(url, { headers: HEADERS, timeout: 15000 })
  const $ = cheerio.load(html)

  const title = $('h1').first().text().trim() || 'Episodio'

  const foundLinks = {}
  for (const host of HOST_PATTERNS) {
    const matches = [...html.matchAll(host.regex)].map(mt => mt[0])
    if (matches.length > 0) {
      foundLinks[host.name] = [...new Set(matches)]
    }
  }

  if (!Object.keys(foundLinks).length) {
    throw new Error(`No se encontraron links de descarga para "${title}". El sitio pudo haber cambiado su estructura.`)
  }

  return { title, url, hosts: foundLinks }
}

// ─── Ultimos episodios del dia ───
async function getLatest() {
  const $ = await get(`${BASE}/`)
  const episodios = []

  $('a').each((_, el) => {
    const href = $(el).attr('href')
    const texto = $(el).text().trim()
    const match = texto.match(/Episodio\s*(\d+)/i)

    if (href && href.includes('animedbs.online') && !href.includes('/anime/')) {
      const titleGuess = $(el).closest('article, .item, li, div').find('h2, h3, .title').first().text().trim()
      episodios.push({
        titulo: titleGuess || null,
        episodio: match ? parseInt(match[1], 10) : null,
        url: href
      })
    }
  })

  const unicos = Array.from(new Map(episodios.map(e => [e.url, e])).values())

  if (!unicos.length) throw new Error('No se encontraron episodios recientes en la portada')

  return unicos
}

module.exports = function (app) {

  // ─── Cache 5 minutos ───
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  // GET /anime/search/animedbs?q=naruto
  app.get('/anime/search/animedbs', async (req, res) => {
    try {
      const { q } = req.query
      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })
      if (q.trim().length < 4) return res.json({ status: false, message: '🍡 Escribe al menos 4 letras para buscar' })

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

  // GET /anime/detail/animedbs?url=https://www.animedbs.online/anime/naruto/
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

  // GET /anime/download/animedbs?url=https://www.animedbs.online/one-piece-1172/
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

  // GET /anime/latest/animedbs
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
