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

// ─── Detail: lista de episodios + INFO EXTRA (SINÓPSIS, FECHAS, RANKING) ───
function getAnchorKeyword(title, slug) {
  const slugWords = slug.split('-').filter(w => w.length >= 4)
  if (slugWords.length > 0) return slugWords[0]

  const titleWords = normalize(title).split(/\s+/).filter(w => w.length >= 4)
  return titleWords[0] || normalize(title)
}

// NUEVA FUNCIÓN: Extrae la información extra de la página de detalle
async function getDetail(url) {
  const $ = await get(url)

  const title = $('h1').first().text().trim() || 'Anime'
  const slugMatch = url.match(/\/anime\/([^/?]+)/)
  const slug = slugMatch ? slugMatch[1] : normalize(title).replace(/\s+/g, '-')
  const anchorKeyword = getAnchorKeyword(title, slug)

  // --- Extraer Información Adicional ---
  const info = {}

  // 1. Imagen de Portada (Poster)
  const posterImg = $('meta[property="og:image"]').attr('content')
  if (posterImg) info.poster = posterImg

  // 2. Sinópsis (generalmente en un párrafo con clase específica o el primer párrafo largo)
  // Buscamos un párrafo que sea suficientemente largo o que esté en una sección de descripción
  $('p').each((_, el) => {
    const text = $(el).text().trim()
    // Si el párrafo es largo y no contiene links de descarga, probablemente es la sinopsis
    if (text.length > 100 && !$(el).find('a[href*="mediafire"]').length && !$(el).find('a[href*="mega"]').length) {
        if (!info.synopsis) { // Tomar el primero que encontremos
            info.synopsis = text
        }
    }
  })
  
  // 3. Título Alternativo / Japonés (A veces está en un h2 o h3 después del h1)
  const altTitle = $('h2, h3').filter((_, el) => {
      const t = $(el).text().trim()
      return t.toLowerCase().includes('japonés') || t.toLowerCase().includes('romaji')
  }).first().text().trim()
  if (altTitle) info.alternativeTitle = altTitle

  // 4. Fechas, Ranking, etc. (Buscando en el texto de la página)
  // Esta parte es un poco más frágil porque depende de cómo el sitio muestre la info.
  // Buscamos términos clave en todo el texto del body.
  const bodyText = $('body').text()
  
  // Extraer "Día de estreno" o "Fecha de estreno"
  const estrenoMatch = bodyText.match(/(?:estreno|inicio|comenzó)\s*:?\s*(\d{1,2}\s+de\s+\w+\s+de\s+\d{4})/i) 
  if (estrenoMatch) info.premiereDate = estrenoMatch[1]

  // Extraer "Finalizó" o "Fin"
  const finalMatch = bodyText.match(/(?:finalizó|terminó|fin)\s*:?\s*(\d{1,2}\s+de\s+\w+\s+de\s+\d{4})/i)
  if (finalMatch) info.endDate = finalMatch[1]

  // Extraer Ranking (ej: "Ranking: #123")
  const rankMatch = bodyText.match(/Ranking\s*:?\s*#?(\d+)/i)
  if (rankMatch) info.ranking = parseInt(rankMatch[1], 10)

  // Extraer Tipo (TV, OVA, Película) - a menudo está cerca del título o en una lista
  const typeMatch = bodyText.match(/Tipo\s*:?\s*(TV|OVA|ONA|Película|Especial)/i)
  if (typeMatch) info.type = typeMatch[1]

  // Extraer Estado (En emisión, Finalizado)
  const statusMatch = bodyText.match(/Estado\s*:?\s*(En emisión|Finalizado|Próximamente)/i)
  if (statusMatch) info.status = statusMatch[1]

  // --- Fin de Extracción de Info Extra ---

  // Lógica existente para Episodios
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
      // Extraer también la imagen del episodio si está disponible (a menudo en un lazy-load data-src)
      const epImg = $(el).find('img').attr('data-src') || $(el).find('img').attr('src') || null
      episodios.push({ 
        numero: parseInt(match[1], 10), 
        url: href,
        imagen: epImg // Añadimos la imagen del episodio
      })
    }
  })

  const unicos = Array.from(new Map(episodios.map(e => [e.url, e])).values())
    .sort((a, b) => a.numero - b.numero)

  if (!unicos.length) throw new Error(`No se encontraron episodios listados para "${title}"`)

  // Devolvemos todo junto
  return { 
    title, 
    url, 
    info, // Añadimos el objeto con la info extra
    totalEpisodes: unicos.length, 
    episodes: unicos 
  }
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

// ─── Ultimos episodios del dia (CON IMÁGENES) ───
async function getLatest() {
  const $ = await get(`${BASE}/`)
  const episodios = []

  $('a').each((_, el) => {
    const href = $(el).attr('href')
    const texto = $(el).text().trim()
    const match = texto.match(/Episodio\s*(\d+)/i)

    if (href && href.includes('animedbs.online') && !href.includes('/anime/')) {
      // Buscamos el contenedor padre para encontrar la imagen y el título de la serie
      const $parent = $(el).closest('article, .item, li, div')
      const titleGuess = $parent.find('h2, h3, .title').first().text().trim()
      const image = $parent.find('img').attr('data-src') || $parent.find('img').attr('src') || null
      
      episodios.push({
        titulo: titleGuess || null,
        episodio: match ? parseInt(match[1], 10) : null,
        url: href,
        imagen: image // Añadimos la imagen al resultado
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