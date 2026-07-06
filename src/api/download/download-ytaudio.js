const axios = require('axios')
const qs = require('qs')

module.exports = function (app) {

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Mobile Safari/537.36',
    'Accept-Encoding': 'gzip, deflate, br, zstd',
    'sec-ch-ua-platform': '"Android"',
    'sec-ch-ua': '"Chromium";v="146", "Not-A.Brand";v="24", "Google Chrome";v="146"',
    'sec-ch-ua-mobile': '?1',
    'x-requested-with': 'XMLHttpRequest',
    'dnt': '1',
    'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
    'origin': 'https://app.ytdown.to',
    'sec-fetch-site': 'same-origin',
    'sec-fetch-mode': 'cors',
    'sec-fetch-dest': 'empty',
    'referer': 'https://app.ytdown.to/id23/',
    'accept-language': 'id,en-US;q=0.9,en;q=0.8,ja;q=0.7',
    'priority': 'u=1, i'
  }

  async function ytdown(url) {
    const { data } = await axios.post(
      'https://app.ytdown.to/proxy.php',
      qs.stringify({ url }),
      { headers: HEADERS }
    )
    return data
  }

  app.get('/download/ytaudio', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const data = await ytdown(url)

      // Si la API devuelve error
      if (data?.error || !data) {
        return res.json({ status: false, error: data?.message || 'No se pudo procesar el video' })
      }

      res.json({ status: true, ...data })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}