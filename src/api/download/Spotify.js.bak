module.exports = function (app) {
  const axios = require('axios')
  async function musicfabSpotify(url) {
    const { data } = await axios.post(
      'https://musicfab.io/api/spotify',
      {
        url: url.trim()
      },
      {
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/120 Safari/537.36',
          'origin': 'https://musicfab.io',
          'referer': 'https://musicfab.io/'
        },
        timeout: 20000
      }
    )

    const meta = data?.data?.metadata

    return {
      title: meta?.name || null,
      artist: meta?.artist || null,
      album: meta?.album || null,
      duration: meta?.duration || null,
      thumbnail: meta?.image || null,
      download: meta?.download || null,
      raw: data
    }

  }

  app.get('/download/spotify/v3', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) {
        return res.json({
          status: false,
          error: 'Falta parametro ?url='
        })
      }

      const result =
        await musicfabSpotify(url)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {

      res.json({
        status: false,
        error:
          err.response?.data ||
          err.message
      })

    }

  })

}