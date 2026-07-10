const Tesseract = require('tesseract.js')
const axios = require('axios')
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')

const TMP_DIR = path.join(process.cwd(), 'tmp')
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true })

// ─── Descargar imagen a tmp ───────────────────────────────────
async function downloadImage(imageUrl) {
  const { data, headers } = await axios.get(imageUrl, {
    responseType: 'arraybuffer',
    timeout: 15000,
  })
  const ext = (headers['content-type'] || 'image/jpeg').split('/')[1]?.split(';')[0] || 'jpg'
  const fileName = crypto.randomBytes(8).toString('hex') + '.' + ext
  const filePath = path.join(TMP_DIR, fileName)
  fs.writeFileSync(filePath, Buffer.from(data))
  return filePath
}

// ─── Core OCR ────────────────────────────────────────────────
async function runOCR(source, lang = 'ind+eng') {
  const result = await Tesseract.recognize(source, lang, {
    logger: () => {},
  })

  let text = result.data.text
  text = text
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()

  return {
    text,
    confidence: result.data.confidence || null,
    words: result.data.words?.length || 0,
    lines: text.split('\n').filter(l => l.trim()).length,
  }
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /tools/ocr?url=https://ejemplo.com/imagen.jpg&lang=ind+eng
  app.get('/tools/ocr', async (req, res) => {
    try {
      const { url, lang = 'ind+eng' } = req.query

      if (!url)
        return res.status(400).json({
          status: false,
          message: '🍡 Falta el paramtero ?url= (URL de la imagen), &lang= (eng, spa, ind, por, fra, deu, jpn, chi_sim)',
          example: '/tools/ocr?url=https://school.anime.xyz/dl/xxx.jpg&lang=ind+eng',
        })

      // Descargar imagen
      const tmpPath = await downloadImage(url)

      try {
        const result = await runOCR(tmpPath, lang)

        return res.json({
          status: true,
          lang,
          confidence: result.confidence,
          words: result.words,
          lines: result.lines,
          text: result.text,
        })

      } finally {
        // Limpiar tmp
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath)
      }

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}