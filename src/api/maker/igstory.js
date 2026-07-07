const axios = require('axios')
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas')
const { writeFile, mkdir } = require('node:fs/promises')
const { existsSync } = require('node:fs')
const { join } = require('node:path')
const crypto = require('crypto')

const IGIMG_BG_URL       = 'https://raw.githubusercontent.com/Ditzzx-vibecoder/Assets/main/Image/igimg.png'
const FONT_SEMIBOLD_URL  = 'https://fonts.gstatic.com/s/inter/v18/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuGKYAZ9hiJ-Ek-_EeA.woff2'
const FONT_REGULAR_URL   = 'https://fonts.gstatic.com/s/inter/v18/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuLyfAZ9hiJ-Ek-_EeA.woff2'

const ASSETS_DIR    = join(process.cwd(), 'assets', 'igimg')
const FONTS_DIR     = join(ASSETS_DIR, 'fonts')
const BG_LOCAL      = join(ASSETS_DIR, 'igimg.png')
const FONT_SEMIBOLD = join(FONTS_DIR, 'Inter-SemiBold.woff2')
const FONT_REGULAR  = join(FONTS_DIR, 'Inter-Regular.woff2')
const FILES_DIR     = join(process.cwd(), 'files')

const BG_W = 898
const BG_H = 1600

// ─── Helpers ─────────────────────────────────────────────────
async function download(url) {
  const { data } = await axios.get(url, {
    responseType: 'arraybuffer',
    headers: { 'User-Agent': 'Mozilla/5.0' },
    maxRedirects: 5,
    timeout: 20000,
  })
  return Buffer.from(data)
}

async function setup() {
  await mkdir(ASSETS_DIR, { recursive: true })
  await mkdir(FONTS_DIR, { recursive: true })
  await mkdir(FILES_DIR, { recursive: true })

  if (!existsSync(BG_LOCAL)) {
    await writeFile(BG_LOCAL, await download(IGIMG_BG_URL))
  }
  if (!existsSync(FONT_SEMIBOLD)) {
    await writeFile(FONT_SEMIBOLD, await download(FONT_SEMIBOLD_URL))
  }
  if (!existsSync(FONT_REGULAR)) {
    await writeFile(FONT_REGULAR, await download(FONT_REGULAR_URL))
  }

  GlobalFonts.registerFromPath(FONT_SEMIBOLD, 'InterSemiBold')
  GlobalFonts.registerFromPath(FONT_REGULAR, 'InterRegular')
}

// ─── Canvas helpers ───────────────────────────────────────────
function roundedBottomClipPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + w, y)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y)
  ctx.closePath()
}

function roundedBottomOuterPath(ctx, x, y, w, h, r, bw) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.rect(x - bw, y, bw, h - radius)
  ctx.rect(x + w, y, bw, h - radius)
  ctx.moveTo(x - bw, y + h - radius)
  ctx.lineTo(x, y + h - radius)
  ctx.quadraticCurveTo(x, y + h, x + radius, y + h)
  ctx.lineTo(x + radius, y + h + bw)
  ctx.quadraticCurveTo(x - bw, y + h + bw, x - bw, y + h - radius)
  ctx.closePath()
  ctx.moveTo(x + w + bw, y + h - radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + w - radius, y + h + bw)
  ctx.quadraticCurveTo(x + w + bw, y + h + bw, x + w + bw, y + h - radius)
  ctx.closePath()
  ctx.rect(x + radius, y + h, w - radius * 2, bw)
}

function getContainSize(img, w, h) {
  const imgRatio = img.width / img.height
  const boxRatio = w / h
  let fw, fh
  if (imgRatio > boxRatio) { fw = w; fh = fw / imgRatio }
  else { fh = h; fw = fh * imgRatio }
  return { fw, fh }
}

function getCoverSize(img, w, h) {
  const imgRatio = img.width / img.height
  const boxRatio = w / h
  let fw, fh
  if (imgRatio > boxRatio) { fh = h; fw = fh * imgRatio }
  else { fw = w; fh = fw / imgRatio }
  return { fw, fh }
}

function resolveFontSize(ctx, cfg, fontFamily) {
  const { text, maxWidth, fontSize, minFontSize = 10 } = cfg
  if (!maxWidth) return fontSize
  let size = fontSize
  while (size > minFontSize) {
    ctx.font = `${size}px ${fontFamily}`
    if (ctx.measureText(text).width <= maxWidth) break
    size -= 1
  }
  return Math.max(size, minFontSize)
}

