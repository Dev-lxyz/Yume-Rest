/*
 * Sticker Telegram Search
 * Base  : https://www.sigstick.com
 * Route : GET /search/sticker
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 *
 * Source : https://whatsapp.com/channel/0029VbDWBmtA89MamPba8q3f
 */

module.exports = function (app) {
  const axios = require('axios')

  const BASE = 'https://www.sigstick.com'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 15000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: { 'User-Agent': UA }
  })

  // ─── Cache de buildId (30 min) ───
  let buildCache = { id: null, at: 0 }
  const BUILD_TTL = 30 * 60 * 1000

  // ─── Cache de búsquedas (1 min) ───
  const searchCache = new Map()
  const SEARCH_TTL = 1 * 60 * 1000

  function getSearchCache(key) {
    const item = searchCache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { searchCache.delete(key); return null }
    return item.data
  }

  function setSearchCache(key, data) {
    searchCache.set(key, { data, exp: Date.now() + SEARCH_TTL })
  }

  setInterval(() => {
    const now = Date.now()
    for (const [k, v] of searchCache.entries()) {
      if (now > v.exp) searchCache.delete(k)
    }
    if (buildCache.id && now - buildCache.at > BUILD_TTL) {
      buildCache = { id: null, at: 0 }
    }
  }, 5 * 60 * 1000).unref?.()

  async function extractBuildId() {
    // Cache
    if (buildCache.id && Date.now() - buildCache.at < BUILD_TTL) {
      return buildCache.id
    }

    const res = await client.get(`${BASE}/stickers`)
    const html = typeof res.data === 'string' ? res.data : String(res.data)

    const m1 = html.match(/"buildId":"([a-zA-Z0-9_-]+)"/)
    if (m1?.[1]) {
      buildCache = { id: m1[1], at: Date.now() }
      return m1[1]
    }

    const m2 = html.match(/data-build-id="([a-zA-Z0-9_-]+)"/)
    if (m2?.[1]) {
      buildCache = { id: m2[1], at: Date.now() }
      return m2[1]
    }

    throw new Error('Build ID tidak ditemukan di halaman')
  }

  async function fetchStickers(keyword, buildId = null) {
    if (!keyword) throw new Error('Falta parametro ?q=')

    const id = buildId || await extractBuildId()
    const url = `${BASE}/_next/data/${id}/stickers.json`

    const headers = {
      'User-Agent': UA,
      'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
      'x-nextjs-data': '1',
      'Referer': `${BASE}/stickers?keyword=${encodeURIComponent(keyword)}`,
      'sec-ch-ua-mobile': '?1',
      'sec-ch-ua-platform': '"Android"'
    }

    const res = await client.get(url, {
      params: { keyword },
      headers
    })

    const data = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    const packs = data?.pageProps?.packs || []

    return {
      status: res.status,
      buildId: id,
      keyword,
      total: packs.length,
      packs: packs.map(p => ({
        id: p.id || null,
        title: p.title || null,
        status: p.status || null,
        telegramUrl: p.telegramUrl || null,
        slug: p.slug || null,
        cover: p.cover || p.image || null,
        stickers: p.stickers || p.count || null,
        author: p.author || null,
        raw: p
      }))
    }
  }

  // ============================
  //  GET /search/sticker
  // ============================
  app.get('/sticker/search/telegram', async (req, res) => {
    try {
      const { q, query, keyword, buildId } = req.query

      const kw = q || query || keyword
      if (!kw) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      // Cache por keyword
      const cacheKey = kw.toLowerCase().trim()
      const cached = getSearchCache(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          data: cached
        })
      }

      const started = Date.now()
      const result = await fetchStickers(kw, buildId)

      if (!result.packs.length) {
        return res.json({
          status: false,
          message: `No hay sticker packs para: ${kw}`,
          data: result,
          time_ms: Date.now() - started
        })
      }

      setSearchCache(cacheKey, result)

      res.json({
        status: true,
        cached: false,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      let msg = err.message
      if (err.response) {
        msg += ` (HTTP ${err.response.status})`
      }
      res.json({
        status: false,
        message: msg
      })
    }
  })

}