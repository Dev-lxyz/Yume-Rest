/*
 * GetDL Space
 *
 * Author: Ryusei Hoshino (https://github.com/dev-ryusei-hoshino)
 * Base: https://getdl.space
 * Source: https://whatsapp.com/channel/0029VbDnVYyK0IBjO8RGfq3N
 *
 * Note: Jangan di hapus we em nya, hargai dev-scraper kecil! >:(
 */

module.exports = function (app) {
  const axios = require('axios')

  const API = 'https://getdl.space/api/download'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    headers: {
      'Accept': 'application/json, text/plain, */*',
      'Content-Type': 'application/json',
      'Origin': 'https://getdl.space',
      'Referer': 'https://getdl.space/',
      'User-Agent': UA
    },
    validateStatus: () => true
  })

  async function getdlDownload(url) {
    try {
      const { data, status } = await client.post(API, { url })

      if (status !== 200) {
        return {
          status: false,
          code: status,
          message: `HTTP ${status}`
        }
      }

      // Si la API devuelve su propio status, lo respetamos
      if (typeof data === 'object' && data !== null && 'status' in data) {
        return {
          status: data.status === true || data.status === 'true',
          data
        }
      }

      return {
        status: true,
        data
      }

    } catch (e) {
      return {
        status: false,
        message: e.response?.data
          ? typeof e.response.data === 'string'
            ? e.response.data
            : JSON.stringify(e.response.data)
          : e.message
      }
    }
  }

  app.get('/download/aio/v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const result = await getdlDownload(url)
      res.json(result)

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}