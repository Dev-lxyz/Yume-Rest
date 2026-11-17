
module.exports = function (app) {
  const { JSDOM } = require('jsdom')
  const BASE = 'https://www.animedbs.online'
  const { CookieJar } = require('tough-cookie')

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

  async function request(target) {
    const jar = new CookieJar()
    const getHeaders = async (referer, site = 'none') => ({
      ...HDR,
      referer,
      cookie: await jar.getCookieString(target),
      'sec-fetch-site': site
    })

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

    const response = await fetch(target, {
      method: 'GET',
      headers: await getHeaders(BASE + '/', 'same-origin'),
      redirect: 'follow'
    })

    await saveCookies(response)

    if (response.status === 403) {
      const retry = await fetch(target, {
        method: 'GET',
        headers: {
          ...await getHeaders(BASE + '/', 'same-origin'),
          'cache-control': 'max-age=0'
        },
        redirect: 'follow'
      })

      await saveCookies(retry)
      return retry
    }

    return response
  }

  function parseResults(html) {
    const dom = new JSDOM(html)
    const document = dom.window.document
    const items = document.querySelectorAll('.catalog-item[data-series-id]')
    const results = []

    for (const item of items) {
      const id = item.getAttribute('data-series-id')
      if (!id) continue

      const href = item.querySelector('a[href]')?.getAttribute('href')
      const title =
        item.querySelector('[title]')?.getAttribute('title') ||
        item.querySelector('h2')?.textContent?.trim() ||
        item.querySelector('img[alt]')?.getAttribute('alt') ||
        ''

      const img = item.querySelector('img')
      const image = absolute(img?.getAttribute('src'))
      const type = item.querySelector('.typez')?.textContent?.trim() || ''
      const status = item.querySelector('.epx')?.textContent?.trim() || ''
      const langs = []

      for (const el of item.querySelectorAll('[class]')) {
        const classes = el.getAttribute('class') || ''
        for (const match of classes.matchAll(/language-badge-([a-z0-9_]+)/gi)) {
          langs.push(match[1].toUpperCase())
        }
      }

      const url = absolute(href)
      const slug = href?.match(/\/anime\/([^\/]+)\/?$/)?.[1] || null

      results.push({
        id: Number(id),
        title,
        slug,
        url,
        image,
        type: type || null,
        status: status || null,
        languages: [...new Set(langs)]
      })
    }

    dom.window.close()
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

  app.get('/anime/search/animedbs1', async (req, res) => {
    try {
      const { q, s, url, page } = req.query
      const term = q || s
      let target

      if (url) {
        let parsed

        try {
          parsed = new URL(url, BASE)
        } catch {
          return res.json({
            status: false,
            message: 'URL inválida'
          })
        }

        if (
          parsed.hostname !== 'www.animedbs.online' &&
          parsed.hostname !== 'animedbs.online'
        ) {
          return res.json({
            status: false,
            message: 'URL debe ser de animedbs.online'
          })
        }

        target = parsed.href

        if (page) {
          parsed.searchParams.set('page', page)
          target = parsed.href
        }
      } else if (term) {
        target = `${BASE}/?s=${encodeURIComponent(term)}`
        if (page) target += `&page=${encodeURIComponent(page)}`
      } else {
        return res.json({
          status: false,
          message: 'Falta ?q= (búsqueda) o ?url='
        })
      }

      const response = await request(target)

      if (!response.ok) {
        const errorHtml = await response.text()
        return res.json({
          status: false,
          code: response.status,
          message: `HTTP ${response.status} al consultar AnimeDBS`,
          source: target,
          response: errorHtml.slice(0, 1500)
        })
      }

      const html = await response.text()
      const results = parseResults(html)
      const pg = parsePagination(html)

      return res.json({
        status: true,
        query: term || null,
        source: target,
        page: pg.page,
        totalPages: pg.totalPages,
        total: results.length,
        results
      })
    } catch (e) {
      return res.json({
        status: false,
        message: e.message
      })
    }
  })
}
