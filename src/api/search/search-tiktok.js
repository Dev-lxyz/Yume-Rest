/*
 * TikTok Search
 * Base  : https://www.tiktok.com
 * Route : GET /search/tiktok
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const TIKTOK_COOKIE = 'sessionid=06d5142996012d3bf9f08329ce6f3c84; sessionid_ss=06d5142996012d3bf9f08329ce6f3c84; sid_tt=06d5142996012d3bf9f08329ce6f3c84; sid_guard=06d5142996012d3bf9f08329ce6f3c84%7C1786970478%7C15552000%7CSat%2C+13-Feb-2027+12%3A41%3A18+GMT; uid_tt=e2bd6c03288c8eef1aada277182e13938739a275763fc74031dd47de6f9c2828; uid_tt_ss=e2bd6c03288c8eef1aada277182e13938739a275763fc74031dd47de6f9c2828; ttwid=1%7C_w8dscyOeHOOyzxCIZCl8vqbhSjyvUryonqjyCNx-IQ%7C1786970485%7Cc632bb324680123544a030241a3ea649115b7a78ec1ccd67591bff2745a6dae5; s_v_web_id=verify_msx82qi7_1N1NvjG5_T6dM_4MvAU_AuTL_Il90MYe10dtF; tt_csrf_token=xPWhIe4T-cBmHmW609s1RIDpSZtbOITNrHrE; tt_chain_token=PsJObdh5DkJ+cGhZ1ZhyZg==; msToken=q5GOBCP2ysOmE3TeOQnTtiU8rOCB81wXM7It-YzHEiuzvaFsMkye-zb0VwCHYZhT4B0tr26BFihr5BnSv_X0roedntbhldMQWTAzI28YAAoLlboa-9FDAk1e7eptrwbcdg5Bo6vWFOn41sUUPafzo08u78ge8Es=; store-country-code=id; tt-target-idc=alisg'

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

  const HEADERS = {
    'User-Agent': UA,
    'Accept': 'application/json, text/plain, */*',
    'Accept-Language': 'en-US,en;q=0.9',
    'Referer': 'https://www.tiktok.com/',
    'Origin': 'https://www.tiktok.com',
    'Cookie': TIKTOK_COOKIE
  }

  const client = axios.create({
    timeout: 20000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: HEADERS
  })

  // Cache 1 min
  const cache = new Map()
  const CACHE_TTL = 1 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // Busca por API pública de TikTok (web search)
  async function searchTikTok(keyword, count = 12, offset = 0) {
    const url = 'https://www.tiktok.com/api/search/general/full/'

    const params = {
      keyword,
      count,
      offset,
      search_id: '',
      from_page: 'search',
      web_search_code: JSON.stringify({ tiktok_in_feed_middle: { code: 0 } })
    }

    const res = await client.get(url, { params })
    const json = safeJson(res.data)
    if (!json) throw new Error('Respuesta no JSON')

    const list = json.data || json.item_list || []
    return {
      total: list.length,
      list,
      cursor: json.cursor || json.extra?.now || null,
      has_more: json.has_more ?? false
    }
  }

  // ============================
  //  GET /search/tiktok
  // ============================
  app.get('/search/tiktok', async (req, res) => {
    try {
      const { q, query, keyword, count = 12, offset = 0 } = req.query
      const kw = q || query || keyword

      if (!kw) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?q='
        })
      }

      const lim = Math.min(Math.max(parseInt(count) || 12, 1), 30)
      const off = Math.max(parseInt(offset) || 0, 0)
      const cacheKey = `${kw}::${lim}::${off}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          query: kw,
          count: lim,
          offset: off,
          total: cached.length,
          data: cached
        })
      }

      const started = Date.now()
      const result = await searchTikTok(kw, lim, off)

      const items = result.list.map(item => {
        const it = item.item || item
        if (!it) return null

        const author = it.author || {}
        const stats = it.stats || {}
        const video = it.video || {}

        return {
          id: it.id,
          title: it.desc || it.title || null,
          create_time: it.createTime || null,
          duration: video.duration || null,
          region: it.locationCreated || null,
          stats: {
            views: stats.playCount ?? 0,
            likes: stats.diggCount ?? 0,
            comments: stats.commentCount ?? 0,
            shares: stats.shareCount ?? 0,
            saves: stats.collectCount ?? 0
          },
          author: {
            id: author.id || null,
            username: author.uniqueId || author.unique_id || null,
            nickname: author.nickname || null,
            avatar: author.avatarLarger || author.avatarMedium || author.avatarThumb || null
          },
          music: {
            id: it.music?.id || null,
            title: it.music?.title || null,
            author: it.music?.author || null,
            url: it.music?.playUrl || it.music?.play_url || null
          },
          cover: video.cover || null,
          dynamic_cover: video.dynamicCover || video.dynamic_cover || null,
          play: video.playAddr || video.play_addr || null,
          download: video.downloadAddr || video.download_addr || null,
          tiktok_url: author.uniqueId ? `https://www.tiktok.com/@${author.uniqueId}/video/${it.id}` : null
        }
      }).filter(Boolean)

      if (items.length > 0) setCache(cacheKey, items)

      res.json({
        status: true,
        cached: false,
        query: kw,
        count: lim,
        offset: off,
        total: items.length,
        cursor: result.cursor,
        has_more: result.has_more,
        data: items,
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