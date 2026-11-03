const axios = require('axios')
const cheerio = require('cheerio')
const path = require('path')
const { lookup } = require('mime-types')

const slugToTitle = (slug) =>
  slug
    .replace(/-/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ')

function formatBytes(bytes) {
  if (!bytes) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  'Referer': 'https://latanime.org/', // <-- ESTE, no el de Nexus
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
  'X-Requested-With': 'XMLHttpRequest'
}

// ─── Search ───
async function searchLatanime(query) {
  const searchUrl = `https://latanime.org/api/search?q=${encodeURIComponent(query)}`
  const apiHeaders = {
  'User-Agent': HEADERS['User-Agent'],
  'Accept': 'application/json, text/plain, */*',
  'X-Requested-With': 'XMLHttpRequest',
  'Referer': 'https://latanime.org/' // <-- no Nexus
  }

  let results = []

  try {
    const { data } = await axios.get(searchUrl, { headers: apiHeaders, timeout: 8000 })
    if (Array.isArray(data)) results = data
    else if (data && data.results) results = data.results
  } catch (apiErr) {
    const fallbackUrl = `https://latanime.org/buscar?q=${encodeURIComponent(query)}`
    const response = await axios.get(fallbackUrl, {
      headers: { ...apiHeaders, Accept: 'text/html' },
      timeout: 8000
    })

    const matches = [...response.data.matchAll(/href="(https?:\/\/latanime\.org\/anime\/[^"]+)"/g)]
    const uniqueUrls = [...new Set(matches.map(x => x[1]))]

    results = uniqueUrls.map(url => {
      const slug = url.split('/anime/')[1] || ''
      return { title: slugToTitle(slug), url }
    })
  }

  const normalized = (results || [])
    .map(item => {
      if (!item || typeof item !== 'object') return null

      const title = item.title || item.titulo || item.nombre || item.name || null
      let slugOrUrl = item.slug || item.url || item.link || item.href || ''

      if (!title || !slugOrUrl) return null

      const fullUrl = slugOrUrl.startsWith('http')
        ? slugOrUrl
        : `https://latanime.org/anime/${slugOrUrl}`

      return { title, url: fullUrl }
    })
    .filter(Boolean)

  const seen = new Set()
  return normalized.filter(item => {
    if (seen.has(item.url)) return false
    seen.add(item.url)
    return true
  })
}

// ─── Detalle / lista de episodios (url tipo /anime/...) ───
async function getEpisodes(animeUrl) {
  const { data: html } = await axios.get(animeUrl, { headers: HEADERS, timeout: 12000 })
  const $ = cheerio.load(html)

  const title = $('h1, h2, .title').first().text().trim() || 'Anime Latanime'
  const episodes = []

  $('a[href*="/ver/"]').each((_, el) => {
    const url = $(el).attr('href')
    if (url) {
      const fullUrl = url.startsWith('http') ? url : `https://latanime.org${url}`
      if (!episodes.some(ep => ep.url === fullUrl)) {
        episodes.push({ url: fullUrl })
      }
    }
  })

  if (!episodes.length) throw new Error('No se encontraron capitulos disponibles en este enlace')

  episodes.sort((a, b) => {
    const numA = parseInt(a.url.match(/episodio-(\d+)/i)?.[1] || 0)
    const numB = parseInt(b.url.match(/episodio-(\d+)/i)?.[1] || 0)
    return numA - numB
  })

  episodes.forEach((ep, i) => {
    ep.episode = i + 1
    // Extraer número de episodio de la URL
    const epNum = ep.url.match(/episodio-(\d+)/i)
    if (epNum) ep.episodeNumber = parseInt(epNum[1], 10)
  })

  return { title, count: episodes.length, episodes }
}

// ─── Detalle completo (poster, sinopsis, generos, estado, año, estudio, etc.) ───
async function getDetail(animeUrl) {
  const { data: html } = await axios.get(animeUrl, { headers: HEADERS, timeout: 12000 })
  const $ = cheerio.load(html)

  const title =
    $('h1, h2, .title').first().text().trim() ||
    $('meta[property="og:title"]').attr('content') ||
    'Anime Latanime'

  const poster =
    $('.anime-poster img, .thumb img, .peli_thumb img').first().attr('src') ||
    $('meta[property="og:image"]').attr('content') ||
    null

  const synopsis =
    $('.sinopsis, .anime-sinopsis, .description, #sinopsis').first().text().trim() ||
    $('meta[property="og:description"]').attr('content') ||
    $('meta[name="description"]').attr('content') ||
    null

  const genres = []
  $('.generos a, .genres a, a[href*="/genero/"]').each((_, el) => {
    const g = $(el).text().trim()
    if (g && !genres.includes(g)) genres.push(g)
  })

  // Extraer información adicional
  let type = null
  let status = null
  let year = null
  let studio = null
  let rating = null
  let duration = null
  let alternativeTitles = []

  // Buscar en listas de información
  $('.anime-info li, .info li, .datos li, ul.list-anime-info li, .anime-info p, .info p').each((_, el) => {
    const line = $(el).text().trim()
    
    if (/tipo/i.test(line)) type = line.split(':').pop().trim()
    if (/estado/i.test(line)) status = line.split(':').pop().trim()
    if (/a[ñn]o/i.test(line)) year = line.split(':').pop().trim()
    if (/estudio/i.test(line)) studio = line.split(':').pop().trim()
    if (/puntuaci[oó]n|rating|nota/i.test(line)) rating = line.split(':').pop().trim()
    if (/duraci[oó]n|duracion/i.test(line)) duration = line.split(':').pop().trim()
    if (/t[ií]tulo/i.test(line) && line.includes(':')) {
      const alt = line.split(':').pop().trim()
      if (alt && !alternativeTitles.includes(alt)) alternativeTitles.push(alt)
    }
  })

  // Buscar en el texto del body si no se encontró en listas
  const bodyText = $('body').text()
  
  if (!status) {
    if (/en emisi[oó]n|ongoing/i.test(bodyText)) status = 'En emision'
    else if (/finalizad|complete/i.test(bodyText)) status = 'Finalizado'
  }

  if (!year) {
    const yearMatch = bodyText.match(/(?:a[ñn]o|estreno)\s*:?\s*(\d{4})/i)
    if (yearMatch) year = yearMatch[1]
  }

  // Buscar sinopsis más larga si la actual es muy corta
  if (!synopsis || synopsis.length < 100) {
    $('p').each((_, el) => {
      const text = $(el).text().trim()
      if (text.length > 150 && !text.includes('Descargar') && !text.includes('episodio')) {
        if (!synopsis || text.length > synopsis.length) {
          synopsis = text
        }
      }
    })
  }

  // Episodios
  const episodes = []
  $('a[href*="/ver/"]').each((_, el) => {
    const url = $(el).attr('href')
    if (url) {
      const fullUrl = url.startsWith('http') ? url : `https://latanime.org${url}`
      if (!episodes.some(ep => ep.url === fullUrl)) {
        const epNum = fullUrl.match(/episodio-(\d+)/i)
        episodes.push({ 
          url: fullUrl,
          episode: epNum ? parseInt(epNum[1], 10) : null,
          episodeNumber: epNum ? parseInt(epNum[1], 10) : null
        })
      }
    }
  })

  episodes.sort((a, b) => (a.episodeNumber || 0) - (b.episodeNumber || 0))
  episodes.forEach((ep, i) => { 
    if (!ep.episode) ep.episode = i + 1
  })

  return {
    url: animeUrl,
    title,
    poster,
    synopsis: synopsis || null,
    genres,
    type: type || null,
    status: status || null,
    year: year || null,
    studio: studio || null,
    rating: rating || null,
    duration: duration || null,
    alternativeTitles: alternativeTitles.length > 0 ? alternativeTitles : undefined,
    totalEpisodes: episodes.length,
    episodes
  }
}

// ─── Últimos episodios añadidos ───
async function getLatestEpisodes() {
  const { data: html } = await axios.get('https://latanime.org/', { headers: HEADERS, timeout: 12000 })
  const $ = cheerio.load(html)

  const episodes = []

  // Buscar enlaces a episodios recientes
  $('a[href*="/ver/"]').each((_, el) => {
    const url = $(el).attr('href')
    const text = $(el).text().trim()
    
    if (url) {
      const fullUrl = url.startsWith('http') ? url : `https://latanime.org${url}`
      
      // Buscar información del anime padre
      const $parent = $(el).closest('article, .item, li, div')
      const animeTitle = $parent.find('h2, h3, .title, .anime-title').first().text().trim() || null
      const animeUrl = $parent.find('a[href*="/anime/"]').first().attr('href') || null
      const image = $parent.find('img').attr('data-src') || $parent.find('img').attr('src') || null
      const epNum = fullUrl.match(/episodio-(\d+)/i)
      
      episodes.push({
        title: animeTitle,
        episode: epNum ? parseInt(epNum[1], 10) : null,
        url: fullUrl,
        animeUrl: animeUrl ? (animeUrl.startsWith('http') ? animeUrl : `https://latanime.org${animeUrl}`) : null,
        image: image
      })
    }
  })

  // Deduplicar
  const unique = Array.from(new Map(episodes.map(e => [e.url, e])).values())

  if (!unique.length) throw new Error('No se encontraron episodios recientes')

  return unique
}

// ─── Animes populares / tendencias ───
async function getPopularAnimes() {
  const { data: html } = await axios.get('https://latanime.org/', { headers: HEADERS, timeout: 12000 })
  const $ = cheerio.load(html)

  const animes = []

  // Buscar enlaces a animes (no episodios)
  $('a[href*="/anime/"]').each((_, el) => {
    const url = $(el).attr('href')
    const title = $(el).attr('title') || $(el).text().trim()
    
    if (url && title && !url.includes('/ver/')) {
      const fullUrl = url.startsWith('http') ? url : `https://latanime.org${url}`
      const $parent = $(el).closest('article, .item, li, div')
      const image = $parent.find('img').attr('data-src') || $parent.find('img').attr('src') || null
      
      animes.push({
        title,
        url: fullUrl,
        image
      })
    }
  })

  const unique = Array.from(new Map(animes.map(a => [a.url, a])).values())

  if (!unique.length) throw new Error('No se encontraron animes populares')

  return unique
}

// ─── Buscar por género ───
async function getByGenre(genre, page = 1) {
  const url = page > 1 
    ? `https://latanime.org/genero/${genre}?page=${page}`
    : `https://latanime.org/genero/${genre}`
  
  const { data: html } = await axios.get(url, { headers: HEADERS, timeout: 12000 })
  const $ = cheerio.load(html)

  const animes = []

  $('a[href*="/anime/"]').each((_, el) => {
    const url = $(el).attr('href')
    const title = $(el).attr('title') || $(el).text().trim()
    
    if (url && title && !url.includes('/ver/')) {
      const fullUrl = url.startsWith('http') ? url : `https://latanime.org${url}`
      const $parent = $(el).closest('article, .item, li, div')
      const image = $parent.find('img').attr('data-src') || $parent.find('img').attr('src') || null
      
      animes.push({
        title,
        url: fullUrl,
        image
      })
    }
  })

  const unique = Array.from(new Map(animes.map(a => [a.url, a])).values())

  return {
    genre,
    page,
    total: unique.length,
    animes: unique
  }
}

// ─── Obtener lista de géneros disponibles ───
async function getGenres() {
  const { data: html } = await axios.get('https://latanime.org/', { headers: HEADERS, timeout: 12000 })
  const $ = cheerio.load(html)

  const genres = []

  $('a[href*="/genero/"]').each((_, el) => {
    const url = $(el).attr('href')
    const name = $(el).text().trim()
    
    if (url && name && !genres.some(g => g.name === name)) {
      const slug = url.split('/genero/')[1]?.split('?')[0] || ''
      genres.push({ name, slug, url: url.startsWith('http') ? url : `https://latanime.org${url}` })
    }
  })

  if (!genres.length) throw new Error('No se encontraron géneros')

  return genres
}

async function resolveDownload(verUrl) {
  const { data: html } = await axios.get(verUrl, { headers: HEADERS, timeout: 12000 })
  const $ = cheerio.load(html)

  let title = $('h1, h2, .title').first().text().trim() || 'Capitulo Latanime'
  title = title.replace(/Descargar capítulo/i, 'Capítulo').trim()

  // Extraer información del episodio
  const animeTitle = $('.anime-title, .serie-title, h1').first().text().trim() || null
  const episodeNumber = title.match(/cap[ií]tulo\s*(\d+)/i)?.[1] || null

  let rawUrls = []
  $('a, iframe, div, button').each((_, el) => {
    const href = $(el).attr('href') || $(el).attr('src') || $(el).attr('data-url') || $(el).attr('data-href')
    if (href) rawUrls.push(href)
  })

  const scripts = $('script').text()
  const urlMatches = scripts.match(/https?:\/\/[^\s"'<>]+/g) || []
  rawUrls.push(...urlMatches)

  const b64Matches = scripts.match(/aHR0cHM6Ly[A-Za-z0-9+/=]+/g) || []
  b64Matches.forEach(b64 => {
    try {
      const decoded = Buffer.from(b64, 'base64').toString('utf-8')
      if (decoded.startsWith('http')) rawUrls.push(decoded)
    } catch (e) {}
  })

  let cleanUrls = rawUrls.map(u => {
    let finalUrl = u
    for (let pass = 0; pass < 2; pass++) {
      if (finalUrl.includes('redirect') && finalUrl.includes('url=')) {
        const parts = finalUrl.split('url=')
        if (parts[1]) {
          try { finalUrl = decodeURIComponent(parts[1]) } catch (e) { break }
          continue
        }
      }
      break
    }
    return finalUrl
  })

  cleanUrls = [...new Set(cleanUrls)]

  // Buscar enlaces de diferentes hosts
  const hosts = {
    mediafire: cleanUrls.find(u => u.includes('mediafire.com')),
    mega: cleanUrls.find(u => u.includes('mega.nz') || u.includes('mega.co.nz')),
    drive: cleanUrls.find(u => u.includes('drive.google.com')),
    zippyshare: cleanUrls.find(u => u.includes('zippyshare.com')),
    other: cleanUrls.filter(u => 
      !u.includes('mediafire.com') && 
      !u.includes('mega.nz') && 
      !u.includes('mega.co.nz') &&
      !u.includes('drive.google.com') &&
      !u.includes('zippyshare.com') &&
      (u.includes('download') || u.includes('.mp4') || u.includes('.mkv'))
    )
  }

  const result = { 
    title,
    animeTitle,
    episodeNumber: episodeNumber ? parseInt(episodeNumber, 10) : null,
    url: verUrl,
    sources: {} 
  }

  // ─── Mediafire ───
  if (hosts.mediafire) {
    try {
      let mediafireUrl = hosts.mediafire.replace(/^http:/, 'https:')
      if (!mediafireUrl.includes('www.mediafire.com')) {
        mediafireUrl = mediafireUrl.replace('mediafire.com', 'www.mediafire.com')
      }

      const { data: mfHtml } = await axios.get(mediafireUrl, {
        headers: { 'User-Agent': HEADERS['User-Agent'], Referer: 'https://www.mediafire.com/' },
        timeout: 12000
      })
      const $mf = cheerio.load(mfHtml)

      let dl_url =
        $mf('a#downloadButton').attr('href') ||
        $mf('a[href*=".mediafire.com/"][href*="download"]').first().attr('href')

      if (!dl_url) {
        const match = mfHtml.match(/https?:\/\/download\d*\.mediafire\.com\/[^\s"'<>]+/)
        if (match) dl_url = match[0]
      }

      if (dl_url) {
        let filename =
          $mf('title').first().text().replace(/\s*-\s*MediaFire\s*$/i, '').trim() ||
          path.basename(dl_url).split('?')[0]

        if (!path.extname(filename)) {
          const extFromUrl = path.extname(dl_url.split('?')[0])
          filename += extFromUrl || '.bin'
        }

        let sizeBytes = null
        try {
          const head = await axios.head(dl_url, { headers: { 'User-Agent': HEADERS['User-Agent'] }, timeout: 10000 })
          sizeBytes = Number(head.headers['content-length'] || 0) || null
        } catch (_) {}

        result.sources.mediafire = {
          page: mediafireUrl,
          download: dl_url,
          filename,
          mimetype: lookup(filename) || 'application/octet-stream',
          size: sizeBytes,
          sizeFormatted: sizeBytes ? formatBytes(sizeBytes) : null
        }
      }
    } catch (errMF) {
      result.sources.mediafire = { page: hosts.mediafire, error: errMF.message }
    }
  }

  // ─── Mega ───
  if (hosts.mega) {
    result.sources.mega = { url: hosts.mega }
  }

  // ─── Google Drive ───
  if (hosts.drive) {
    result.sources.gdrive = { url: hosts.drive }
  }

  // ─── Zippyshare ───
  if (hosts.zippyshare) {
    result.sources.zippyshare = { url: hosts.zippyshare }
  }

  // ─── Otros ───
  if (hosts.other.length > 0) {
    result.sources.other = hosts.other
  }

  if (!Object.keys(result.sources).length) {
    throw new Error('No se pudieron resolver enlaces de descarga para este capitulo')
  }

  return result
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

  // GET /anime/latanime/search?q=...
  app.get('/anime/latanime/search', async (req, res) => {
    try {
      const { q } = req.query
      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })

      const key = `search:${q}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, count: cached.length, data: cached })

      const results = await searchLatanime(q)
      if (!results.length) return res.json({ status: false, message: `No se encontraron animes para "${q}"` })

      setCache(key, results)

      res.json({ status: true, count: results.length, data: results })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /anime/latanime/detail?url=https://latanime.org/anime/...
  app.get('/anime/latanime/detail', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })
      if (!url.includes('/anime/')) return res.json({ status: false, message: '🍡 El link debe contener /anime/' })

      const key = `detail:${url}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await getDetail(url)

      setCache(key, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /anime/latanime/episodes?url=https://latanime.org/anime/...
  app.get('/anime/latanime/episodes', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })
      if (!url.includes('/anime/')) return res.json({ status: false, message: '🍡 El link debe contener /anime/' })

      const key = `episodes:${url}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await getEpisodes(url)

      setCache(key, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /anime/latanime/download?url=https://latanime.org/ver/...
  app.get('/anime/latanime/download', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })
      if (!url.includes('/ver/')) return res.json({ status: false, message: '🍡 El link debe contener /ver/' })

      const key = `download:${url}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await resolveDownload(url)

      setCache(key, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // NUEVOS ENDPOINTS:

  // GET /anime/latanime/latest
  app.get('/anime/latanime/latest', async (req, res) => {
    try {
      const key = 'latest'
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, count: cached.length, data: cached })

      const data = await getLatestEpisodes()

      setCache(key, data)

      res.json({ status: true, count: data.length, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /anime/latanime/popular
  app.get('/anime/latanime/popular', async (req, res) => {
    try {
      const key = 'popular'
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, count: cached.length, data: cached })

      const data = await getPopularAnimes()

      setCache(key, data)

      res.json({ status: true, count: data.length, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /anime/latanime/genres
  app.get('/anime/latanime/genres', async (req, res) => {
    try {
      const key = 'genres'
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, count: cached.length, data: cached })

      const data = await getGenres()

      setCache(key, data)

      res.json({ status: true, count: data.length, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /anime/latanime/genre?genre=accion&page=1
  app.get('/anime/latanime/genre', async (req, res) => {
    try {
      const { genre, page = 1 } = req.query
      if (!genre) return res.json({ status: false, message: '🍡 Falta el parametro ?genre=' })

      const key = `genre:${genre}:${page}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const data = await getByGenre(genre, parseInt(page, 10))

      setCache(key, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}