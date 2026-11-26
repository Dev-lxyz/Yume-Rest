module.exports = function (app) {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
  const BASE = 'https://es.uptodown.com/android'

  function slugify(s) {
    return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  }

  function decode(s = '') {
    return s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\\u0026/g, '&')
  }

  function extract(html, regex) {
    return decode(html.match(regex)?.[1] || '')
  }

  async function get(url) {
    return fetch(url, {
      headers: {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(12000)
    }).then(async r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.text()
    })
  }

  async function appInfo(nombre) {
    const slug = slugify(nombre)
    const urls = [
      `https://${slug}.uptodown.com/android`,
      `https://es.uptodown.com/android/${slug}`,
      `https://${slug}.es.uptodown.com/android`
    ]

    const pages = await Promise.allSettled(urls.map(get))
    const h = pages.find(x => x.status === 'fulfilled' && x.value.length > 5000)?.value || ''

    if (!h) return { nombre, slug, error: 'No se pudo obtener la página' }

    return {
      nombre,
      slug,
      url_app: urls[0],
      url_descargar: urls[0] + '/descargar',
      version: extract(h, /"softwareVersion"\s*:\s*"([^"]+)"/) || h.match(/version[^0-9]{0,20}(\d+\.\d+[\.\d]*)/i)?.[1] || '',
      rating: extract(h, /"ratingValue"\s*:\s*"?([0-9.]+)/),
      size: h.match(/(\d+(?:\.\d+)?\s?(?:MB|GB))/i)?.[0] || '',
      icon: extract(h, /og:image"\s+content="([^"]+)"/) || extract(h, /"image"\s*:\s*"([^"]+)"/),
      descripcion: extract(h, /og:description"\s+content="([^"]+)"/).slice(0, 200)
    }
  }

  app.get('/search/uptodown', async (req, res) => {
    const t0 = Date.now()
    try {
      const query = String(req.query.q || '').trim()
      const limit = Math.min(Math.max(parseInt(req.query.limit) || 5, 1), 15)
      if (!query) return res.json({ status: false, message: 'Falta el paramtero ?q= (término de búsqueda)'' })

      const html = await get(`${BASE}/search?query=${encodeURIComponent(query)}`)
      const keywords = extract(html, /<meta\s+name="keywords"\s+content="([^"]+)"/i)
      const nombres = [...new Set(keywords.split(',').map(s => s.trim()).filter(Boolean))].slice(0, limit)

      const resultados = await Promise.all(nombres.map(appInfo))

      res.json({
        status: true,
        data: {
          query,
          total: resultados.length,
          speed_ms: Date.now() - t0,
          resultados
        }
      })
    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })

  app.get('/download/uptodown', async (req, res) => {
    try {
      const url = String(req.query.url || '').trim()
      if (!url) return res.json({ status: false, message: 'Falta el parámetro url' })

      let target
      try {
        target = new URL(url)
      } catch {
        return res.json({ status: false, message: 'URL inválida' })
      }

      if (!/uptodown\.com$/i.test(target.hostname) && !/uptodown\.com$/i.test(target.hostname.replace(/^www\./, ''))) {
        return res.json({ status: false, message: 'URL Uptodown inválida' })
      }

      const page = target.href.replace(/\/+$/, '')
      const downloadPage = page.endsWith('/descargar') ? page : `${page}/descargar`
      const html = await get(downloadPage)

      const title = extract(html, /og:title"\s+content="([^"]+)"/) || html.match(/<title>(.*?)<\/title>/i)?.[1] || ''
      const icon = extract(html, /og:image"\s+content="([^"]+)"/)
      const version = extract(html, /"softwareVersion"\s*:\s*"([^"]+)"/)
      const size = html.match(/(\d+(?:\.\d+)?\s?(?:MB|GB))/i)?.[0] || ''

      const links = [...html.matchAll(/href=["']([^"']+)["']/gi)]
        .map(x => decode(x[1]))
        .map(x => {
          try { return new URL(x, downloadPage).href } catch { return '' }
        })
        .filter(x => x && /download|descargar/i.test(x) && !/uptodown\.com\/android\/descargar/i.test(x))

      const direct = [...new Set(links)]

      res.json({
        status: true,
        data: {
          title: decode(title.replace(/<[^>]+>/g, '').trim()),
          version,
          size,
          icon,
          url: page,
          download_page: downloadPage,
          links: direct
        }
      })
    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })
}