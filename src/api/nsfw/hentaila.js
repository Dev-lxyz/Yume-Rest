
import axios from 'axios'
import * as cheerio from 'cheerio'

export default function (app) {
  const BASE = 'https://hentaila.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36'

  const HEADERS = {
    'user-agent': UA,
    accept: 'text/html'
  }

  async function getHTML(url, timeout = 15000) {
    const { data } = await axios.get(url, {
      headers: HEADERS,
      timeout,
      responseType: 'text'
    })
    return data
  }

  function clean(value) {
    return cheerio.load(`<div>${value || ''}</div>`)('div').text().trim()
  }

  function get(html, regex) {
    return html.match(regex)?.[1]?.trim() || '-'
  }

  function extractArrays(html, key) {
    const start = html.indexOf(`${key}:{SUB:[`)
    if (start === -1) return []

    const begin = html.indexOf('[', start)
    if (begin === -1) return []

    const items = []
    const regex = /\{\s*server:\s*"([^"]+)"\s*,\s*url:\s*"([^"]+)"\s*\}/g

    let match
    while ((match = regex.exec(html.slice(begin))) !== null) {
      items.push({
        server: match[1],
        url: match[2]
      })
    }

    return items
  }

  // BUSCAR
  app.get('/search/hentaila', async (req, res) => {
    const start = Date.now()

    try {
      const query = String(req.query.query || '').trim()
      if (!query) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro query'
        })
      }

      const html = await getHTML(
        `${BASE}/catalogo?search=${encodeURIComponent(query)}`
      )

      const $ = cheerio.load(html)
      const results = []

      $('article').each((i, el) => {
        const item = $(el)

        const title = item.find('h3').first().text().trim()
        const href = item.find('a[href*="/media/"]').first().attr('href')
        const cover = item.find('img').first().attr('src') ||
          item.find('img').first().attr('data-src')

        const type = item.text().match(/\b(OVA|TV|Movie|ONA|Special)\b/)?.[1] || '-'
        const desc = item.find('p.line-clamp-6').first().text().trim()

        if (!title || !href) return

        results.push({
          title,
          href: new URL(href, BASE).href,
          cover: cover ? new URL(cover, BASE).href : null,
          type,
          desc: desc || '-'
        })
      })

      return res.json({
        status: true,
        query,
        total: results.length,
        elapsed_ms: Date.now() - start,
        results
      })

    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })

  // DETALLES
  app.get('/hentaila/detail', async (req, res) => {
    const start = Date.now()

    try {
      const slug = String(req.query.slug || '').trim()
      if (!slug) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro slug'
        })
      }

      const url = `${BASE}/media/${encodeURIComponent(slug)}`
      const html = await getHTML(url)

      const title = get(html, /<h1[^>]*>(.*?)<\/h1>/s)
      const jpTitle = get(html, /<h2[^>]*>(.*?)<\/h2>/s)
      const desc = clean(get(html, /<meta name="description" content="([^"]+)"/))
      const cover = get(html, /property="og:image" content="([^"]+)"/)
      const backdrop = get(html, /src="(https:\/\/cdn\.hentaila\.com\/backdrops\/[^"]+)"/)

      const metaLine = html.match(
        /<div class="flex flex-wrap items-center gap-2 text-sm">([\s\S]*?)<\/div>/
      )?.[1] || ''

      const metaParts = [...metaLine.matchAll(/<span[^>]*>([^<]+)<\/span>/g)]
        .map(m => m[1].trim())

      const [type = '-', year = '-', season = '-', status = '-'] = metaParts

      const genres = [...html.matchAll(
        /href="\/catalogo\?genre=([^"]+)">([^<]+)<\/a>/g
      )].map(m => clean(m[2]))

      const rating = get(html, /text-2xl font-bold">([\d.]+)<\/div>/)
      const votes = get(html, /<span class="font-bold">(\d+)<\/span> Votos/)

      const episodes = []

      for (const m of html.matchAll(
        /href="\/media\/[^"]+\/(\d+)"[\s\S]{0,600}?src="(https:\/\/cdn\.hentaila\.com\/screenshots\/[^"]+)"/g
      )) {
        episodes.push({
          num: Number(m[1]),
          link: `${BASE}/media/${slug}/${m[1]}`,
          thumb: m[2]
        })
      }

      const eps = [...new Map(
        episodes.map(e => [e.num, e])
      ).values()].sort((a, b) => a.num - b.num)

      return res.json({
        status: true,
        elapsed_ms: Date.now() - start,
        data: {
          slug,
          title: clean(title),
          jpTitle: clean(jpTitle),
          type,
          year,
          season,
          status,
          genres,
          rating,
          votes,
          desc,
          cover,
          backdrop,
          episodes: eps,
          episodesCount: eps.length,
          url
        }
      })

    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })

  // EPISODIO
  app.get('/hentaila/episode', async (req, res) => {
    const start = Date.now()

    try {
      const slug = String(req.query.slug || '').trim()
      const ep = Number(req.query.ep)

      if (!slug || !Number.isInteger(ep) || ep < 1) {
        return res.status(400).json({
          status: false,
          message: 'Se requieren slug y ep válidos'
        })
      }

      const url = `${BASE}/media/${encodeURIComponent(slug)}/${ep}`
      const html = await getHTML(url, 12000)

      const title = get(html, /<meta property="og:title" content="([^"]+)"/)
      const desc = get(html, /<meta property="og:description" content="([^"]+)"/)
      const cover = get(html, /<meta property="og:image" content="([^"]+)"/)

      const embeds = extractArrays(html, 'embeds')
      const downloads = extractArrays(html, 'downloads')

      const iframe = html.match(/<iframe[^>]+src="([^"]+)"/i)?.[1] || null
      const epNum = Number(get(html, /Episodio (\d+)/)) || ep

      const prev = html.match(
        /href="\/media\/[^"]+\/(\d+)"[^>]*>[\s\S]{0,200}?Anterior/i
      )?.[1] || null

      const next = html.match(
        /href="\/media\/[^"]+\/(\d+)"[^>]*>[\s\S]{0,200}?Siguiente/i
      )?.[1] || null

      return res.json({
        status: true,
        elapsed_ms: Date.now() - start,
        data: {
          slug,
          episode: epNum,
          title: clean(title),
          desc: clean(desc),
          cover,
          servers: embeds,
          serversCount: embeds.length,
          downloads,
          downloadsCount: downloads.length,
          cdn: iframe ? {
            server: 'HentaiLa CDN',
            url: iframe
          } : null,
          prev: prev ? `${BASE}/media/${slug}/${prev}` : null,
          next: next ? `${BASE}/media/${slug}/${next}` : null,
          url
        }
      })

    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })

  // ÚLTIMOS
  app.get('/hentaila/latest', async (req, res) => {
    const start = Date.now()

    try {
      const limit = Math.max(1, Math.min(
        Number.parseInt(req.query.limit) || 20,
        50
      ))

      const html = await getHTML(`${BASE}/hub`)
      const $ = cheerio.load(html)

      const results = []
      const seen = new Set()

      $('a[href*="/media/"]').each((i, el) => {
        const link = $(el)
        const href = link.attr('href')
        if (!href) return

        const url = new URL(href, BASE).href
        const slug = url.match(/\/media\/([^/?#]+)/)?.[1]

        if (!slug || seen.has(slug)) return

        const card = link.closest('article, .card, .item, .media, .anime')
        const parent = card.length ? card : link.parent().parent()
        const img = parent.find('img').first()

        const image = img.attr('data-src') ||
          img.attr('data-lazy-src') ||
          img.attr('src') || ''

        const title = (
          parent.find('h2, h3, h4').first().text().trim() ||
          link.attr('title') ||
          link.attr('aria-label') ||
          link.text().trim()
        )

        const description = parent.find('p').first().text().trim()

        if (!title) return

        seen.add(slug)

        results.push({
          title,
          slug,
          url,
          image: image ? new URL(image, BASE).href : null,
          description: description || null
        })
      })

      const output = results.slice(0, limit)

      return res.json({
        status: true,
        total: output.length,
        elapsed_ms: Date.now() - start,
        results: output
      })

    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })
}
