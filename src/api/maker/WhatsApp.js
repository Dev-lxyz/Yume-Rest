const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas')
const fs = require('fs')
const path = require('path')

module.exports = function (app) {

  const potong_atas = 50
  const FILES_DIR = path.join(__dirname, 'files')

  // Crear carpeta files si no existe
  if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true })

  async function getBuffer(url) {
    const res = await fetch(url)
    const arrayBuffer = await res.arrayBuffer()
    return Buffer.from(arrayBuffer)
  }

  function drawCircleImg(ctx, img, x, y, size) {
    ctx.save()
    ctx.beginPath()
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2)
    ctx.closePath()
    ctx.clip()
    ctx.drawImage(img, x, y, size, size)
    ctx.restore()
  }

  async function loadAssets() {
    const fontPath = path.join(__dirname, 'WhatsAppFont.ttf')
    if (!fs.existsSync(fontPath)) {
      const res = await fetch('https://uploader.zenzxz.dpdns.org/uploads/1775659852069.ttf')
      const arrayBuffer = await res.arrayBuffer()
      fs.writeFileSync(fontPath, Buffer.from(arrayBuffer))
    }
    GlobalFonts.registerFromPath(fontPath, 'WhatsApp')
  }

  async function fakewa({ ppurl, nama, tentang, telepon }) {
    await loadAssets()

    const bgUrl = 'https://uploader.zenzxz.dpdns.org/uploads/1775722039920.png'

    const [bgBuffer, ppBuffer] = await Promise.all([
      getBuffer(bgUrl),
      getBuffer(ppurl)
    ])

    const bg    = await loadImage(bgBuffer)
    const ppImg = await loadImage(ppBuffer)

    const canvasHeight = bg.height - potong_atas
    const canvas = createCanvas(bg.width, canvasHeight)
    const ctx = canvas.getContext('2d')

    ctx.drawImage(bg, 0, potong_atas, bg.width, bg.height - potong_atas, 0, 0, bg.width, canvasHeight)

    drawCircleImg(ctx, ppImg, 360, 200 - potong_atas, 360)

    ctx.fillStyle = '#889093'
    ctx.font = '30px WhatsApp'
    ctx.textAlign = 'left'

    ctx.fillText(nama,    157, 870  - potong_atas)
    ctx.fillText(tentang, 169, 1030 - potong_atas)
    ctx.fillText(telepon, 172, 1190 - potong_atas)

    return canvas.toBuffer('image/png')
  }

  // ─── Servir archivos estáticos desde /files ───────────────
  app.get('/files/:id', (req, res) => {
    const filePath = path.join(FILES_DIR, req.params.id)
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ status: false, error: 'Archivo no encontrado' })
    }
    res.setHeader('Content-Type', 'image/png')
    res.sendFile(filePath)
  })

  // ─── Generar imagen y guardar ─────────────────────────────
  app.get('/tools/fakewa', async (req, res) => {
    try {
      const { pp, nama, tentang, telepon } = req.query

      if (!pp || !nama || !tentang || !telepon) {
        return res.json({
          status: false,
          error: 'Faltan parametros: ?pp=&nama=&tentang=&telepon='
        })
      }

      const buffer = await fakewa({ ppurl: pp, nama, tentang, telepon })

      // Guardar con nombre único
      const filename = `fakewa_${Date.now()}.png`
      const filePath = path.join(FILES_DIR, filename)
      fs.writeFileSync(filePath, buffer)

      // Construir URL
      const host = `${req.protocol}://${req.get('host')}`
      const fileUrl = `${host}/files/${filename}`

      res.json({
        status: true,
        url: fileUrl,
        filename
      })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}