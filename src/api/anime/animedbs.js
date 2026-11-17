
module.exports = function (app) {
  const { JSDOM } = require('jsdom')
  const cheerio = require('cheerio')
  const { CookieJar } = require('tough-cookie')
  const BASE = 'https://animedbs.online'

  const HDR = {
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'accept-language': 'es-ES,es;q=0.9,en;q=0.8',
    'cache-control': 'no-cache',
    'pragma': 'no-cache',
    'upgrade-insecure-requests': '1',
    'sec-ch-ua': '"Chromium";v="125", "Google Chrome";v="125", "Not.A/Brand";v="24"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'sec-fetch-dest': 'document',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'none',
    'sec-fetch-user': '?1'
  }

  const absolute = u => {
    if (!u) return null
    try {
      return new URL(u, BASE).href
    } catch {
      return null
    }
  }

  function validUrl(value) {
    try {
      const parsed = new URL(value, BASE)
      if (!['animedbs.online', 'www.animedbs.online'].includes(parsed.hostname)) return null
      return parsed.href
    } catch {
      return null
    }
  }

  function clean(text) {
    return String(text || '').replace(/\s+/g, ' ').trim()
  }

  async function request(target) {
    const jar = new CookieJar()

    const saveCookies = async response => {
      const cookies = response.headers.getSetCookie?.() || []
      for (const cookie of cookies) {
        await jar.setCookie(cookie, response.url || BASE)
      }
    }

    const first = await fetch(BASE + '/', {
      headers: {
        ...HDR,
        referer: BASE + '/',
        'sec-fetch-site': 'none'
      },
      redirect: 'follow'
    })

    await saveCookies(first)

    const getHeaders = async (referer, site = 'same-origin') => ({
      ...HDR,
      referer,
      cookie: await jar.getCookieString(target),
      'sec-fetch-site': site
    })

    const response = await fetch(target, {
      method: 'GET',
      headers: await getHeaders(BASE + '/'),
      redirect: 'follow'
    })

    await saveCookies(response)

    if (response.status === 403) {
      const retry = await fetch(target, {
        method: 'GET',
        headers: {
          ...await getHeaders(BASE + '/'),
          'cache-control': 'max-age=0'
        },
        redirect: 'follow'
      })

      await saveCookies(retry)
      return retry
    }

    return response
  }

  async function getPage(target) {
    const response = await request(target)

    if (!response.ok) {
      const error = new Error(`HTTP ${response.status} al consultar AnimeDBS`)
      error.code = response.status
      error.source = target
      throw error
    }

    return {
      html: await response.text(),
      source: response.url || target
    }
  }

  function parseResults(html) {
    const $ = cheerio.load(html)
    const results = []

    $('.catalog-item[data-series-id]').each((_, item) => {
      const el = $(item)
      const id = el.attr('data-series-id')
      if (!id) return

      const href = el.find('a[href]').first().attr('href')
      const title =
        el.find('[title]').first().attr('title') ||
        el.find('h2').first().text().trim() ||
        el.find('img[alt]').first().attr('alt') || ''

      const image = absolute(
        el.find('img').first().attr('data-src') ||
        el.find('img').first().attr('src')
      )

      const type = clean(el.find('.typez').first().text())
      const status = clean(el.find('.epx').first().text())
      const langs = []

      el.find('[class]').each((_, badge) => {
        const classes = $(badge).attr('class') || ''
        for (const match of classes.matchAll(/language-badge-([a-z0-9_]+)/gi)) {
          langs.push(match[1].toUpperCase())
        }
      })

      results.push({
        id: Number(id),
        title: clean(title),
        slug: href?.match(/\/anime\/([^/]+)\/?$/)?.[1] || null,
        url: absolute(href),
        image,
        type: type || null,
        status: status || null,
        languages: [...new Set(langs)]
      })
    })

    return results
  }

  function parsePagination(html) {
    const dom = new JSDOM(html)
    const text = dom.window.document.querySelector('.page-count')?.textContent || ''
    const m = text.match(/(\d+)\s*\/\s*(\d+)/)
    dom.window.close()

    return m
      ? { page: Number(m[1]), totalPages: Number(m[2]) }
      : { page: 1, totalPages: 1 }
  }

  function parseLatest(html) {
    const $ = cheerio.load(html)
    const results = []
    const seen = new Set()

    let container = null

    $('h1,h2,h3,h4').each((_, heading) => {
      if (/últimos episodios/i.test(clean($(heading).text()))) {
        container = $(heading).parent()
        for (let i = 0; i < 4 && container.length; i++) {
          if (container.find('a[href]').length >= 3) break
          container = container.parent()
        }
        return false
      }
    })

    const root = container?.length ? container : $('body')

    root.find('a[href]').each((_, anchor) => {
      const el = $(anchor)
      const href = el.attr('href')
      const url = absolute(href)
      if (!url || seen.has(url)) return

      const title = clean(el.attr('title') || el.text())
      if (!title || !/episodio|episode|capitulo|capítulo/i.test(title)) return

      if (url.includes('/anime/')) return

      seen.add(url)

      const card = el.closest('article, .item, .episode-item, .bs, .result-item, li, .swiper-slide')
      const scope = card.length ? card : el.parent()

      results.push({
        title,
        url,
        image: absolute(
          scope.find('img').first().attr('data-src') ||
          scope.find('img').first().attr('src')
        ),
        episode: title.match(/episodio\s*(\d+)/i)?.[1] ||
          title.match(/cap[ií]tulo\s*(\d+)/i)?.[1] || null,
        anime: clean(
          scope.find('.tt, .title, .name, h2, h3').first().text()
        ) || null,
        type: clean(scope.find('.typez').first().text()) || null,
        language: [...new Set(
          (scope.attr('class') || '').match(/language-badge-([a-z0-9_]+)/gi) || []
        )]
      })
    })

    return results
  }

  function parseDetail(html, source) {
    const $ = cheerio.load(html)

    const title = clean($('h1').first().text())
    const image = absolute(
      $('.poster img, .anime-image img, .thumb img, .cover img').first().attr('data-src') ||
      $('.poster img, .anime-image img, .thumb img, .cover img').first().attr('src') ||
      $('meta[property="og:image"]').attr('content')
    )

    const description =
      clean($('.entry-content .description, .synopsis, .description, .summary, .entry-content').first().text()) ||
      clean($('meta[name="description"]').attr('content'))

    const meta = {}
    const selectors = [
      '.info-content li',
      '.anime-info li',
      '.data li',
      '.infomation li',
      '.info-list li',
      '.spe span'
    ]

    for (const selector of selectors) {
      $(selector).each((_, el) => {
        const text = clean($(el).text())
        const match = text.match(/^([^:：]+)[:：]\s*(.+)$/)
        if (match) meta[clean(match[1])] = clean(match[2])
      })
    }

    $('dt').each((_, el) => {
      const key = clean($(el).text())
      const value = clean($(el).next('dd').text())
      if (key && value) meta[key] = value
    })

    const genres = []
    $('.genres a, .genre a, .genxed a, a[href*="/genre/"]').each((_, el) => {
      const name = clean($(el).text())
      if (name && !genres.includes(name)) genres.push(name)
    })

    const episodes = []
    const seen = new Set()

    $('a[href]').each((_, el) => {
      const href = $(el).attr('href')
      const url = absolute(href)
      const name = clean($(el).text())

      if (!url || !name || url.includes('/anime/')) return
      if (!/episodio|episode|capitulo|capítulo|eps?\s*\d+/i.test(name)) return
      if (seen.has(url)) return

      seen.add(url)

      episodes.push({
        title: name,
        episode: name.match(/(?:episodio|episode|cap[ií]tulo|eps?)\s*(\d+)/i)?.[1] || null,
        url
      })
    })

    return {
      title,
      slug: source.match(/\/anime\/([^/]+)/)?.[1] || null,
      url: source,
      image,
      rating: clean($('.rating, .score, .rating-value').first().text()) ||
        clean($('[itemprop="ratingValue"]').attr('content')) || null,
      description,
      metadata: meta,
      genres,
      totalEpisodes: episodes.length,
      episodes
    }
  }

  function parseEpisode(html, source) {
    const $ = cheerio.load(html)

    const title = clean($('h1').first().text()) ||
      clean($('meta[property="og:title"]').attr('content'))

    const animeLink = $('a[href*="/anime/"]').filter((_, el) => {
      return clean($(el).text()).length > 0
    }).first()

    const servers = []
    const downloads = []
    const seen = new Set()

    $('iframe, video, source').each((_, el) => {
      const url = absolute(
        $(el).attr('src') ||
        $(el).attr('data-src') ||
        $(el).attr('data-lazy-src')
      )

      if (url && !seen.has(url)) {
        seen.add(url)
        servers.push({
          name: $(el).attr('title') || $(el).attr('data-server') || 'Reproductor',
          url,
          type: el.tagName
        })
      }
    })

    $('a[href]').each((_, el) => {
      const href = $(el).attr('href')
      const url = absolute(href)
      const name = clean($(el).text())

      if (!url || !name) return

      if (/mega|mediafire|terabox|filemon|hgcloud|directo|voe|streamtape/i.test(name + ' ' + url)) {
        downloads.push({
          name,
          url,
          quality: clean($(el).closest('p, li, div').text()).match(/1080p|720p|480p|360p/i)?.[0] || null
        })
      }
    })

    const downloadSections = parseDownloads(html)

    return {
      title,
      url: source,
      anime: {
        title: clean(animeLink.text()) || null,
        url: absolute(animeLink.attr('href'))
      },
      player: servers,
      downloads: downloadSections.length ? downloadSections : downloads,
      navigation: {
        previous: absolute($('a:contains("Anterior")').attr('href')),
        next: absolute($('a:contains("Siguiente")').attr('href'))
      }
    }
  }

  function parseDownloads(html) {
    const $ = cheerio.load(html)
    const results = []
    const seen = new Set()

    let section = null

    $('h1,h2,h3,h4').each((_, heading) => {
      if (/descargar/i.test(clean($(heading).text()))) {
        section = $(heading).parent()
        for (let i = 0; i < 4 && section.length; i++) {
          if (section.find('a[href]').length) break
          section = section.parent()
        }
        return false
      }
    })

    if (!section?.length) {
      section = $('body')
    }

    let currentQuality = null

    section.find('h1,h2,h3,h4,h5,p,a,li').each((_, el) => {
      const element = $(el)
      const text = clean(element.text())

      if (/^(1080p|720p|480p|360p|mp4|mp4 latino)$/i.test(text)) {
        currentQuality = text
      }

      if (el.tagName !== 'a') return

      const url = absolute(element.attr('href'))
      const name = clean(element.attr('title') || text)

      if (!url || !name || seen.has(url)) return
      if (/javascript:|mailto:|#/.test(url)) return

      const host = new URL(url).hostname

      if (host === 'animedbs.online' || host === 'www.animedbs.online') return
      if (!/mega|mediafire|terabox|filemon|hgcloud|voe|drive|directo|stream/i.test(name + ' ' + host)) return

      seen.add(url)

      results.push({
        server: name,
        quality: currentQuality,
        url
      })
    })

    return results
  }

  function parseCalendar(html, day) {
    const $ = cheerio.load(html)
    const results = []
    const seen = new Set()

    let currentDay = null

    $('h1,h2,h3,h4,a').each((_, el) => {
      const element = $(el)
      const tag = el.tagName
      const text = clean(element.text())

      if (/^(lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo|hoy)/i.test(text)) {
        currentDay = text
      }

      if (tag !== 'a') return

      const url = absolute(element.attr('href'))
      if (!url || url.includes('/anime/') || seen.has(url)) return

      const title = clean(element.attr('title') || text)
      if (!/episodio|episode|cap[ií]tulo/i.test(title)) return

      if (day && currentDay && !currentDay.toLowerCase().includes(day.toLowerCase())) return

      seen.add(url)

      const card = element.closest('article, li, .item, .episode-item, .swiper-slide')
      const scope = card.length ? card : element.parent()

      results.push({
        title,
        url,
        day: currentDay,
        image: absolute(
          scope.find('img').first().attr('data-src') ||
          scope.find('img').first().attr('src')
        )
      })
    })

    return results
  }

  function errorResponse(res, e) {
    return res.json({
      status: false,
      code: e.code || null,
      message: e.message || 'Error desconocido',
      source: e.source || null
    })
  }

  // SEARCH
  app.get('/anime/search/animedbs1', async (req, res) => {
    try {
      const { q, s, url, page } = req.query
      const term = q || s
      let target

      if (url) {
        const parsed = validUrl(url)

        if (!parsed) {
          return res.json({
            status: false,
            message: 'URL debe ser de animedbs.online'
          })
        }

        const parsedUrl = new URL(parsed)

        if (page) parsedUrl.searchParams.set('page', page)
        target = parsedUrl.href
      } else if (term) {
        target = `${BASE}/?s=${encodeURIComponent(term)}`
        if (page) target += `&page=${encodeURIComponent(page)}`
      } else {
        return res.json({
          status: false,
          message: 'Falta ?q= (búsqueda) o ?url='
        })
      }

      const { html, source } = await getPage(target)
      const results = parseResults(html)
      const pg = parsePagination(html)

      return res.json({
        status: true,
        query: term || null,
        source,
        page: pg.page,
        totalPages: pg.totalPages,
        total: results.length,
        results
      })
    } catch (e) {
      return errorResponse(res, e)
    }
  })

  // LATEST EPISODES
  app.get('/anime/latest/animedbs1', async (req, res) => {
    try {
      const target = req.query.url
        ? validUrl(req.query.url)
        : BASE + '/'

      if (!target) {
        return res.json({
          status: false,
          message: 'URL debe ser de animedbs.online'
        })
      }

      const { html, source } = await getPage(target)
      const results = parseLatest(html)

      return res.json({
        status: true,
        source,
        total: results.length,
        results
      })
    } catch (e) {
      return errorResponse(res, e)
    }
  })

  // ANIME DETAIL
  app.get('/anime/detail/animedbs1', async (req, res) => {
    try {
      const { url, slug } = req.query
      let target

      if (url) {
        target = validUrl(url)
      } else if (slug) {
        target = validUrl(`/anime/${encodeURIComponent(slug)}/`)
      }

      if (!target) {
        return res.json({
          status: false,
          message: 'Falta ?slug= o ?url= de AnimeDBS'
        })
      }

      const { html, source } = await getPage(target)
      const result = parseDetail(html, source)

      if (!result.title) {
        return res.json({
          status: false,
          message: 'No se pudo encontrar el anime',
          source
        })
      }

      return res.json({
        status: true,
        result
      })
    } catch (e) {
      return errorResponse(res, e)
    }
  })

  // EPISODE DETAIL
  app.get('/anime/episode/animedbs1', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: 'Falta ?url='
        })
      }

      const target = validUrl(url)

      if (!target) {
        return res.json({
          status: false,
          message: 'URL debe ser de animedbs.online'
        })
      }

      const { html, source } = await getPage(target)
      const result = parseEpisode(html, source)

      return res.json({
        status: true,
        result
      })
    } catch (e) {
      return errorResponse(res, e)
    }
  })

  // DOWNLOAD LINKS
  app.get('/anime/download/animedbs1', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: 'Falta ?url='
        })
      }

      const target = validUrl(url)

      if (!target) {
        return res.json({
          status: false,
          message: 'URL debe ser de animedbs.online'
        })
      }

      const { html, source } = await getPage(target)
      const results = parseDownloads(html)

      return res.json({
        status: true,
        source,
        total: results.length,
        results
      })
    } catch (e) {
      return errorResponse(res, e)
    }
  })

  // RELEASE CALENDAR
  app.get('/anime/calendar/animedbs1', async (req, res) => {
    try {
      const target = req.query.url
        ? validUrl(req.query.url)
        : BASE + '/calendario'

      if (!target) {
        return res.json({
          status: false,
          message: 'URL debe ser de animedbs.online'
        })
      }

      const { html, source } = await getPage(target)
      const results = parseCalendar(html, req.query.day)

      return res.json({
        status: true,
        source,
        day: req.query.day || null,
        total: results.length,
        results
      })
    } catch (e) {
      return errorResponse(res, e)
    }
  })
}
