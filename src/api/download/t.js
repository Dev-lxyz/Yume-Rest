module.exports = function (app) {

  const axios = require('axios')
  const crypto = require('crypto')

  const API = 'https://scriptmind.co/api/media/resolve/preview'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  const PLATFORMS = {
    youtube  : ['youtu.be', 'youtube.com'],
    tiktok   : ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
    instagram: ['instagram.com'],
    twitter  : ['twitter.com', 'x.com'],
    facebook : ['facebook.com', 'fb.watch'],
    spotify  : ['open.spotify.com'],
    soundcloud: ['soundcloud.com']
  }

  function detectPlatform(url) {
    for (const [platform, domains] of Object.entries(PLATFORMS)) {
      if (domains.some(d => url.includes(d))) return platform
    }
    return 'unknown'
  }

  function detectPageType(platform) {
    return ['spotify', 'soundcloud', 'applemusic'].includes(platform) ? 'audio' : 'video'
  }

  async function scriptmindResolve(url) {
    const platform = detectPlatform(url)
    const pageType = detectPageType(platform)
    const guestId = crypto.randomUUID()

    const { data } = await axios.post(API, {
      url,
      platform,
      pageType,
      guestId
    }, {
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': UA,
        'Referer': 'https://scriptmind.co/',
        'Origin': 'https://scriptmind.co'
      },
      timeout: 30000
    })

    if (!data?.success) throw new Error(data?.error || 'Failed to resolve media')

    const r = data.result
    let resolvedMedia = null

    try {
      resolvedMedia = JSON.parse(r.resolvedMediaJson)
    } catch {}

    return {
      title      : r.title || null,
      thumbnail  : r.thumbnailUrl || null,
      duration   : r.duration || null,
      platform   : r.platform || platform,
      author     : r.author || null,
      views      : r.views || null,
      likes      : r.likes || null,
      canonicalUrl: r.canonicalUrl || url,
      preview    : r.previewUrl || null,
      tunnel     : resolvedMedia?.tunnel || [],
      output     : resolvedMedia?.output || null,
      token      : r.mediaApiToken || null
    }
  }

  app.get('/download/scriptmind', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: 'Falta parametro ?url=',
          platforms: Object.keys(PLATFORMS)
        })
      }

      const result = await scriptmindResolve(url)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.response?.data?.error || err.message
      })
    }
  })

}
