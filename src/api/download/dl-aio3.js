module.exports = function (app) {

  const axios = require('axios')

  const TOOLS = [
    'apple-music-downloader', 'douyin-downloader', 'facebook-video-downloader',
    'instagram-reels-downloader', 'instagram-story-downloader', 'instagram-video-downloader',
    'likee-downloader', 'linkedin-video-downloader', 'pinterest-video-downloader',
    'soundcloud-downloader', 'spotify-downloader', 'tiktok-photo-downloader',
    'tiktok-story-downloader', 'tiktok-video-downloader', 'twitter-gif-downloader',
    'twitter-video-downloader', 'youtube-monetization-checker', 'youtube-money-calculator',
    'youtube-tags-extractor', 'youtube-thumbnail-downloader', 'youtube-transcript',
    'youtube-video-downloader'
  ]

  async function wowdownloader(url, tool) {
    if (!url.includes('https://')) throw new Error('Invalid url.')
    if (!TOOLS.includes(tool)) throw new Error(`Invalid tool. Available: ${TOOLS.join(', ')}`)

    const { data: html, headers } = await axios.get(`https://wowdownloader.com/tool/${tool}`, {
      headers: { 'user-agent': 'Neo/1.0' },
      timeout: 15000
    })

    const csrfToken = html.match(/<meta name="csrf-token" content="([^"]+)">/)?.[1]
    if (!csrfToken) throw new Error('Failed to get token.')

    const cookie = headers['set-cookie']?.map(c => c.split(';')[0]).join('; ')

    const { data } = await axios.post('https://wowdownloader.com/api/download', {
      url, tool
    }, {
      headers: {
        origin: 'https://wowdownloader.com',
        referer: `https://wowdownloader.com/tool/${tool}`,
        'x-csrf-token': csrfToken,
        cookie,
        'content-type': 'application/json',
        'user-agent': 'Neo/1.0'
      },
      timeout: 30000
    })

    return data
  }

  app.get('/download/wow', async (req, res) => {
    try {
      const { url, tool } = req.query

      if (!url || !tool) {
        return res.json({
          status: false,
          error: 'Faltan parametros ?url= y ?tool=',
          tools: TOOLS
        })
      }

      const result = await wowdownloader(url, tool)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.response?.data?.error || err.message
      })
    }
  })

  // Lista de tools disponibles
  app.get('/download/wow/tools', (req, res) => {
    res.json({
      status: true,
      data: TOOLS
    })
  })

}
