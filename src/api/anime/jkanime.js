import * as cheerio from 'cheerio'
import { gotScraping } from 'got-scraping'

export default function (app) {

  const BASE = 'https://jkanime.net'

  const HDR = {
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'accept-language': 'es-ES,es;q=0.9,en;q=0.8',
    'referer': BASE + '/'
  }

  const client = gotScraping.extend({
    http2: true,
    useHeaderGenerator: false,
    headers: HDR,
    timeout: { request: 15000 },
    retry: {
      limit: 2,
      statusCodes: [403, 429, 500, 502, 503],
    },
    cache: new Map(),
    dnsCache: true,
  })

  const CACHE_TTL = 60 * 1000
  const cache = new Map()
  const cget = k => { const e = cache.get(k); if (!e || Date.now() > e.exp) { cache.delete(k); return null } return e.value }
  const cset = (k, v) => { cache.set(k, { value: v, exp: Date.now() + CACHE_TTL }); if (cache.size > 300) cache.delete(cache.keys().next().value) }

  const absolute = (url, base = BASE) => {
    if (!url) return null
    try {
      return new URL(url, base).href
    } catch {
      return null
    }
  }

  const clean = value => (value || '').replace(/\s+/g, ' ').trim()

  const request = async url => {
    const ck = `page:${url}`
    const cached = cget(ck)
    if (cached) return cheerio.load(cached)

    const res = await client.get(url)
    cset(ck, res.body)
    return cheerio.load(res.body)
  }

  const requestHtml = async url => {
    const ck = `html:${url}`
    const cached = cget(ck)
    if (cached) return cached

    const res = await client.get(url)
    cset(ck, res.body)
    return res.body
  }

  const getImage = ($, el) => {
    const node = $(el)
    const image = node.find('img').first()
    let src = node.attr('data-setbg') ||
      node.attr('data-src') ||
      image.attr('data-src') ||
      image.attr('data-original') ||
      image.attr('src') ||
      ''

    if (!src) {
      const bg = node.attr('style') || node.find('[style*="background-image"]').first().attr('style') || ''
      src = (bg.match(/url\(['"]?([^'")]+)['"]?\)/i) || [])[1] || ''
    }

    return absolute(src)
  }

  const parseCards = ($, scope) => {
    const results = []
    const selectors = [
      '.anime__item',
      '.page_directorio .col-lg-2',
      '.page_directorio .col-md-2',
      '.anime-list .item',
      '.list-anime .item',
      '.item-anime'
    ]

    let cards = $(scope).find(selectors.join(',')).toArray()

    if (!cards.length) {
      cards = $(scope).find('a[href]').filter((i, el) => {
        const href = $(el).attr('href') || ''
        return /^\/[^/]+\/?$/.test(href) && $(el).find('img').length
      }).toArray()
    }

    const seen = new Set()

    for (const el of cards) {
      const card = $(el)
      const link = card.is('a') ? card : card.find('a[href]').first()
      const href = link.attr('href') || card.find('a[href]').first().attr('href')
      if (!href) continue

      const url = absolute(href)
      if (!url || seen.has(url) || !url.startsWith(BASE)) continue
      seen.add(url)

      const title = clean(
        card.find('.anime__item__text h5 a').first().text() ||
        card.find('h5 a, h3 a, h2 a, .title a').first().text() ||
        link.attr('title') ||
        link.text() ||
        card.find('img').first().attr('alt')
      )

      if (!title) continue

      const info = card.find('.anime__item__text ul li, .info li, li').map((i, el) => clean($(el).text())).get().filter(Boolean)
      const type = clean(card.find('li.anime').first().text()) || info.find(x => /serie|ova|ona|pel[ií]cula|especial/i.test(x)) || null
      const status = info.find(x => /concluido|emisi[oó]n|finalizado|cancelado/i.test(x)) || null

      results.push({
        title,
        url,
        slug: url.replace(/\/$/, '').split('/').pop(),
        image: getImage($, card.find('.anime__item__pic').first().length ? card.find('.anime__item__pic').first() : card),
        type,
        status,
        info
      })
    }

    return results
  }

  const getLabelValue = ($, label) => {
    let value = null
    $('li, p, div, span, td').each((i, el) => {
      if (value) return
      const txt = clean($(el).text())
      if (txt.toLowerCase().startsWith(label.toLowerCase() + ':')) {
        value = clean(txt.slice(label.length + 1))
      }
    })
    return value
  }

  const parseDetail = ($, url) => {
    const title = clean(
      $('h1').first().text() ||
      $('.anime__details__title h3').first().text() ||
      $('meta[property="og:title"]').attr('content') ||
      $('title').text()
    )

    const image = absolute(
      $('meta[property="og:image"]').attr('content') ||
      $('.anime__details__pic').attr('data-setbg') ||
      $('.anime__details__pic img').attr('src') ||
      $('.anime__details__pic img').attr('data-src') ||
      $('img').filter((i, el) => /poster|portada/i.test($(el).attr('alt') || '')).first().attr('src')
    )

    const description = clean(
      $('.anime__details__text p').first().text() ||
      $('.anime__details__text').first().text() ||
      $('.sinopsis').first().text() ||
      $('[itemprop="description"]').first().text() ||
      $('meta[name="description"]').attr('content')
    )

    const genres = []
    $('a[href*="/genero/"], a[href*="/genre/"]').each((i, el) => {
      const name = clean($(el).text())
      if (name && !genres.includes(name)) genres.push(name)
    })

    const studios = []
    $('a[href*="/studio/"], a[href*="/estudio/"]').each((i, el) => {
      const name = clean($(el).text())
      if (name && !studios.includes(name)) studios.push(name)
    })

    const episodes = []
    const seenEpisodes = new Set()

    $('a[href]').each((i, el) => {
      const href = $(el).attr('href') || ''
      const text = clean($(el).text())
      const full = absolute(href, url)

      if (!full || !text || !full.startsWith(BASE)) return

      const isEpisode = /cap[ií]tulo|episodio|episode|^ver\s*\d+|^\d+\s*$/i.test(text) ||
        /\/\d+\/?$/.test(href)

      if (isEpisode && !seenEpisodes.has(full) && full !== url) {
        seenEpisodes.add(full)
        episodes.push({
          title: text,
          url: full
        })
      }
    })

    const related = parseCards($, '.anime__details__widget, .anime__details__related, .related, .temporadas, body')
      .filter(item => item.url !== url)

    return {
      title,
      alternativeTitle: clean(
        $('.anime__details__title h2').first().text() ||
        $('[itemprop="alternateName"]').first().text()
      ) || null,
      url,
      slug: url.replace(/\/$/, '').split('/').pop(),
      image,
      description,
      type: getLabelValue($, 'Tipo'),
      genres,
      studios,
      season: getLabelValue($, 'Temporada'),
      languages: getLabelValue($, 'Idiomas'),
      totalEpisodes: getLabelValue($, 'Episodios'),
      duration: getLabelValue($, 'Duracion') || getLabelValue($, 'Duración'),
      releaseDate: getLabelValue($, 'Emitido'),
      status: getLabelValue($, 'Estado'),
      quality: getLabelValue($, 'Calidad'),
      score: getLabelValue($, 'Puntuación') || getLabelValue($, 'Puntuacion'),
      episodes,
      related
    }
  }

  const getListing = async path => {
    const $ = await request(absolute(path))
    const results = parseCards($, 'body')

    return {
      title: clean($('title').text()),
      source: absolute(path),
      total: results.length,
      results
    }
  }

  const extractMedia = ($, url) => {
    const downloads = []
    const seen = new Set()

    const add = (src, type, name = null) => {
      if (!src) return

      src = src.trim()
        .replace(/\\\//g, '/')
        .replace(/\\u0026/g, '&')
        .replace(/&amp;/g, '&')

      if (src.startsWith('//')) src = 'https:' + src
      if (!/^https?:\/\//i.test(src)) return
      if (seen.has(src)) return

      seen.add(src)
      downloads.push({
        name,
        type,
        url: src
      })
    }

    $('video[src], video source[src], source[src]').each((i, el) => {
      add(
        absolute($(el).attr('src'), url),
        'video',
        $(el).attr('label') || $(el).attr('res') || null
      )
    })

    $('a[href]').each((i, el) => {
      const href = $(el).attr('href')
      const text = clean($(el).text())

      if (href && /\.(mp4|m3u8|mpd|mkv|webm)(\?|$)/i.test(href)) {
        add(absolute(href, url), 'direct', text || null)
      }
    })

    $('iframe[src]').each((i, el) => {
      add(
        absolute($(el).attr('src'), url),
        'embed',
        clean($(el).attr('title') || $(el).attr('name')) || null
      )
    })

    $('script').each((i, el) => {
      const script = $(el).html() || ''
      const matches = script.match(/https?:\\?\/\\?\/[^"'\\\s<>]+/g) || []

      for (const match of matches) {
        const decoded = match
          .replace(/\\\//g, '/')
          .replace(/\\u0026/g, '&')
          .replace(/&amp;/g, '&')

        if (/\.(mp4|m3u8|mpd|mkv|webm)(\?|$)/i.test(decoded)) {
          add(decoded, 'direct')
        }
      }
    })

    return downloads
  }

  app.get('/anime/search/jkanime', async (req, res) => {
    try {
      const q = clean(req.query.q)
      const page = Math.max(1, parseInt(req.query.page) || 1)

      if (!q) {
        return res.status(400).json({
          status: false,
          error: 'Falta el parámetro q'
        })
      }

      const url = `${BASE}/buscar/${encodeURIComponent(q)}${page > 1 ? `/${page}` : ''}`
      const $ = await request(url)
      const results = parseCards($, '.page_directorio')

      res.json({
        status: true,
        query: q,
        page,
        total: results.length,
        source: url,
        results
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })

  app.get('/anime/detail/jkanime', async (req, res) => {
    try {
      const input = clean(req.query.url || req.query.slug)

      if (!input) {
        return res.status(400).json({
          status: false,
          error: 'Falta el parámetro url o slug'
        })
      }

      const url = input.startsWith('http')
        ? input
        : absolute('/' + input.replace(/^\/+/, '').replace(/\/?$/, '/'))

      if (!url.startsWith(BASE + '/')) {
        return res.status(400).json({
          status: false,
          error: 'URL de JkAnime inválida'
        })
      }

      const $ = await request(url)
      const data = parseDetail($, url)

      if (!data.title) {
        return res.status(404).json({
          status: false,
          error: 'No se encontró el anime'
        })
      }

      res.json({
        status: true,
        data
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })

  app.get('/anime/recientes/jkanime', async (req, res) => {
    try {
      const data = await getListing('/')
      res.json({
        status: true,
        ...data
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })

  app.get('/anime/estrenos/jkanime', async (req, res) => {
    try {
      const data = await getListing('/estrenos')
      res.json({
        status: true,
        ...data
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })

  app.get('/anime/top/jkanime', async (req, res) => {
    try {
      const data = await getListing('/top')
      res.json({
        status: true,
        ...data
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })

  app.get('/anime/horario/jkanime', async (req, res) => {
    try {
      const $ = await request(absolute('/horario'))
      const results = []

      $('.horario, .schedule, .programacion, .day, .anime__item').each((i, el) => {
        const node = $(el)
        const day = clean(node.find('h2,h3,h4,.title,.day-title').first().text()) || null
        const items = parseCards($, el)

        if (items.length) {
          results.push({
            day,
            animes: items
          })
        }
      })

      res.json({
        status: true,
        source: absolute('/horario'),
        results
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })

  app.get('/anime/episode/jkanime', async (req, res) => {
    try {
      const input = clean(req.query.url)

      if (!input) {
        return res.status(400).json({
          status: false,
          error: 'Falta el parámetro url'
        })
      }

      const url = input.startsWith('http')
        ? input
        : absolute('/' + input.replace(/^\/+/, ''))

      if (!url.startsWith(BASE + '/')) {
        return res.status(400).json({
          status: false,
          error: 'URL de JkAnime inválida'
        })
      }

      const $ = await request(url)
      const servers = extractMedia($, url)

      res.json({
        status: true,
        title: clean($('title').text()),
        source: url,
        total: servers.length,
        servers
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })

  app.get('/anime/dl/jkanime', async (req, res) => {
    try {
      const input = clean(req.query.url)

      if (!input) {
        return res.status(400).json({
          status: false,
          error: 'Falta el parámetro url'
        })
      }

      const url = input.startsWith('http')
        ? input
        : absolute('/' + input.replace(/^\/+/, ''))

      if (!url.startsWith(BASE + '/')) {
        return res.status(400).json({
          status: false,
          error: 'URL de JkAnime inválida'
        })
      }

      const $ = await request(url)
      const downloads = extractMedia($, url)

      res.json({
        status: true,
        title: clean($('title').text()),
        source: url,
        total: downloads.length,
        downloads
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })
}