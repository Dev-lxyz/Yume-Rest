const axios = require('axios')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const gemini = require('../../lib/gemini-v2.js')

const TMP_DIR = path.join(__dirname, 'tmp')
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true })

module.exports = function (app) {

  // GET /ai/editimg?image=https://...&prompt=hazlo estilo cyberpunk
  app.get('/ai/editimg', async (req, res) => {
    const tmpFiles = []

    try {
      const { image, prompt } = req.query

      if (!image) return res.json({ status: false, message: '🍡 Falta el parametro ?image=' })
      if (!prompt) return res.json({ status: false, message: '🍡 Falta el parametro ?prompt=' })

      const id = Date.now() + '_' + crypto.randomBytes(4).toString('hex')

      // ─── descarga la imagen de origen a un archivo temporal ───
      const imgRes = await axios.get(image, { responseType: 'arraybuffer', timeout: 30000 })
      const inputPath = path.join(TMP_DIR, `in_${id}.jpg`)
      fs.writeFileSync(inputPath, imgRes.data)
      tmpFiles.push(inputPath)

      const outputPath = path.join(TMP_DIR, `out_${id}.png`)
      tmpFiles.push(outputPath)

      // ─── edita la imagen via Gemini ───
      const result = await gemini.generateImageToImage(prompt, inputPath, null, null, outputPath)

      if (!result.savedTo || !fs.existsSync(outputPath)) {
        return res.json({
          status: false,
          message: 'Gemini no devolvió ninguna imagen',
          reply: result.reply || null
        })
      }

      res.set('Content-Type', 'image/png')
      res.send(fs.readFileSync(outputPath))

    } catch (err) {
      res.json({ status: false, message: err.message })
    } finally {
      for (const f of tmpFiles) {
        try { fs.unlinkSync(f) } catch (_) {}
      }
    }
  })
}
