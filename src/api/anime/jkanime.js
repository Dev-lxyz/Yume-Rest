/*
 * JKAnime Scraper
 * Base  : https://jkanime.net
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const BASE = 'https://jkanime.net'

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'es-PE,es;q=0.9',
    'Referer': 'https://jkanime.net/',
    'Origin': 'https://jkanime.net'
  }

  const client = axios.create({
    timeout: 30000,
    headers: HEADERS,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  // ============ Helpers ============

  function abs(url, base = BASE) {
    if (!url) return null
    if (/^https?:\/\//i.test(url)) return url
    if (url.startsWith('//')) return 'https:' + url
    return base + (url.startsWith('/') ? url : '/' + url)
  }

  function slugFromUrl(url) {
    if (!url) return null
    return url.replace(BASE, '').replace(/^\/|\/$/g, '')
  }

  function parseCard($, el) {
    const item = $(el)
    const a = item.find('a').first()
    const link = a.attr('href') || ''
    const title =
      item.find('h3').first().text().trim() ||
      item.find('h5').first().text().trim() ||
      item.find('.anime__item__text h5').first().text().trim() ||
      a.attr('title') || ''
    const img =
      item.find('img').first().attr('src') ||
      item.find('img').first().attr('data-src') || ''

    const meta = item.find('.anime__item__text ul li').map((i, li) => $(li).text().trim()).get()

    if (!link || !title) return null

    return {
      title,
      slug: slugFromUrl(link),
      url: abs(link),
      image: abs(img),
      type: meta[0] || null,
      extra: meta.slice(1)
    }
  }

  // ============ Scrapers ============

  async function search(query, page = 1) {
    const url = page > 1
      ? `${BASE}/buscar/?q=${encodeURIComponent(query)}&page=${page}`
      : `${BASE}/buscar/?q=${encodeURIComponent(query)}`

    const res = await client.get(url)
    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const $ = cheerio.load(html)

    const results = []
    $('.anime__item, .card').each((i, el) => {
      const card = parseCard($, el)
      if (card) results.push(card)
    })

    return results
  }

  async function getInfo(slugOrUrl) {
    const url = slugOrUrl.startsWith('http') ? slugOrUrl : `${BASE}/${slugOrUrl.replace(/^\/|\/$/g, '')}/`
    const res = await client.get(url)
    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const $ = cheerio.load(html)

    const title =
      $('h1').first().text().trim() ||
      $('.anime__title').first().text().trim() ||
      $('title').text().split('|')[0].trim() || null

    const image = abs(
      $('.anime__details__pic img').first().attr('src') ||
      $('.anime__details__pic img').first().attr('data-src') ||
      $('.anime__item img').first().attr('src') || ''
    )

    const synopsis =
      $('.anime__details__text p').first().text().trim() ||
      $('.anime__details__desc').first().text().trim() || null

    const rating =
      $('.anime__details__rating, .anime__rating').first().text().trim() || null

    const info = {}
    $('.anime__details__text ul li').each((i, el) => {
      const t = $(el).text().trim()
      const [k, ...v] = t.split(':')
      if (k && v.length) info[k.trim().toLowerCase()] = v.join(':').trim()
    })

    const genres = []
    $('.anime__details__text ul li a, .anime__genres a').each((i, el) => {
      const g = $(el).text().trim()
      if (g) genres.push(g)
    })

    const episodes = []
    $('#episodes a, .episodes a, .anime__episodes a, #episode-list a').each((i, el) => {
      const href = $(el).attr('href') || ''
      const epTitle = $(el).find('.title, span').text().trim() || $(el).text().trim()
      const epNum = (href.match(/\/(\d+)\/?$/) || [])[1]

      if (href && epNum) {
        episodes.push({
          number: parseInt(epNum),
          title: epTitle || `Episodio ${epNum}`,
          url: abs(href)
        })
      }
    })

    // Ordenar por número
    episodes.sort((a, b) => a.number - b.number)

    return {
      title,
      slug: slugFromUrl(url),
      url,
      image,
      synopsis,
      rating,
      type: info.tipo || null,
      status: info.estado || null,
      genres: [...new Set(genres)],
      totalEpisodes: episodes.length,
      episodes
    }
  }

  async function getServers(slug, episode) {
    const url = `${BASE}/${slug.replace(/^\/|\/$/g, '')}/${episode}/`
    const res = await client.get(url)
    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const $ = cheerio.load(html)

    const servers = []

    // Descargas directas
    $('.anime__pagination a, .anime__downloads a, #downloads a, .servers a, .box a').each((i, el) => {
      const name = $(el).text().trim()
      const href = $(el).attr('href') || ''
      if (href && name && !href.startsWith('#')) {
        servers.push({
          server: name,
          url: abs(href)
        })
      }
    })

    // Iframe del reproductor
    let videoIframe = null
    $('iframe').each((i, el) => {
      const src = $(el).attr('src') || ''
      if (src.includes('/jkplayer/') || src.includes('player')) {
        videoIframe = abs(src)
      }
    })

    return {
      title: $('h1').first().text().trim() || null,
      episode: parseInt(episode),
      videoIframe,
      servers,
      sourceUrl: url
    }
  }

  async function getLatest(page = 1) {
    const url = page > 1 ? `${BASE}/?p=${page}` : BASE
    const res = await client.get(url)
    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const $ = cheerio.load(html)

    const results = []
    $('.anime__item, .card').each((i, el) => {
      const card = parseCard($, el)
      if (card) results.push(card)
    })

    return results
  }

  async function getOngoing() {
    const url = `${BASE}/ongoing/`
    const res = await client.get(url)
    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const $ = cheerio.load(html)

    const results = []
    $('.anime__item, .card').each((i, el) => {
      const card = parseCard($, el)
      if (card) results.push(card)
    })

    return results
  }

  async function getByGenre(genre, page = 1) {
    const url = page > 1
      ? `${BASE}/genero/${encodeURIComponent(genre)}/${page}/`
      : `${BASE}/genero/${encodeURIComponent(genre)}/`

    const res = await client.get(url)
    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const $ = cheerio.load(html)

    const results = []
    $('.anime__item, .card').each((i, el) => {
      const card = parseCard($, el)
      if (card) results.push(card)
    })

    return results
  }

  async function getByLetter(letter, page = 1) {
    const url = page > 1
      ? `${BASE}/letra/${encodeURIComponent(letter)}/${page}/`
      : `${BASE}/letra/${encodeURIComponent(letter)}/`

    const res = await client.get(url)
    const html = typeof res.data === 'string' ? res.data : String(res.data)
    const $ = cheerio.load(html)

    const results = []
    $('.anime__item, .card').each((i, el) => {
      const card = parseCard($, el)
      if (card) results.push(card)
    })

    return results
  }

  // ============================
  //  RUTAS
  // ============================

  // --- SEARCH ---
  app.get('/anime/search/jkanime', async (req, res) => {
    try {
      const { q, page = 1 } = req.query
      if (!q) return res.json({ status: false, message: '❀ Falta ?q=' })

      const started = Date.now()
      const results = await search(q, parseInt(page))

      res.json({
        status: true,
        query: q,
        page: parseInt(page),
        total: results.length,
        data: results,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // --- DETAIL ---
  app.get('/anime/detail/jkanime', async (req, res) => {
    try {
      const { slug, url } = req.query
      const input = slug || url
      if (!input) return res.json({ status: false, message: '❀ Falta ?slug= o ?url=' })

      const started = Date.now()
      const info = await getInfo(input)

      res.json({
        status: true,
        data: info,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // --- DOWNLOAD / SERVERS ---
  app.get('/anime/download/jkanime', async (req, res) => {
    try {
      const { slug, episode } = req.query
      if (!slug || !episode) return res.json({ status: false, message: '❀ Faltan ?slug= y ?episode=' })

      const started = Date.now()
      const data = await getServers(slug, episode)

      res.json({
        status: true,
        data,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // --- LATEST (últimos añadidos) ---
  app.get('/anime/latest/jkanime', async (req, res) => {
    try {
      const { page = 1 } = req.query
      const started = Date.now()
      const results = await getLatest(parseInt(page))

      res.json({
        status: true,
        page: parseInt(page),
        total: results.length,
        data: results,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // --- ONGOING (en emisión) ---
  app.get('/anime/ongoing/jkanime', async (req, res) => {
    try {
      const started = Date.now()
      const results = await getOngoing()

      res.json({
        status: true,
        total: results.length,
        data: results,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // --- BY GENRE ---
  app.get('/anime/genre/jkanime', async (req, res) => {
    try {
      const { genre, page = 1 } = req.query
      if (!genre) return res.json({ status: false, message: '❀ Falta ?genre=' })

      const started = Date.now()
      const results = await getByGenre(genre, parseInt(page))

      res.json({
        status: true,
        genre,
        page: parseInt(page),
        total: results.length,
        data: results,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // --- BY LETTER ---
  app.get('/anime/letter/jkanime', async (req, res) => {
    try {
      const { letter, page = 1 } = req.query
      if (!letter) return res.json({ status: false, message: '❀ Falta ?letter=' })

      const started = Date.now()
      const results = await getByLetter(letter, parseInt(page))

      res.json({
        status: true,
        letter,
        page: parseInt(page),
        total: results.length,
        data: results,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}