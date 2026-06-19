const axios = require('axios')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms))

const FILES_DIR = path.join(process.cwd(), 'files')
if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true })

async function fetchSticker(text, attempt = 1) {
  try {
    const response = await axios.get('https://skyzxu-brat.hf.space/brat', {
      params: { text },
      responseType: 'arraybuffer',
      timeout: 30000,
    })
    return response.data
  } catch (error) {
    if (error.response?.status === 429 && attempt <= 3) {
      const retryAfter = error.response.headers['retry-after'] || 5
      await delay(retryAfter * 1000)
      return fetchSticker(text, attempt + 1)
    }
    throw error
  }
}

module.exports = function (app) {

  // GET /canvas/brat?text=hola mundo
  app.get('/canvas/brat/v2', async (req, res) => {
    try {
      const { text } = req.query

      if (!text)
        return res.status(400).json({
          status: false,
          message: 'Falta ?text=',
        })

      const buffer = await fetchSticker(text)

      const id = crypto.randomBytes(10).toString('hex')
      const fileName = `${id}.webp`
      const filePath = path.join(FILES_DIR, fileName)

      fs.writeFileSync(filePath, buffer)

      const baseUrl = `${req.protocol}://${req.get('host')}`

      return res.json({
        status: true,
        text,
        sticker: `${baseUrl}/files/${fileName}`,
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.response?.status === 429
          ? 'Demasiadas solicitudes, intenta de nuevo en unos segundos'
          : err.message,
      })
    }
  })

}