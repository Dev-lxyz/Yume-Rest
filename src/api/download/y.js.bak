module.exports = function (app) {

  const axios = require('axios')

  const baseUrl = 'https://cv76.ytcdn.app/api/json/convert'

  async function ytDownload(url, format = 'mp3', quality = '128kbps') {
    const search = await axios('https://x2download.app/api/ajaxSearch', {
      method: 'POST',
      data: {
        q: url,
        vt: 'home',
      },
      headers: {
        'Accept': '*/*',
        'Accept-Encoding': 'gzip, deflate, br',
        'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'Origin': 'https://x2download.app',
        'Referer': 'https://x2download.app/id40/download-youtube-to-mp3',
        'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
        'X-Requested-With': 'XMLHttpRequest',
      },
    })

    const id = search.data.vid
    const token = search.data.token
    const pire = search.data.timeExpires

    const data = {
      v_id: id,
      ftype: format,
      fquality: quality,
      fname: search.data.fn,
      token: token,
      timeExpire: pire,
    }

    const headers = {
      'Accept': '*/*',
      'Accept-Encoding': 'gzip, deflate, br',
      'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'Origin': 'https://x2download.app',
      'Referer': 'https://x2download.app/',
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36',
    }

    let attempts = 0
    const maxAttempts = 30 // 30 * 3s = 90s tope, evita loop infinito

    while (attempts < maxAttempts) {
      attempts++

      const convert = await axios(baseUrl, {
        method: 'POST',
        data,
        headers,
      })

      const code = convert.data.statusCode

      if (code === 200) {
        return {
          title: search.data.title,
          thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
          format,
          quality,
          download: convert.data.result,
        }
      }

      if (convert.data.result === 'Converting') {
        await new Promise(resolve => setTimeout(resolve, 3000))
        continue
      }

      // cualquier otro resultado distinto de 200 o "Converting" es un error
      throw new Error(`Conversion fallida: ${JSON.stringify(convert.data.result)}`)
    }

    throw new Error('Timeout: la conversion no termino a tiempo')
  }

  app.get('/download/x2download', async (req, res) => {
    try {
      const { url, format, quality } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: "Falta parametro ?url="
        })
      }

      const fmt = (format || 'mp3').toLowerCase()
      const q = quality || (fmt === 'mp3' ? '128kbps' : '360p')

      const result = await ytDownload(url, fmt, q)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
