/*
 * APKPure Search
 * Base  : https://apkpure.net
 * Route : GET /search/apkpure
 *
 * Author original: xDonzCode
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')

  const BASE = 'https://apkpure.net'

  const HEADERS = {
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'accept-language': 'en-US,en;q=0.9,id;q=0.8',
    'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
    'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'sec-fetch-dest': 'document',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'none',
    'upgrade-insecure-requests': '1'
  }

  const client = axios.create({
    timeout: 30000,
    headers: HEADERS,
    validateStatus: () => true,
    transformResponse: [v => v]
  })

  // ─── Cache 10 min ───
  const cache = new Map()
  const CACHE_TTL = 10 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  async function fetchHtml(url) {
    const { data } = await client.get(url)
    return cheerio.load(String(data))
  }

  async function cmdSearch(keyword) {
    const url = `${BASE}/search?q=${encodeURIComponent(keyword)}`
    const $ = await fetchHtml(url)

    // ─── Featured (brand top result) ───
    let featured = null
    const $brand = $('.search-brand-container').first()

    if ($brand.length) {
      const $top = $brand.find('.brand-top').first()
      const href = $top.find('a.top').attr('href') || ''
      const img = $top.find('img.app-icon-img')
      const icon = img.attr('data-original') || img.attr('src') || ''

      const meta = {}
      $brand.find('.brand-middle li').each((_, li) => {
        const head = $(li).find('.head').text().trim()
        const desc = $(li).find('.desc').text().trim()
        const key = $(li).attr('data-dt-desc') || desc
        if (key) meta[key.toLowerCase()] = { head, desc }
      })

      const downloadUrl = $brand.find('.brand-bottom a').attr('href') || ''
      const banner = $brand.find('.brand-banner img').attr('data-original') || ''

      featured = {
        name: $top.find('a.top').text().trim(),
        package: $brand.find('.brand-bottom').attr('data-dt-pkg') || '',
        developer: $top.find('.developer').text().trim(),
        updated: $top.find('.time').text().trim(),
        icon,
        banner,
        url: href ? BASE + href : '',
        download_url: downloadUrl
          ? (downloadUrl.startsWith('http') ? downloadUrl : BASE + downloadUrl)
          : '',
        meta
      }
    }

    // ─── Lista de resultados ───
    const results = []
    $('.apk-list a.apk-item').each((_, el) => {
      const $el = $(el)
      const img = $el.find('.app-icon')
      const icon = img.attr('data-original') || img.attr('src') || ''
      const name = $el.find('.info .title').text().trim()
      const developer = $el.find('.info .dev').text().trim()
      const rating = $el.find('.info .stars').text().trim()
      const href = $el.attr('href') || ''
      const pkg = $el.attr('data-dt-pkg') || ''
      const searchSource = $el.attr('data-search-source') || ''

      if (name) {
        results.push({
          name,
          package: pkg,
          developer,
          rating: rating || null,
          url: href ? BASE + href : '',
          download_url: href ? `${BASE}${href}/download` : '',
          icon,
          search_source: searchSource
        })
      }
    })

    const h1 = $('.search-result-container h1').text().trim()
    const keywordFromPage = $('.search-result-container h1').attr('data-key') || keyword

    return {
      query: keyword,
      keyword_detected: keywordFromPage,
      title: h1,
      featured,
      total: results.length,
      results
    }
  }

  // ============================
  //  GET /search/apkpure
  // ============================
  app.get('/search/apkpure', async (req, res) => {
    try {
      const { q, query, keyword } = req.query
      const input = q || query || keyword

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      const cacheKey = input.toLowerCase().trim()
      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await cmdSearch(input)

      setCache(cacheKey, data)

      res.json({
        status: true,
        cached: false,
        data,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}