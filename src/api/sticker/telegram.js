
import axios from 'axios'

const BASE = 'https://www.sigstick.com'
const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'
const BOT_TOKEN = '8215874999:AAGE83FQCc9b2A7MyAX2DHlK_VjnOoD322A'

export default function (app) {

  const client = axios.create({
    timeout: 15000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: { 'User-Agent': UA }
  })

  let buildCache = { id: null, at: 0 }
  const BUILD_TTL = 30 * 60 * 1000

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

  function getPackName(url) {
    const match = url.match(/addstickers\/([^/?]+)/)
    return match ? match[1] : null
  }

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

  app.get('/sticker/dl/telegram', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta "url"'
        })
      }

      const pack = getPackName(url)
      if (!pack) {
        return res.status(400).json({
          status: false,
          message: 'URL inválida'
        })
      }

      const { data } = await axios.get(
        `https://api.telegram.org/bot${BOT_TOKEN}/getStickerSet`,
        { params: { name: pack } }
      )

      if (!data.ok || !data.result.stickers.length) {
        throw new Error('Pack vacío o no encontrado')
      }

      const results = await Promise.all(
        data.result.stickers.map(async (s) => {
          const file = await axios.get(
            `https://api.telegram.org/bot${BOT_TOKEN}/getFile`,
            { params: { file_id: s.file_id } }
          )

          const filePath = file.data.result.file_path

          return {
            file_id: s.file_id,
            emoji: s.emoji || '',
            type: s.is_animated
              ? 'animated'
              : s.is_video
              ? 'video'
              : 'image',
            url: `https://api.telegram.org/file/bot${BOT_TOKEN}/${filePath}`
          }
        })
      )

      res.json({
        status: true,
        pack: data.result.title,
        total: results.length,
        result: results
      })

    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })

}
