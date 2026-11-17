module.exports = function (app) {
  const { Impit } = require('impit') // npm install impit

  const BASE = 'https://www.animedbs.online'

  // Cliente con huella TLS de Chrome real
  const browser = new Impit({ browser: 'chrome' })

  const HDR = {
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'accept-language': 'es-ES,es;q=0.9,en;q=0.8'
  }

  const decodeHtml = s => String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .trim()

  const absolute = u => {
    if (!u) return null
    if (/^https?:\/\//i.test(u)) return u
    if (u.startsWith('//')) return 'https:' + u
    return BASE + (u.startsWith('/') ? u : '/' + u)
  }

  function parseResults(html) {
    const parts = html.split(/<div\s+class="catalog-item"\s+data-series-id="/)
    parts.shift()
    const results = []
    for (const chunk of parts) {
      const id = chunk.match(/^(\d+)"/)?.[1]
      if (!id) continue
      const block = chunk.split('</article>')[0]

      const href  = block.match(/<a\s+[^>]*href="([^"]+)"/)?.[1]
      const title =
        decodeHtml(block.match(/title="([^"]+)"/)?.[1] || '') ||
        decodeHtml(block.match(/<h2>([^<]+)<\/h2>/)?.[1] || '') ||
        decodeHtml(block.match(/<img[^>]+alt="([^"]*)"/)?.[1] || '')

      const imgSrc = block.match(/<img[^>]*?\ssrc="([^"]+)"/)?.[1]
      const image  = absolute(imgSrc)

      const type   = decodeHtml(block.match(/<div class="typez [^"]*">([^<]+)<\/div>/)?.[1] || '')
      const status = decodeHtml(block.match(/<span class="epx">([^<]+)<\/span>/)?.[1] || '')

      const langs = []
      for (const m of block.matchAll(/language-badge-([a-z0-9_]+)/g)) {
        langs.push(m[1].toUpperCase())
      }

      const url  = absolute(href)
      const slug = href?.match(/\/anime\/([^\/]+)\/?$/)?.[1] || null

      results.push({
        id: Number(id),
        title,
        slug,
        url,
        image,
        type:      type   || null,
        status:    status || null,
        languages: [...new Set(langs)]
      })
    }
    return results
  }

  function parsePagination(html) {
    const m = html.match(/<span class="page-count">(\d+)\s*\/\s*(\d+)<\/span>/)
    return m ? { page: Number(m[1]), totalPages: Number(m[2]) } : { page: 1, totalPages: 1 }
  }

  app.get('/anime/search/animedbs1', async (req, res) => {
    try {
      const { q, s, url, page } = req.query
      const term = q || s

      let target
      if (url) {
        if (!/animedbs\.online/i.test(url)) {
          return res.json({ status: false, message: 'URL debe ser de animedbs.online' })
        }
        target = url.startsWith('http') ? url : BASE + url
        if (page && !/[?&]page=/.test(target)) {
          target += (target.includes('?') ? '&' : '?') + 'page=' + page
        }
      } else if (term) {
        const p = page ? `&page=${page}` : ''
        target = `${BASE}/?s=${encodeURIComponent(term)}${p}`
      } else {
        return res.json({ status: false, message: 'Falta ?q= (búsqueda) o ?url=' })
      }

      // 🔑 Aquí está el cambio: usamos impit en vez de fetch
      const response = await browser.fetch(target, {
        headers: HDR,
        redirect: 'follow'
      })

      if (!response.ok) {
        return res.json({ status: false, message: `HTTP ${response.status} al consultar animedbs` })
      }

      const html    = await response.text()
      const results = parseResults(html)
      const pg      = parsePagination(html)

      return res.json({
        status: true,
        query:  term || null,
        source: target,
        page:       pg.page,
        totalPages: pg.totalPages,
        total:      results.length,
        results
      })
    } catch (e) {
      return res.json({ status: false, message: e.message })
    }
  })
}