/*
 * TikTok Search (Mobile + SSR + Headless)
 * Base  : https://www.tiktok.com
 * Route : GET /search/tiktok3
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 *
 * Requiere: puppeteer, cheerio, tough-cookie, axios
 */

module.exports = function (app) {
  const axios = require('axios')
  const cheerio = require('cheerio')
  const crypto = require('crypto')
  const { CookieJar } = require('tough-cookie')
  const { wrapper } = require('axios-cookiejar-support')
  const puppeteer = require('puppeteer')

  // ─── Cache 5 min ───
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  // ─── Helpers ───
  function randomIPv4() {
    return `${Math.floor(Math.random() * 220) + 1}.${Math.floor(Math.random() * 254) + 1}.${Math.floor(Math.random() * 254) + 1}.${Math.floor(Math.random() * 254) + 1}`
  }

  const UA_WEB = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  const UA_MOB = 'com.zhiliaoapp.musically/2022600030 (Linux; U; Android 13; en_US; Pixel 7; Build/TQ3A.230901.001;tt-ok/3.12.13.1)'

  function applyWebHeaders(ip) {
    const spoofed = ip || randomIPv4()
    return {
      'User-Agent': UA_WEB,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9,id;q=0.8',
      'Sec-Ch-Ua': '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
      'Sec-Ch-Ua-Mobile': '?0',
      'Sec-Ch-Ua-Platform': '"Windows"',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-User': '?1',
      'X-Forwarded-For': spoofed,
      'Client-IP': spoofed,
      'X-Real-IP': spoofed,
      'Referer': 'https://www.tiktok.com/'
    }
  }

  function applyMobileHeaders() {
    const spoofed = randomIPv4()
    return {
      'User-Agent': UA_MOB,
      'Accept': 'application/json',
      'Accept-Encoding': 'gzip, deflate',
      'Connection': 'keep-alive',
      'X-Forwarded-For': spoofed,
      'Client-IP': spoofed,
      'X-Real-IP': spoofed
    }
  }

  // ─── Challenge Slardar (PoW SHA256) ───
  function solveSlardarChallenge(html) {
    const reCS = /<p\s+id=["']cs["'][^>]*class=["']([^"'>]+)/
    const reWCI = /<p\s+id=["']wci["'][^>]*class=["']([^"'>]+)/

    const matchCS = html.match(reCS)
    const matchWCI = html.match(reWCI)

    if (!matchCS || !matchWCI) return { ok: false }

    const rawCS = matchCS[1]
    const wciName = matchWCI[1]

    const padLen = (4 - rawCS.length % 4) % 4
    const paddedCS = rawCS + '='.repeat(padLen)

    let decoded
    try {
      decoded = Buffer.from(paddedCS, 'base64').toString('utf8')
    } catch {
      return { ok: false }
    }

    let challengeMap
    try {
      challengeMap = JSON.parse(decoded)
    } catch {
      return { ok: false }
    }

    const vMap = challengeMap.v
    if (!vMap || typeof vMap !== 'object') return { ok: false }

    const strA = vMap.a
    const strC = vMap.c
    if (!strA || !strC) return { ok: false }

    let seed, expectedDigest
    try {
      seed = Buffer.from(strA, 'base64')
      expectedDigest = Buffer.from(strC, 'base64')
    } catch {
      return { ok: false }
    }

    let solved = false
    let foundNum = null
    for (let i = 0; i <= 1000000; i++) {
      const numBytes = Buffer.from(String(i))
      const candidate = Buffer.concat([seed, numBytes])
      const digest = crypto.createHash('sha256').update(candidate).digest()
      if (digest.equals(expectedDigest)) {
        challengeMap.d = Buffer.from(numBytes).toString('base64')
        foundNum = i
        solved = true
        break
      }
    }

    if (!solved) return { ok: false }

    const serialized = JSON.stringify(challengeMap)
    const cookieVal = Buffer.from(serialized).toString('base64')
    return { ok: true, wciName, cookieVal }
  }

  function extractVideoID(rawURL) {
    const idRe = /\/(?:video|photo)\/(\d+)/
    const m = rawURL.match(idRe)
    if (m) return m[1]
    if (/^\d+$/.test(rawURL)) return rawURL
    return ''
  }

  async function resolveCanonicalInfo(client, rawInput) {
    let clean = String(rawInput).trim()

    if (/^\d{17,21}$/.test(clean)) {
      return {
        url: `https://www.tiktok.com/@user/video/${clean}`,
        id: clean
      }
    }

    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = 'https://' + clean
    }

    let finalURL = clean
    try {
      const res = await client.head(clean, { maxRedirects: 5 })
      finalURL = res.request?.res?.responseUrl || res.config?.url || clean
    } catch {}

    const reVideoID = /(?:video|photo)\/(\d{17,21})/
    const m = finalURL.match(reVideoID)
    if (m) return { url: finalURL, id: m[1] }

    return { url: finalURL, id: clean }
  }

  // ─── Extraer via Mobile API ───
  async function extractViaMobileAPI(client, awemeID, canonicalURL) {
    const hosts = [
      'api16-normal-c-useast1a.tiktokv.com',
      'api22-normal-c-useast1a.tiktokv.com',
      'api.tiktokv.com'
    ]

    const deviceID = String(7250000000000000000 + Math.floor(Math.random() * 100000000000000000))

    const q = new URLSearchParams({
      aweme_id: awemeID,
      version_code: '260103',
      app_name: 'musical_ly',
      channel: 'googleplay',
      device_platform: 'android',
      aid: '1233',
      device_id: deviceID,
      os_version: '13'
    })

    for (const h of hosts) {
      const endpoint = `https://${h}/aweme/v1/feed/?${q.toString()}`

      try {
        const res = await client.get(endpoint, {
          headers: applyMobileHeaders(),
          timeout: 15000
        })

        const data = res.data
        if (!data?.aweme_list?.length) continue

        const item = data.aweme_list[0]

        return formatMobileItem(item, canonicalURL)
      } catch {
        continue
      }
    }

    throw new Error('mobile_feed_exhausted')
  }

  function formatMobileItem(item, canonicalURL) {
    const desc = item.desc || ''
    const createTime = item.create_time || 0
    const region = item.region || ''

    const authorNode = item.author || {}
    const statsNode = item.statistics || {}
    const musicNode = item.music || {}
    const videoNode = item.video || {}

    let authorStats = null
    if (authorNode.uid) {
      authorStats = {
        follower_count: authorNode.follower_count || 0,
        following_count: authorNode.following_count || 0,
        heart_count: authorNode.total_favorited || 0,
        video_count: authorNode.aweme_count || 0
      }
    }

    const author = {
      id: String(authorNode.uid || ''),
      unique_id: authorNode.unique_id || '',
      nickname: authorNode.nickname || '',
      avatar: authorNode.avatar_thumb?.url_list?.[0] || '',
      avatar_larger: authorNode.avatar_larger?.url_list?.[0] || '',
      signature: authorNode.signature || '',
      verified: !!(authorNode.custom_verify || authorNode.enterprise_verify_reason),
      sec_uid: authorNode.sec_uid || '',
      stats: authorStats
    }

    const stats = {
      plays: statsNode.play_count || 0,
      likes: statsNode.digg_count || 0,
      comments: statsNode.comment_count || 0,
      shares: statsNode.share_count || 0,
      bookmarks: statsNode.collect_count || 0
    }

    let musicPlay = musicNode.play_url?.url_list?.[0] || musicNode.play_url?.uri || ''
    const music = {
      id: musicNode.id_str || '',
      title: musicNode.title || '',
      author: musicNode.author || '',
      play_url: musicPlay,
      duration: musicNode.duration || 0,
      cover: musicNode.cover_large?.url_list?.[0] || '',
      original: musicNode.is_original || false
    }

    // Images
    const images = []
    const imagePostList = item.image_post_info?.images || []
    for (const img of imagePostList) {
      const displayURL = img.display_image?.url_list?.[0] || img.thumbnail?.url_list?.[0]
      if (displayURL) images.push(displayURL)
    }

    let mediaType = 'video'
    let videoObj = null

    if (images.length > 0) {
      mediaType = 'photo'
    } else if (videoNode.play_addr) {
      const adaptiveBitrates = []
      for (const b of (videoNode.bit_rate || [])) {
        adaptiveBitrates.push({
          quality_type: b.gear_name || '',
          bitrate: b.bit_rate || 0,
          codec_type: b.play_addr?.data_size || '',
          url: b.play_addr?.url_list?.[0] || ''
        })
      }

      videoObj = {
        no_watermark_url: videoNode.play_addr?.url_list?.[0] || '',
        watermark_url: videoNode.download_addr?.url_list?.[0] || '',
        duration_seconds: Math.floor((item.duration || 0) / 1000),
        width: videoNode.width || 0,
        height: videoNode.height || 0,
        ratio: videoNode.ratio || '',
        format: videoNode.format || '',
        definition: videoNode.definition || '',
        adaptive_bitrates: adaptiveBitrates,
        subtitles: []
      }
    }

    const challenges = []
    for (const ch of (item.cha_list || [])) {
      challenges.push({
        id: ch.cid || '',
        title: ch.cha_name || '',
        desc: ch.desc || ''
      })
    }

    return {
      id: item.aweme_id || '',
      type: mediaType,
      description: desc,
      created_at: createTime,
      region,
      cover: videoNode.cover?.url_list?.[0] || '',
      dynamic_cover: videoNode.dynamic_cover?.url_list?.[0] || '',
      author,
      stats,
      music,
      video: videoObj,
      images,
      challenges,
      canonical_url: canonicalURL
    }
  }

  // ─── Extraer via Web SSR (hydration script) ───
  async function extractViaWebSSR(client, targetURL, awemeID) {
    let res
    try {
      res = await client.get(targetURL, {
        headers: applyWebHeaders(),
        timeout: 20000
      })
    } catch (e) {
      throw new Error('ssr_fetch_failed: ' + e.message)
    }

    let html = typeof res.data === 'string' ? res.data : String(res.data)

    // Si no tiene hydration script → resolver challenge
    if (!html.includes('__UNIVERSAL_DATA_FOR_REHYDRATION__')) {
      const solved = solveSlardarChallenge(html)
      if (solved.ok) {
        try {
          const res2 = await client.get(targetURL, {
            headers: { ...applyWebHeaders(), Cookie: `${solved.wciName}=${solved.cookieVal}` },
            timeout: 20000
          })
          html = typeof res2.data === 'string' ? res2.data : String(res2.data)
        } catch {}
      }
    }

    const reScript = /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/
    const match = html.match(reScript)
    if (!match) throw new Error('hydration_script_not_found')

    let parsed
    try {
      parsed = JSON.parse(match[1])
    } catch {
      throw new Error('hydration_parse_failed')
    }

    const scope = parsed['__DEFAULT_SCOPE__'] || {}
    let item = null

    for (const k of Object.keys(scope)) {
      if (k.includes('video-detail')) {
        item = scope[k]?.itemInfo?.itemStruct
        if (item) break
      }
    }

    if (!item) throw new Error('item_struct_empty')

    return formatSSRItem(item, targetURL, awemeID)
  }

  function formatSSRItem(item, targetURL, awemeID) {
    const id = item.id || awemeID
    const desc = item.desc || ''
    const createTime = parseInt(item.createTime) || 0
    const locationCreated = item.locationCreated || ''

    const videoNode = item.video || {}
    const authorNode = item.author || {}
    const authorStatsNode = item.authorStats || {}
    const musicNode = item.music || {}
    const statsNode = item.stats || {}

    let authorStats = null
    if (authorStatsNode.followerCount !== undefined) {
      authorStats = {
        follower_count: authorStatsNode.followerCount || 0,
        following_count: authorStatsNode.followingCount || 0,
        heart_count: authorStatsNode.heartCount || 0,
        video_count: authorStatsNode.videoCount || 0
      }
    }

    const author = {
      id: authorNode.id || '',
      unique_id: authorNode.uniqueId || '',
      nickname: authorNode.nickname || '',
      avatar: authorNode.avatarThumb || '',
      avatar_larger: authorNode.avatarLarger || '',
      signature: authorNode.signature || '',
      verified: !!authorNode.verified,
      sec_uid: authorNode.secUid || '',
      stats: authorStats
    }

    const stats = {
      plays: statsNode.playCount || 0,
      likes: statsNode.diggCount || 0,
      comments: statsNode.commentCount || 0,
      shares: statsNode.shareCount || 0,
      bookmarks: parseInt(statsNode.collectCount) || 0
    }

    const music = {
      id: musicNode.id || '',
      title: musicNode.title || '',
      author: musicNode.authorName || '',
      play_url: musicNode.playUrl || '',
      duration: musicNode.duration || 0,
      cover: musicNode.coverLarge || '',
      original: !!musicNode.original
    }

    const images = []
    for (const img of (item.imagePost?.images || [])) {
      const imgURL = img.imageURL?.urlList?.[0]
      if (imgURL) images.push(imgURL)
    }

    let mediaType = 'video'
    let videoObj = null

    if (images.length > 0) {
      mediaType = 'photo'
    } else if (Object.keys(videoNode).length > 0) {
      const adaptiveBitrates = []
      for (const b of (videoNode.bitrateInfo || [])) {
        const firstURL = b.PlayAddr?.UrlList?.[0]
        if (firstURL) {
          adaptiveBitrates.push({
            quality_type: b.QualityType || '',
            bitrate: b.Bitrate || 0,
            codec_type: b.CodecType || '',
            url: firstURL
          })
        }
      }

      const subtitles = []
      for (const sub of (videoNode.subtitleInfos || [])) {
        const subURL = sub.Url
        if (subURL) {
          subtitles.push({
            language: sub.LanguageCodeName || '',
            url: subURL,
            format: sub.Format || ''
          })
        }
      }

      videoObj = {
        no_watermark_url: videoNode.playAddr || '',
        watermark_url: videoNode.downloadAddr || '',
        duration_seconds: videoNode.duration || 0,
        width: videoNode.width || 0,
        height: videoNode.height || 0,
        ratio: videoNode.ratio || '',
        format: videoNode.format || '',
        codec_type: videoNode.codecType || '',
        definition: videoNode.definition || '',
        adaptive_bitrates: adaptiveBitrates,
        subtitles
      }
    }

    const challenges = []
    for (const ch of (item.challenges || [])) {
      challenges.push({
        id: ch.id || '',
        title: ch.title || '',
        desc: ch.desc || ''
      })
    }

    return {
      id,
      type: mediaType,
      description: desc,
      created_at: createTime,
      region: locationCreated,
      cover: videoNode.cover || '',
      dynamic_cover: videoNode.dynamicCover || '',
      author,
      stats,
      music,
      video: videoObj,
      images,
      challenges,
      canonical_url: targetURL
    }
  }

  async function enrichItem(client, targetURL) {
    const { url: canonicalURL, id: videoID } = await resolveCanonicalInfo(client, targetURL)

    if (videoID) {
      try {
        const payload = await extractViaMobileAPI(client, videoID, canonicalURL)
        if (payload) return payload
      } catch {}
    }

    return await extractViaWebSSR(client, canonicalURL, videoID)
  }

  // ─── Puppeteer: buscar cards ───
  let browserInstance = null

  async function getBrowser() {
    if (browserInstance && browserInstance.isConnected()) return browserInstance

    browserInstance = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-gpu',
        '--disable-dev-shm-usage',
        '--disable-blink-features=AutomationControlled',
        '--window-size=1920,1080',
        '--user-agent=' + UA_WEB
      ]
    })

    return browserInstance
  }

  async function fetchSearchCards(keyword, count) {
    const browser = await getBrowser()
    const page = await browser.newPage()

    try {
      await page.setViewport({ width: 1920, height: 1080 })
      await page.setUserAgent(UA_WEB)

      // Stealth
      await page.evaluateOnNewDocument(() => {
        delete Object.getPrototypeOf(navigator).webdriver
        Object.defineProperty(navigator, 'webdriver', { get: () => undefined })
        window.chrome = { runtime: {} }
      })

      // Ir a home primero
      await page.goto('https://www.tiktok.com/', { waitUntil: 'domcontentloaded', timeout: 20000 })
      await new Promise(r => setTimeout(r, 1500))

      // Ir a la búsqueda
      const searchURL = 'https://www.tiktok.com/search?q=' + encodeURIComponent(keyword)
      await page.goto(searchURL, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await new Promise(r => setTimeout(r, 5000))

      const html = await page.content()
      const $ = cheerio.load(html)

      const items = []
      const seen = new Set()

      $("div[data-e2e='search_top-item']").each((_, el) => {
        const $el = $(el)
        let link = $el.find("a[href*='/video/'], a[href*='/photo/']").attr('href')
        if (!link) return
        if (link.startsWith('/')) link = 'https://www.tiktok.com' + link
        if (seen.has(link)) return
        seen.add(link)

        const views = $el.find("[data-e2e='video-views']").text().trim()

        items.push({ url: link, views })
      })

      return items.slice(0, count)
    } finally {
      await page.close()
    }
  }

  // ─── Search principal ───
  async function tiktokSearch(keyword, count) {
    const jar = new CookieJar()
    const client = wrapper(axios.create({
      jar,
      withCredentials: true,
      timeout: 20000,
      validateStatus: () => true,
      maxRedirects: 5,
      headers: { 'User-Agent': UA_WEB }
    }))

    const rawItems = await fetchSearchCards(keyword, count)

    if (rawItems.length === 0) {
      return { keyword, total: 0, videos: [] }
    }

    // Concurrencia limitada a 5
    const semaphore = 5
    const results = new Array(rawItems.length)

    let index = 0
    async function worker() {
      while (index < rawItems.length) {
        const i = index++
        const item = rawItems[i]
        try {
          const meta = await enrichItem(client, item.url)
          meta.card_views = item.views
          results[i] = meta
        } catch {
          results[i] = {
            id: extractVideoID(item.url),
            canonical_url: item.url,
            card_views: item.views
          }
        }
      }
    }

    await Promise.all(Array(Math.min(semaphore, rawItems.length)).fill().map(() => worker()))

    return { keyword, total: results.length, videos: results }
  }

  // ============================
  //  GET /search/tiktok3
  // ============================
  app.get('/search/tiktok3', async (req, res) => {
    try {
      const { q, query, limit = 10, nocache } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.json({ status: false, message: '❀ Falta parametro ?q=' })
      }

      const lim = Math.min(Math.max(parseInt(limit) || 10, 1), 30)
      const cacheKey = `${keyword}::${lim}`

      if (String(nocache) !== '1') {
        const cached = getCache(cacheKey)
        if (cached) {
          return res.json({ status: true, cached: true, data: cached })
        }
      }

      const started = Date.now()
      const data = await tiktokSearch(keyword, lim)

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