/*
 * TikTok Downloader
 * Base  : https://www.tiktok.com
 * Route : GET /download/tiktok
 *
 * Credit: Nazir
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36'

  const HEADERS = {
    'authority': 'www.tiktok.com',
    'sec-ch-ua-mobile': '?1',
    'sec-ch-ua-platform': '"Android"',
    'user-agent': UA,
    'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
    'accept-language': 'en-US,en;q=0.9',
    'sec-fetch-dest': 'document',
    'sec-fetch-mode': 'navigate',
    'sec-fetch-site': 'none',
    'upgrade-insecure-requests': '1'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 5
  })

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

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  // Formatea números (1000 → 1K, 1000000 → 1M)
  function formatNumber(n) {
    if (!n && n !== 0) return '0'
    const num = Number(n)
    if (isNaN(num)) return '0'
    if (num >= 1_000_000_000) return (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B'
    if (num >= 1_000_000) return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M'
    if (num >= 1_000) return (num / 1_000).toFixed(1).replace(/\.0$/, '') + 'K'
    return String(num)
  }

  // ═══════════════════════════════════════════
  //  SCRAPER
  // ═══════════════════════════════════════════
  async function tt(url) {
    // 1. Obtener el HTML
    const res = await client.get(url, { headers: HEADERS })
    const html = typeof res.data === 'string' ? res.data : String(res.data)

    // 2. Extraer __UNIVERSAL_DATA_FOR_REHYDRATION__
    const match = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/)
    if (!match) throw new Error('No se pudo extraer el JSON de hidratación')

    const json = safeJson(match[1])
    if (!json) throw new Error('JSON de hidratación inválido')

    const scope = json.__DEFAULT_SCOPE__ || {}
    const videoDetail = scope['webapp.reflow.video.detail'] || scope['webapp.video-detail']

    if (!videoDetail?.itemInfo?.itemStruct) {
      throw new Error('Estructura del video no encontrada')
    }

    const data = videoDetail.itemInfo.itemStruct

    // 3. Obtener URLs de descarga
    let download
    if (data.imagePost) {
      // Es un post de imágenes
      download = data.imagePost.images.reduce((acc, img) => {
        return acc.concat(img.imageURL?.urlList || [])
      }, [])
    } else {
      // Es un video
      const playerRes = await client.get(
        `https://www.tiktok.com/player/api/v1/items?item_ids=${data.id}`,
        { headers: HEADERS }
      )
      const playerData = safeJson(playerRes.data)
      const urlList = playerData?.items?.[0]?.video_info?.url_list || []
      download = urlList[0] || null
    }

    // 4. Stats
    const stats = data.stats || {}

    return {
      id: data.id || data.aweme_id || null,
      isVideo: !data.imagePost,
      title: data.desc || data.suggestedWords?.[0] || '',
      region: data.locationCreated || null,
      duration: `${data.duration || data.music?.duration || 0} second`,
      download,
      stats: {
        likes: formatNumber(stats.diggCount),
        comments: formatNumber(stats.commentCount),
        views: formatNumber(stats.playCount || data.play),
        favorites: formatNumber(stats.collectCount),
        shares: formatNumber(stats.shareCount),
        downloads: formatNumber(stats.downloadCount || 0),
        // Valores crudos para quien los necesite
        raw: {
          likes: stats.diggCount || 0,
          comments: stats.commentCount || 0,
          views: stats.playCount || data.play || 0,
          favorites: stats.collectCount || 0,
          shares: stats.shareCount || 0,
          downloads: stats.downloadCount || 0
        }
      },
      author: {
        id: data.author?.id || '',
        avatar: data.author?.avatarThumb || null,
        avatar_larger: data.author?.avatarLarger || null,
        nickname: data.author?.nickname || '',
        username: data.author?.uniqueId || '',
        signature: data.author?.signature || null,
        verified: data.author?.verified || false,
        followers: data.author?.followerCount || 0,
        following: data.author?.followingCount || 0,
        like: data.author?.heartCount || 0,
        videoCount: data.author?.videoCount || 0
      },
      music: {
        id: data.music?.id || null,
        title: data.music?.title || '',
        author: data.music?.authorName || '',
        thumbnail: data.music?.coverLarge || data.music?.coverMedium || data.music?.coverThumb || null,
        duration: data.music?.duration ? `${data.music.duration} second` : '',
        url: data.music?.playUrl || null
      }
    }
  }

  // ============================
  //  GET /download/tiktok
  // ============================
  app.get('/download/tiktok/v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      if (!/^https?:\/\/(www\.)?tiktok\.com\/.+/i.test(url)) {
        return res.json({ status: false, message: '❀ URL de TikTok inválida' })
      }

      const cached = getCache(url)
      if (cached) {
        return res.json({ status: true, cached: true, data: cached })
      }

      const started = Date.now()
      const data = await tt(url)

      setCache(url, data)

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