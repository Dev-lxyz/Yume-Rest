/*
 * APKCombo Search
 * Base  : https://apkcombo.com
 * Route : GET /search/apkcombo
 *
 * Creator: xDonzCode
 * Source : https://whatsapp.com/channel/0029VbDT59vC1Fu4nO1w6t2d
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const BASE = 'https://apkcombo.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

  const HEADERS = {
    'User-Agent': UA,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'Referer': `${BASE}/id/`
  }

  const client = axios.create({
    timeout: 20000,
    headers: HEADERS,
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  function safeHtml(d) {
    return typeof d === 'string' ? d : String(d)
  }

  function parseAppText(raw) {
    if (!raw) return {}

    const lines = raw.split('\n').map(l => l.trim()).filter(Boolean)
    const name = lines[0] || null

    let developer = null, category = null, installs = null, rating = null, size = null

    for (const line of lines) {
      if (line.includes('·')) {
        const parts = line.split('·').map(p => p.trim())
        if (parts.length >= 2) {
          developer = parts[0]
          category = parts[1]
        }
      }

      const ratingMatch = line.match(/([\d,\.]+|N\/A)\s*★/)
      if (ratingMatch) rating = ratingMatch[1]

      const sizeMatch = line.match(/([\d\.,]+\s*(?:MB|GB|KB))/i)
      if (sizeMatch) size = sizeMatch[1]

      const instMatch = line.match(/([\d\.,]+\s*(?:M|jt|rb|K)\+)/i)
      if (instMatch) installs = instMatch[1]
    }

    return { name, developer, category, installs, rating, size }
  }

  async function apkcomboSearch(query) {
    if (!query) throw new Error('Falta parametro ?q=')

    const url = `${BASE}/id/search/${encodeURIComponent(query)}`
    const res = await client.get(url)

    if (res.status !== 200) throw new Error(`HTTP ${res.status}`)

    const $ = cheerio.load(safeHtml(res.data))
    const results = []
    const seen = new Set()

    $('a').each((_, el) => {
      const $a = $(el)
      const href = $a.attr('href') || ''

      if (!/^\/id\/[^\/]+\/[^\/]+\/?$/.test(href)) return
      if (/\/(topic|search|how-to-install)\//i.test(href)) return

      const fullLink = BASE + href
      if (seen.has(fullLink)) return
      seen.add(fullLink)

      const info = parseAppText($a.text())

      if (!info.name || !info.developer || !info.category) return

      let icon = $a.find('img').attr('data-src') || $a.find('img').attr('src') || null
      if (icon && (icon.endsWith('/1.gif') || icon.includes('placeholder'))) icon = null
      if (icon && !icon.startsWith('http')) icon = BASE + icon

      results.push({
        name: info.name,
        developer: info.developer,
        category: info.category,
        installs: info.installs,
        rating: info.rating,
        size: info.size,
        icon,
        link: fullLink
      })
    })

    return {
      creator: 'xDonzCode',
      query,
      total: results.length,
      results
    }
  }

  app.get('/search/apkcombo', async (req, res) => {
    try {
      const { q, query } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      const started = Date.now()
      const data = await apkcomboSearch(keyword)

      res.json({
        status: true,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}