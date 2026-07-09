const axios = require('axios')

async function aioamane(url) {
  const { data } = await axios.get(
    'https://download.amane-acel.web.id/api/aio',
    {
      params: { url },
      headers: {
        'Referer': 'https://download.amane-acel.web.id/',
        'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/107.0.0.0 Mobile Safari/537.36',
      },
      timeout: 20000,
    }
  )
  return data
}

module.exports = function (app) {

  // GET /download/aio/v3?url=https://vt.tiktok.com/xxx
  app.get('/download/aio/v3', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const result = await aioamane(url)

      return res.json({ status: true, result })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err?.message || err,
      })
    }
  })

}