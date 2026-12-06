module.exports = function (app) {
  const axios = require('axios')
  const https = require('https')
  const crypto = require('crypto')

  const BILI_API = 'https://api.bilibili.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  const httpsAgent = new https.Agent({
    keepAlive: true,
    keepAliveMsecs: 30000,
    maxSockets: 32,
    maxFreeSockets: 8,
    timeout: 10000
  })

  const client = axios.create({
    timeout: 10000,
    httpsAgent,
    validateStatus: s => s < 600,
    headers: {
      'User-Agent': UA,
      'Referer': 'https://www.bilibili.com/',
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'zh-CN,zh;q=0.9,es;q=0.8'
    }
  })

  // ─── WBI keys: solo cacheamos las claves (necesario, rotan cada ~10min) ───
  // No es caché de resultados, es credencial de firma.
  let wbiCache = { imgKey: null, subKey: null, at: 0 }
  let wbiPromise = null

  async function refreshWbiKeys() {
    if (wbiPromise) return wbiPromise
    wbiPromise = (async () => {
      try {
        const res = await client.get(`${BILI_API}/x/web-interface/nav`, { timeout: 6000 })
        const data = res.data
        if (data && data.code === 0 && data.data && data.data.wbi_img) {
          const imgUrl = data.data.wbi_img.img_url || ''
          const subUrl = data.data.wbi_img.sub_url || ''
          const imgKey = imgUrl.split('/').pop().split('.')[0]
          const subKey = subUrl.split('/').pop().split('.')[0]
          if (imgKey && subKey) {
            wbiCache = { imgKey, subKey, at: Date.now() }
          }
        }
      } catch { /* mantiene valor anterior */ }
      finally { wbiPromise = null }
      return wbiCache
    })()
    return wbiPromise
  }

  async function getWbiKeys() {
    // 10 min fresco → devuelve al instante
    if (wbiCache.imgKey && Date.now() - wbiCache.at < 10 * 60 * 1000) {
      return wbiCache
    }
    // stale → devuelve viejo + refresca en background
    if (wbiCache.imgKey) {
      refreshWbiKeys().catch(() => {})
      return wbiCache
    }
    // primera vez → espera
    return refreshWbiKeys()
  }

  const MIXIN_KEY_ENC_TAB = [
    46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
    33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40,
    61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11,
    36, 20, 34, 44, 52
  ]

  function getMixinKey(imgKey, subKey) {
    const raw = imgKey + subKey
    let result = ''
    for (const idx of MIXIN_KEY_ENC_TAB) {
      if (idx < raw.length) result += raw[idx]
    }
    return result.slice(0, 32)
  }

  function signParams(params, imgKey, subKey) {
    const mixinKey = getMixinKey(imgKey, subKey)
    const wts = Math.floor(Date.now() / 1000)
    const signed = { ...params, wts }

    const sortedKeys = Object.keys(signed).sort()
    const sorted = {}
    for (const k of sortedKeys) sorted[k] = signed[k]

    // encodeURIComponent → %20 correcto (no '+')
    const query = sortedKeys
      .map(k => {
        const val = String(sorted[k]).replace(/[!'()*]/g, '')
        return `${encodeURIComponent(k)}=${encodeURIComponent(val)}`
      })
      .join('&')

    const wRid = crypto.createHash('md5').update(query + mixinKey).digest('hex')

    return { ...sorted, w_rid: wRid }
  }

  function mapBiliVideo(v) {
    return {
      bvid: v.bvid || null,
      aid: v.aid || null,
      title: v.title ? v.title.replace(/<[^>]+>/g, '') : null,
      url: v.bvid ? `https://www.bilibili.com/video/${v.bvid}` : null,
      duration: v.duration || null,
      views: v.play || 0,
      danmaku: v.video_review || 0,
      likes: v.like || 0,
      published: v.pubdate ? new Date(v.pubdate * 1000).toISOString().split('T')[0] : null,
      description: v.description || null,
      author: v.author || null,
      thumbnail: v.pic ? (v.pic.startsWith('//') ? 'https:' + v.pic : v.pic) : null,
      type: v.type || 'video'
    }
  }

  async function searchBilibili(keyword, page = 1, order = 'totalrank', duration = 0) {
    const wbi = await getWbiKeys()
    if (!wbi.imgKey) throw new Error('No se pudieron obtener las claves WBI de Bilibili')

    const rawParams = {
      search_type: 'video',
      keyword: keyword,
      page: page,
      page_size: 20,
      order: order,
      duration: duration
    }

    const signed = signParams(rawParams, wbi.imgKey, wbi.subKey)

    const qs = Object.entries(signed)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&')

    const url = `${BILI_API}/x/web-interface/wbi/search/type?${qs}`

    const res = await client.get(url, {
      headers: {
        'Referer': `https://search.bilibili.com/all?keyword=${encodeURIComponent(keyword)}`,
        'Origin': 'https://search.bilibili.com'
      }
    })

    const data = res.data

    if (!data || data.code !== 0) {
      const code = data ? data.code : 'no-data'
      const msg = data ? (data.message || data.msg || '') : ''
      throw new Error(`Bilibili API error ${code}: ${msg}`)
    }

    const videoList = (data.data && data.data.result) ? data.data.result : []

    return {
      keyword,
      page,
      order,
      total: data.data ? (data.data.numResults || videoList.length) : videoList.length,
      total_pages: data.data ? (data.data.numPages || 1) : 1,
      results: videoList.map(mapBiliVideo)
    }
  }

  // ─── Dedupe: si 2 usuarios piden lo mismo a la vez, 1 solo va a Bilibili ───
  const inflight = new Map()

  function dedupe(key, fn) {
    if (inflight.has(key)) return inflight.get(key)
    const p = fn().finally(() => inflight.delete(key))
    inflight.set(key, p)
    return p
  }

  app.get('/search/bilibili', async (req, res) => {
    try {
      const { q, keyword, page = 1, order = 'totalrank', duration = 0, limit } = req.query
      const kw = q || keyword

      if (!kw) {
        return res.json({ status: false, message: '❀ Falta parametro ?q= o ?keyword=' })
      }

      const pg = Math.max(parseInt(page) || 1, 1)
      const dedupeKey = `bili::${kw}::${pg}::${order}::${duration}`

      const started = Date.now()
      const data = await dedupe(dedupeKey, () => searchBilibili(kw, pg, order, parseInt(duration) || 0))

      let finalData = data
      if (limit) {
        const lim = Math.min(Math.max(parseInt(limit) || 20, 1), 20)
        finalData = { ...data, results: data.results.slice(0, lim) }
      }

      res.json({
        status: true,
        data: finalData,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: err.message || String(err) })
    }
  })
}