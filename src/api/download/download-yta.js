module.exports = function (app) {
  const axios = require('axios')

  const BASE = 'https://p.savenow.to'
  const APIKEY = 'dfcb6d76f2f6a9894gjkege8a4ab232222'

  const HEADERS = {
    'User-Agent':
      'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:152.0) Gecko/20100101 Firefox/152.0',
    'Accept': '*/*',
    'Accept-Language': 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
    'Referer': 'https://y2down.cc/',
    'Origin': 'https://y2down.cc'
  }

  // axios instance con timeout
  const client = axios.create({
    timeout: 20000,
    headers: HEADERS,
    validateStatus: () => true // no lanzar por 4xx/5xx
  })

  // Convierte bytes a MB con 2 decimales
  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  async function getSizeMB(downloadUrl) {
    if (!downloadUrl) return { size_bytes: null, SizeMB: null }
    try {
      const head = await axios.head(downloadUrl, {
        timeout: 10000,
        headers: HEADERS,
        validateStatus: () => true
      })
      const len = head.headers?.['content-length']
      if (len) {
        const bytes = Number(len)
        return { size_bytes: bytes, SizeMB: toMB(bytes) }
      }
    } catch (_) {}
    return { size_bytes: null, SizeMB: null }
  }

  async function download(url, format = '360') {
    const params = new URLSearchParams({ format, url, apikey: APIKEY })

    const initRes = await client.get(`${BASE}/api/v2/download?${params}`)
    const initData = initRes.data

    if (!initData || !initData.success) {
      throw new Error(
        'Init fallo: ' +
          (initData ? JSON.stringify(initData) : String(initRes.data).slice(0, 200))
      )
    }

    const progressUrl = `${BASE}/api/progress?id=${initData.id}`

    let attempts = 0
    while (attempts < 60) {
      attempts++
      await new Promise(r => setTimeout(r, 1000))

      const progRes = await client.get(progressUrl)
      const progData = progRes.data

      if (progData && progData.success && progData.download_url) {
        return {
          download_url: progData.download_url,
          title: progData.title || null,
          format: progData.format || format,
          size_bytes: progData.size || progData.filesize || null
        }
      }
    }

    throw new Error('Timeout: no se obtuvo download_url')
  }

  app.get('/download/yta', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const result = await download(url, format)

      // Calcular SizeMB: primero del response, luego HEAD
      let sizeBytes = result.size_bytes || null
      let sizeMB = toMB(sizeBytes)

      if (sizeMB === null) {
        const s = await getSizeMB(result.download_url)
        sizeBytes = s.size_bytes
        sizeMB = s.SizeMB
      }

      res.json({
        status: true,
        data: {
          title: result.title,
          format: result.format,
          dl: result.download_url,
          size_bytes: sizeBytes,
          SizeMB: sizeMB
        }
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}