// ─── Draw functions ───────────────────────────────────────────
function drawFoto(ctx, img, zone) {
  const { a, b, c, d, radius } = zone
  const x = c, y = a, w = d - c, h = b - a

  ctx.save()
  roundedBottomClipPath(ctx, x, y, w, h, radius ?? 0)
  ctx.clip()
  ctx.filter = 'blur(28px)'
  ctx.drawImage(img, x - 40, y - 40, w + 80, h + 80)
  ctx.filter = 'none'
  const { fw, fh } = getContainSize(img, w, h)
  ctx.drawImage(img, x + (w - fw) / 2, y + (h - fh) / 2, fw, fh)
  ctx.restore()
}

function drawEdgeBlur(ctx, img, zone, edgeBlur) {
  const { a, b, c, d, radius } = zone
  const x = c, y = a, w = d - c, h = b - a
  const { fw, fh } = getCoverSize(img, w, h)
  const imgX = x + (w - fw) / 2
  const imgY = y + (h - fh) / 2

  ctx.save()
  roundedBottomOuterPath(ctx, x, y, w, h, radius ?? 0, edgeBlur.width)
  ctx.clip()
  ctx.filter = `blur(${edgeBlur.blur}px)`
  ctx.drawImage(img, imgX, imgY, fw, fh)
  ctx.filter = 'none'
  ctx.restore()
}

function drawPP(ctx, img, pp) {
  const { x, y, size } = pp
  const r = size / 2
  const dim = Math.min(img.width, img.height)
  const sx = (img.width - dim) / 2
  const sy = (img.height - dim) / 2

  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.closePath()
  ctx.clip()
  ctx.drawImage(img, sx, sy, dim, dim, x - r, y - r, size, size)
  ctx.restore()
}

function drawTeksNama(ctx, cfg, fontFamily) {
  ctx.save()
  const size = resolveFontSize(ctx, cfg, fontFamily)
  ctx.font = `${size}px ${fontFamily}`
  ctx.fillStyle = cfg.color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(cfg.text, cfg.x, cfg.y)
  ctx.restore()
}

function drawTeks(ctx, cfg, fontFamily) {
  ctx.save()
  ctx.font = `${cfg.fontSize}px ${fontFamily}`
  ctx.fillStyle = cfg.color
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText(cfg.text, cfg.x, cfg.y)
  ctx.restore()
}

// ─── Core ─────────────────────────────────────────────────────
async function generateIgimg({ photoUrl, ppUrl, name, username }) {
  await setup()

  const photoBuf = await download(photoUrl)
  const ppBuf    = await download(ppUrl)

  const canvas = createCanvas(BG_W, BG_H)
  const ctx    = canvas.getContext('2d')

  const bgImg    = await loadImage(BG_LOCAL)
  const photoImg = await loadImage(photoBuf)
  const ppImg    = await loadImage(ppBuf)

  ctx.drawImage(bgImg, 0, 0, BG_W, BG_H)

  const fotoZone = { a: 136, b: 912, c: 38, d: 860, radius: 20 }
  const edgeBlur = { width: 3, blur: 10 }
  const ppCfg    = { x: 110, y: 82, size: 80 }

  drawFoto(ctx, photoImg, fotoZone)
  drawEdgeBlur(ctx, photoImg, fotoZone, edgeBlur)
  drawPP(ctx, ppImg, ppCfg)

  drawTeksNama(ctx, {
    x: 170, y: 58, fontSize: 25, maxWidth: 500, minFontSize: 16,
    text: name, color: '#feffff',
  }, 'InterSemiBold')

  drawTeks(ctx, {
    x: 170, y: 90, fontSize: 17,
    text: username.startsWith('@') ? username : `@${username}`,
    color: '#8c8d91',
  }, 'InterRegular')

  const fileName = crypto.randomBytes(10).toString('hex') + '.png'
  const filePath = join(FILES_DIR, fileName)
  await writeFile(filePath, await canvas.encode('png'))

  return fileName
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // Precargar assets
  setup().catch(console.error)

  // GET /maker/igimg?photo=https://...&pp=https://...&name=Someone&username=@user
  app.get('/maker/igstory', async (req, res) => {
    try {
      const {
        photo,
        pp,
        name = 'Someone',
        username = '@user',
      } = req.query

      if (!photo)
        return res.status(400).json({ status: false, message: 'Falta ?photo= (URL de la foto)' })

      if (!pp)
        return res.status(400).json({ status: false, message: 'Falta ?pp= (URL de la foto de perfil)' })

      const fileName = await generateIgimg({ photoUrl: photo, ppUrl: pp, name, username })
      const baseUrl = `${req.protocol}://${req.get('host')}`

      return res.json({
        status: true,
        name,
        username: username.startsWith('@') ? username : `@${username}`,
        image: `${baseUrl}/files/${fileName}`,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}