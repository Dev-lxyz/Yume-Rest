import { Impit } from 'impit'
import zlib from 'node:zlib'
import { promisify } from 'node:util'

const gunzip = promisify(zlib.gunzip)
const inflate = promisify(zlib.inflate)
const brotli = promisify(zlib.brotliDecompress)

export default function (app) {

  const BASE = 'https://duckduckgo.com'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/161.0.0.0 Mobile Safari/537.36'

  const client = new Impit({
    browser: 'chrome',
    proxy: undefined,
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
        'Accept-Encoding': 'gzip, deflate, br',
        'Upgrade-Insecure-Requests': '1'
      },
      redirect: 'follow'
    })

    const buffer = Buffer.from(await res.arrayBuffer())
    const encoding = res.headers.get('content-encoding')

    let decoded = buffer

    if (encoding === 'br') decoded = await brotli(buffer)
    else if (encoding === 'gzip') decoded = await gunzip(buffer)
    else if (encoding === 'deflate') decoded = await inflate(buffer)

    return {
      status: res.status,
      body: decoded.toString('utf8')
    }
  }

  function decodeHTML(value = '') {
    return value
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#x([0-9a-f]+);/gi, (_, code) =>
        String.fromCodePoint(parseInt(code, 16))
      )
      .replace(/&#([0-9]+);/g, (_, code) =>
        String.fromCodePoint(Number(code))
      )
  }

  function cleanHTML(value = '') {
    return decodeHTML(
      value
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/\s+/g, ' ')
    ).trim()
  }

  function extractURL(raw) {
    try {
      const url = new URL(decodeHTML(raw), BASE)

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
    const results = []

    const pattern =
      /<a\b([^>]*class=["'][^"']*\bresult__a\b[^"']*["'][^>]*)>([\s\S]*?)<\/a>/gi

    const matches = [...html.matchAll(pattern)]

    for (let i = 0; i < matches.length; i++) {
      const match = matches[i]
      const attributes = match[1]
      const title = cleanHTML(match[2])

      const href = attributes.match(/\bhref=["']([^"']+)["']/i)?.[1]
      const url = href ? extractURL(href) : null

      if (!title || !url) continue

      const start = match.index + match[0].length
      const end = matches[i + 1]?.index ?? html.length
      const section = html.slice(start, end)

      const snippetMatch = section.match(
        /class=["'][^"']*\bresult__snippet\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div|span|td)>/i
      )

      const displayURL = section.match(
        /class=["'][^"']*\bresult__url\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div|span)>/i
      )

      results.push({
        title,
        url,
        display_url: displayURL
          ? cleanHTML(displayURL[1])
          : new URL(url).hostname,
        snippet: snippetMatch
          ? cleanHTML(snippetMatch[1])
          : null
      })
    }

    return results
  }

  async function search(query, limit = 10) {
    limit = Math.max(1, Math.min(Number(limit) || 10, 50))

    const encoded = encodeURIComponent(query)

    const primary = await request(`${BASE}/?q=${encoded}`)

    let results = extractResults(primary.body)
    let source = 'duckduckgo.com'

    if (!results.length) {
      const fallback = await request(
        `https://html.duckduckgo.com/html/?q=${encoded}`
      )

      results = extractResults(fallback.body)
      source = 'html.duckduckgo.com'

      if (fallback.status >= 400) {
        throw new Error(`DuckDuckGo HTTP ${fallback.status}`)
      }
    }

    return {
      success: true,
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
          message: 'El parámetro q o query es obligatorio'
        })
      }

      const started = Date.now()
      const result = await search(String(query), limit)

      return res.json({
        status: true,
        query: result.query,
        source: result.source,
        total: result.total,
        time_ms: Date.now() - started,
        data: result.results
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}