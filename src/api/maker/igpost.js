const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas')
const fs = require('fs')
const path = require('path')

module.exports = function (app) {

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

    ctx.drawImage(template, 0, 0)
    ctx.drawImage(image, 53, 215, 610, 845)

    const ppX = 116, ppY = 148, ppSize = 65
    ctx.save()
    ctx.beginPath()
    ctx.arc(ppX + ppSize / 2, ppY + ppSize / 2, ppSize / 2, 0, Math.PI * 2)
    ctx.closePath()
    ctx.clip()
    ctx.drawImage(avatar, ppX, ppY, ppSize, ppSize)
    ctx.restore()

    ctx.font = '25px Poppins'
    ctx.fillStyle = '#7A3232'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(username, 190, 178)

    return canvas.encode('png')
  }

  app.get('/maker/igpost', async (req, res) => {
    try {
      const { pp, username, media } = req.query

      if (!pp || !username || !media)
        return res.json({ status: false, error: 'Faltan parametros: ?pp=&username=&media=' })

      const buffer = await fakePost(pp, username, media)

      // ← Devolver imagen directo
      res.setHeader('Content-Type', 'image/png')
      res.setHeader('Content-Disposition', 'inline; filename="igpost.png"')
      res.send(buffer)

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}