export default function (app) {

  const BASE = 'https://www.youtube.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36'
  const API_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8'

  const CACHE_TTL = 60 * 1000
  const cache = new Map()
  const cget = k => { const e = cache.get(k); if (!e || Date.now() > e.exp) { cache.delete(k); return null } return e.value }
  const cset = (k, v) => { cache.set(k, { value: v, exp: Date.now() + CACHE_TTL }); if (cache.size > 300) cache.delete(cache.keys().next().value) }

  const runs = (o) => o?.runs?.map(r => r.text).join('') || o?.simpleText || null

  async function searchYouTube(query, limit = 1) {
    const res = await fetch(`${BASE}/youtubei/v1/search?key=${API_KEY}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': UA,
        'origin': BASE,
        'referer': BASE + '/'
      },
      body: JSON.stringify({
        context: {
          client: {
            hl: 'es',
            gl: 'PE',
            clientName: 'WEB',
            clientVersion: '2.20260101.00.00',
            visitorData: 'CgtIenZxQnZ2Wm9rOCi5vYbg=='
          },
          request: { useSsl: true }
        },
        query,
        params: 'EgIQAQ=='
      }),
      signal: AbortSignal.timeout(6000)
    })

    if (!res.ok) {
      throw new Error(`YouTube search HTTP ${res.status}`)
    }

    const data = await res.json()
    const sections = data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || []

    const list = []
    outer: for (const s of sections) {
      for (const it of (s?.itemSectionRenderer?.contents || [])) {
        const v = it.videoRenderer
        if (!v) continue
        list.push({
          title: runs(v.title) || '-',
          channel: runs(v.longBylineText) || runs(v.shortBylineText) || '-',
          channelId: v.longBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || '-',
          duration: v.lengthText?.simpleText || 'LIVE',
          views: v.viewCountText?.simpleText || '-',
          shortViews: v.shortViewCountText?.simpleText || '-',
          published: v.publishedTimeText?.simpleText || '-',
          description: runs(v.detailedMetadataSnippets?.[0]?.snippetText) || '-',
          thumbnail: v.thumbnail?.thumbnails?.at(-1)?.url || '-',
          isLive: !!v.badges?.find(b => b.metadataBadgeRenderer?.label === 'LIVE'),
          videoId: v.videoId,
          url: `https://www.youtube.com/watch?v=${v.videoId}`
        })
        if (list.length >= limit) break outer
      }
    }

    return list
  }

  app.get('/search/youtube', async (req, res) => {
    try {
      const { q, query, limit = '10' } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.status(400).json({
          status: false,
          message: 'Falta el paramtero ?q= (búsqueda) &limit=1'
        })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 1, 1), 20)
      const cacheKey = `${keyword}|${lim}`

      const cached = cget(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          query: keyword,
          total: cached.length,
          time_ms: 0,
          results: cached
        })
      }

      const started = Date.now()
      const list = await searchYouTube(keyword, lim)
      const ms = Date.now() - started

      if (!list.length) {
        return res.status(404).json({
          status: false,
          message: `Nada para ${keyword}`
        })
      }

      cset(cacheKey, list)

      return res.json({
        status: true,
        cached: false,
        query: keyword,
        total: list.length,
        time_ms: ms,
        results: list
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}