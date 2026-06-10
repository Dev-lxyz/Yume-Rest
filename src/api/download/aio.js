module.exports = function (app) {
  const axios = require('axios')

  const config = {
    apiUrl: 'https://api.vidssave.com/api/contentsite_api/media/parse',
    websiteUrl: 'https://vidssave.com',
    domain: 'api-ak.vidssave.com'
  }

  function randomUA() {
    const agents = [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36'
    ]

    return agents[Math.floor(Math.random() * agents.length)]
  }

  async function getAuth() {
    const ua = randomUA()

    const { data: html } = await axios.get(config.websiteUrl, {
      headers: {
        'User-Agent': ua
      },
      timeout: 30000
    })

    const patterns = [
      /auth['":\s]+['"](\d{8}[a-z]{7})['"]/i,
      /auth\s*=\s*['"](\d{8}[a-z]{7})['"]/i,
      /['"]auth['"]\s*:\s*['"](\d{8}[a-z]{7})['"]/i,
      /data-auth=['"](\d{8}[a-z]{7})['"]/i
    ]

    for (const p of patterns) {
      const m = html.match(p)
      if (m?.[1]) return m[1]
    }

    throw new Error('Auth key not found')
  }

  async function parse(url) {
    const auth = await getAuth()

    const params = new URLSearchParams()

    params.append('auth', auth)
    params.append('domain', config.domain)
    params.append('origin', 'source')
    params.append('link', url)

    const { data } = await axios.post(
      config.apiUrl,
      params.toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Origin': config.websiteUrl,
          'Referer': `${config.websiteUrl}/`,
          'User-Agent': randomUA()
        },
        timeout: 60000
      }
    )

    if (data.status !== 1) {
      throw new Error(
        data.msg ||
        data.message ||
        'Failed parsing media'
      )
    }

    return data.data
  }

  app.get('/download/aio', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          error: "Falta parámetro 'url'"
        })
      }

      const data = await parse(url)

      const videos = []
      const audios = []

      if (Array.isArray(data.media)) {
        for (const media of data.media) {

          if (
            media.type === 'video' &&
            Array.isArray(media.resources)
          ) {
            for (const r of media.resources) {
              if (r.download_url) {
                videos.push({
                  quality: r.quality,
                  format: r.format,
                  size: r.size,
                  download_url: r.download_url
                })
              }
            }
          }

          if (
            media.type === 'audio' &&
            Array.isArray(media.resources)
          ) {
            for (const r of media.resources) {
              if (r.download_url) {
                audios.push({
                  quality: r.quality,
                  format: r.format,
                  size: r.size,
                  download_url: r.download_url
                })
              }
            }
          }
        }
      }

      videos.sort((a, b) => {
        return (parseInt(b.quality) || 0) - (parseInt(a.quality) || 0)
      })

      res.json({
        status: true,
        title: data.title,
        thumbnail: data.thumbnail,
        duration: data.duration,
        videos,
        audios
      })

    } catch (err) {
      console.error('[VIDSSAVE]', err.message)

      res.status(500).json({
        status: false,
        error: err.message
      })
    }
  })
}