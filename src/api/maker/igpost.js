const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

module.exports = function (app) {

  const FILES_DIR = path.join(__dirname, 'files')
  if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true })

  // Registrar fuente
  const fontPath = path.join(__dirname, 'font', 'Poppins-SemiBold.ttf')

  async function loadAssets() {
    if (!fs.existsSync(fontPath)) {
      const res = await fetch('https://github.com/google/fonts/raw/main/ofl/poppins/Poppins-SemiBold.ttf')
      const buf = Buffer.from(await res.arrayBuffer())
      fs.mkdirSync(path.join(__dirname, 'font'), { recursive: true })
      fs.writeFileSync(fontPath, buf)
    }
    GlobalFonts.registerFromPath(fontPath, 'Poppins')
  }

  async function getBuffer(url) {
    const res = await fetch(url)
    return Buffer.from(await res.arrayBuffer())
  }

  async function fakePost(pp, username, media) {
    await loadAssets()

    const [template, avatar, image] = await Promise.all([
      loadImage('https://raw.githubusercontent.com/RIFKIror/Assest/refs/heads/main/img/3ef6521c0c922daeb2e298d694a19e6e.jpg'),
      loadImage(await getBuffer(pp)),
      loadImage(await getBuffer(media))
    ])

    const canvas = createCanvas(template.width, template.height)
    const ctx = canvas.getContext('2d')

    // Fondo template
    ctx.drawImage(template, 0, 0)

    // Imagen principal
    ctx.drawImage(image, 53, 215, 610, 845)

    // Avatar circular
    const ppX = 116, ppY = 148, ppSize = 65
    ctx.save()
    ctx.beginPath()
    ctx.arc(ppX + ppSize / 2, ppY + ppSize / 2, ppSize / 2, 0, Math.PI * 2)
    ctx.closePath()
    ctx.clip()
    ctx.drawImage(avatar, ppX, ppY, ppSize, ppSize)
    ctx.restore()

    // Username
    ctx.font = '25px Poppins'
    ctx.fillStyle = '#7A3232'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(username, 190, 178)

    return canvas.encode('png')
  }

  // GET /tools/fakepost?pp=URL&username=@zhuxin&media=URL
  app.get('/tools/fakepost', async (req, res) => {
    try {
      const { pp, username, media } = req.query

      if (!pp || !username || !media)
        return res.json({ status: false, error: 'Faltan parametros: ?pp=&username=&media=' })

      const buffer = await fakePost(pp, username, media)

      // Guardar en /files
      const filename = `fakepost_${crypto.randomBytes(8).toString('hex')}.png`
      const filePath = path.join(FILES_DIR, filename)
      fs.writeFileSync(filePath, buffer)

      // Auto-eliminar en 10 minutos
      setTimeout(() => {
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
      }, 10 * 60 * 1000)

      const host = `${req.protocol}://${req.get('host')}`

      res.json({
        status: true,
        url: `${host}/files/d?token=${filename.replace('.png', '')}&exp=${Date.now() + 10 * 60 * 1000}`,
        filename
      })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}