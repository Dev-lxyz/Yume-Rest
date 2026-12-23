import { Impit } from 'impit'
import * as cheerio from 'cheerio'

export default function (app) {

  const BASE = 'https://duckduckgo.com'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/161.0.0.0 Mobile Safari/537.36'

  const client = new Impit({
    browser: 'chrome',
    headers: {
      'User-Agent': UA,
      'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8'
    }
  })

  async function request(url) {
    const res = await client.fetch(url, {
      method: 'GET',
      headers: {
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
        'Upgrade-Insecure-Requests': '1'
      },
      redirect: 'follow'
    })

    return {
      status: res.status,
      body: await res.text()
    }
  }

  function extractURL(raw) {
    try {
      const url = new URL(raw, BASE)

      if (url.hostname.endsWith('duckduckgo.com')) {
        const redirected = url.searchParams.get('uddg')
        if (redirected) return redirected
      }

      return url.href
    } catch {
      return null
    }
  }

  function extractResults(html) {
    const $ = cheerio.load(html)
    const results = []

    $('.result').each((_, element) => {
      const item = $(element)
      const link = item.find('.result__a').first()
      const snippet = item.find('.result__snippet').first()
      const rawUrl = link.attr('href')

      const title = link.text().trim()
      const url = rawUrl ? extractURL(rawUrl) : null

      if (!title || !url) return

      let displayUrl = item.find('.result__url').first().text().trim()

      if (!displayUrl) {
        try {
          displayUrl = new URL(url).hostname
        } catch {
          displayUrl = null
        }
      }

      results.push({
        title,
        url,
        display_url: displayUrl,
        snippet: snippet.length ? snippet.text().trim() : null
      })
    })

    return results
  }

  async function search(query, limit = 10) {
    limit = Math.max(1, Math.min(Number(limit) || 10, 50))

    const encoded = encodeURIComponent(query)

    const primary = await request(`${BASE}/?q=${encoded}`)

    let results = extractResults(primary.body)
    let source = 'duckduckgo.com'
    let httpStatus = primary.status

    if (!results.length) {
      const fallback = await request(
        `https://html.duckduckgo.com/html/?q=${encoded}`
      )

      results = extractResults(fallback.body)
      source = 'html.duckduckgo.com'
      httpStatus = fallback.status
    }

    if (httpStatus >= 400) {
      const error = new Error(`DuckDuckGo HTTP ${httpStatus}`)
      error.status = httpStatus
      throw error
    }

    return {
      source,
      query,
      total: results.length,
      results: results.slice(0, limit)
    }
  }

  app.get('/search/duckduckgo', async (req, res) => {
    try {
      const query = req.query.q || req.query.query
      const { limit = 10 } = req.query

      if (!query) {
        return res.status(400).json({
          status: false,
          code: 400,
          message: 'El parámetro ?q= o ?query= es obligatorio'
        })
      }

      const started = Date.now()
      const result = await search(String(query), limit)

      return res.json({
        status: true,
        code: 200,
        query: result.query,
        source: result.source,
        total: result.total,
        time_ms: Date.now() - started,
        data: result.results
      })

    } catch (err) {
      const code = err.status || 500

      return res.status(code).json({
        status: false,
        code,
        message: err.message
      })
    }
  })

}