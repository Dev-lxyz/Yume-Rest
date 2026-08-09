const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas')
const path = require('path')

// Asegúrate de tener el archivo de fuente en esta ruta relativa al proyecto
GlobalFonts.registerFromPath(path.join(__dirname, 'font', 'Poppins-SemiBold.ttf'), 'Poppins')

async function fakeframemusic(image, judul, artist) {
  const bg = await loadImage('https://raw.githubusercontent.com/RIFKIror/Assest/refs/heads/main/img/589f67a8775acfb204206049b56d9964.webp.jpg')
  const album = await loadImage(image)
  const canvas = createCanvas(bg.width, bg.height)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(bg, 0, 0)

  const albumX = 88
  const albumY = 150
  const albumWidth = 557
  const albumHeight = 560
  const radius = 22

  ctx.save()
  ctx.beginPath()
  ctx.moveTo(albumX + radius, albumY)
  ctx.arcTo(albumX + albumWidth, albumY, albumX + albumWidth, albumY + albumHeight, radius)
  ctx.arcTo(albumX + albumWidth, albumY + albumHeight, albumX, albumY + albumHeight, radius)
  ctx.arcTo(albumX, albumY + albumHeight, albumX, albumY, radius)
  ctx.arcTo(albumX, albumY, albumX + albumWidth, albumY, radius)
  ctx.closePath()
  ctx.clip()

  const scale = Math.max(albumWidth / album.width, albumHeight / album.height)
  const drawWidth = album.width * scale
  const drawHeight = album.height * scale
  const dx = albumX + (albumWidth - drawWidth) / 2
  const dy = albumY + (albumHeight - drawHeight) / 2
  ctx.drawImage(album, dx, dy, drawWidth, drawHeight)
  ctx.restore()

  const titleX = 92
  const titleY = 810
  const titleSize = 36
  const titleWidth = 500
  ctx.font = `${titleSize}px Poppins`
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  let title = judul
  while (ctx.measureText(title).width > titleWidth && title.length > 0) {
    title = title.slice(0, -1)
  }
  if (title !== judul) title += '...'
  ctx.fillText(title, titleX, titleY)

  const artistX = 92
  const artistY = 845
  const artistSize = 24
  const artistWidth = 500
  ctx.font = `${artistSize}px Poppins`
  ctx.fillStyle = '#d8d8d8'
  let singer = artist
  while (ctx.measureText(singer).width > artistWidth && singer.length > 0) {
    singer = singer.slice(0, -1)
  }
  if (singer !== artist) singer += '...'
  ctx.fillText(singer, artistX, artistY)

  return canvas.encode('png')
}

module.exports = function (app) {

  // ─── Cache 5 minutos ───
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function cacheKey({ image, title, artist }) {
    return `${image}|${title}|${artist}`
  }

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  // GET /maker/musicframe?image=https://...&title=...&artist=...
  app.get('/maker/musicframe', async (req, res) => {
    try {
      const { image, title, artist } = req.query

      if (!image) return res.json({ status: false, message: '🍡 Falta el parametro ?image=' })
      if (!title) return res.json({ status: false, message: '🍡 Falta el parametro ?title=' })
      if (!artist) return res.json({ status: false, message: '🍡 Falta el parametro ?artist=' })

      const key = cacheKey({ image, title, artist })
      const cached = getCache(key)
      if (cached) {
        res.set('Content-Type', 'image/png')
        res.set('X-Cache', 'HIT')
        return res.send(cached)
      }

      const buffer = await fakeframemusic(image, title, artist)

      setCache(key, buffer)

      res.set('Content-Type', 'image/png')
      res.set('X-Cache', 'MISS')
      res.send(buffer)

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
