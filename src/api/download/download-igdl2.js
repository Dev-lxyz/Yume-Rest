const axios = require('axios')

const API = 'https://saveig.in/wp-json/visolix/api/download'

async function saveig(url) {
  const { data: json } = await axios.post(
    API,
    { url, format: '', captcha_response: null },
    {
      headers: {
        'accept': '*/*',
        'content-type': 'application/json',
        'origin': 'https://saveig.in',
        'referer': 'https://saveig.in/',
        'x-visolix-nonce': '66b14bdf91',
      },
      timeout: 20000,
    }
  )

  if (!json.status) throw new Error('Failed to fetch media')

  const results = [...json.data.matchAll(/href="([^"]*dl\.php\?id=[^"]+)"/g)]
    .map(m => m[1].replace(/&amp;/g, '&'))

  return { total: results.length, result: results }
}

module.exports = function (app) {

  // GET /download/saveig?url=https://www.instagram.com/p/...
  app.get('/download/igdl/v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      if (!url.includes('instagram.com'))
        return res.status(400).json({ status: false, message: 'URL debe ser de Instagram' })

      const result = await saveig(url)

      return res.json({ status: true, url, ...result })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}