const axios = require('axios')

module.exports = function (app) {

  // ============================================================
  // 🔎 Buscar en YouTube (InnerTube, sin API key)
  //    GET /search/ytsearch?q=resumen+anime&limit=20&hl=es&gl=US&type=all
  //    type: all | video | short
  // ============================================================
  function ytParseDuration(text) {
    if (!text) return null
    const parts = String(text).split(':').map(Number)
    if (parts.some(isNaN)) return null
    return parts.reduce((acc, p) => acc * 60 + p, 0)
  }

  function ytParseViews(text) {
    if (!text) return null
    const clean = String(text).replace(/\./g, '')
    const m = clean.match(/([\d,]+)/)
    return m ? Number(m[1].replace(/,/g, '')) : null
  }

  function ytParseVideo(v) {
    const thumbs = v.thumbnail?.thumbnails || []
    const thumb = thumbs[thumbs.length - 1]?.url || null
    const channel = v.longBylineText?.runs?.[0]?.text
      || v.shortBylineText?.runs?.[0]?.text
      || null
    const channelId = v.longBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId
      || v.shortBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId
      || null
    const durationText = v.lengthText?.simpleText || null
    const isLive = !!v.badges?.some(
      b => b.metadataBadgeRenderer?.style === 'BADGE_STYLE_TYPE_LIVE_NOW'
    )

    return {
      type: 'video',
      video_id: v.videoId,
      title: v.title?.runs?.[0]?.text || v.title?.simpleText || null,
      url: `https://www.youtube.com/watch?v=${v.videoId}`,
      thumbnail: thumb,
      duration: durationText,
      duration_seconds: ytParseDuration(durationText),
      channel,
      channel_id: channelId,
      channel_url: channelId ? `https://www.youtube.com/channel/${channelId}` : null,
      views: ytParseViews(v.viewCountText?.simpleText),
      views_text: v.viewCountText?.simpleText || null,
      published: v.publishedTimeText?.simpleText || null,
      is_live: isLive
    }
  }

  function ytParseShort(s) {
    const cmd = s.onTap?.innertubeCommand
    const videoId = cmd?.reelWatchEndpoint?.videoId
      || cmd?.watchEndpoint?.videoId
    if (!videoId) return null

    const thumb =
      s.thumbnail?.overlayThumbnail?.sources?.[0]?.url
      || s.thumbnail?.sources?.[0]?.url
      || null

    return {
      type: 'short',
      video_id: videoId,
      title: s.overlayMetadata?.primaryText?.content || null,
      url: `https://www.youtube.com/shorts/${videoId}`,
      thumbnail: thumb,
      duration: null,
      duration_seconds: null,
      channel: null,
      channel_id: null,
      channel_url: null,
      views: ytParseViews(s.overlayMetadata?.secondaryText?.content),
      views_text: s.overlayMetadata?.secondaryText?.content || null,
      published: null,
      is_live: false
    }
  }

  app.get('/search/ytsearch', async (req, res) => {
    try {
      const { q, limit = 20, hl = 'es', gl = 'US', type = 'all' } = req.query

      if (!q || !String(q).trim()) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?q='
        })
      }

      const limitNum = Math.min(Math.max(Number(limit) || 20, 1), 50)
      const typeFilter = ['video', 'short', 'all'].includes(type) ? type : 'all'

      const response = await axios.post(
        'https://www.youtube.com/youtubei/v1/search',
        {
          context: {
            client: {
              clientName: 'WEB',
              clientVersion: '2.20240101.00.00',
              hl,
              gl
            }
          },
          query: q
        },
        {
          headers: {
            'content-type': 'application/json',
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'accept-language': `${hl},en;q=0.8`
          },
          timeout: 15000
        }
      )

      const results = []
      const seen = new Set()

      const walk = obj => {
        if (!obj || typeof obj !== 'object' || results.length >= limitNum) return
        if (Array.isArray(obj)) {
          for (const x of obj) walk(x)
          return
        }
        if (obj.videoRenderer?.videoId && (typeFilter === 'all' || typeFilter === 'video')) {
          const v = obj.videoRenderer
          if (!seen.has(v.videoId)) {
            seen.add(v.videoId)
            results.push(ytParseVideo(v))
          }
        }
        if (obj.shortsLockupViewModel && (typeFilter === 'all' || typeFilter === 'short')) {
          const s = ytParseShort(obj.shortsLockupViewModel)
          if (s && !seen.has(s.video_id)) {
            seen.add(s.video_id)
            results.push(s)
          }
        }
        for (const k in obj) walk(obj[k])
      }

      walk(response.data)

      res.json({
        status: true,
        data: {
          query: q,
          type: typeFilter,
          total: results.length,
          results
        }
      })
    } catch (err) {
      res.status(502).json({
        status: false,
        message: 'No se pudo buscar en YouTube',
        error: err.message
      })
    }
  })

}