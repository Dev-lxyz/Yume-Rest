/*
Source : https://whatsapp.com/channel/0029VbCHRSDAzNboLatr0W0o/471
Creator : Ditzzx
*/

const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas')
const { writeFileSync, existsSync, readFileSync } = require('fs')
const path = require('path')

const THEMES = {
  aliceblue: { bg: '#f0f8ff', text: '#000000' },
  antiquewhite: { bg: '#faebd7', text: '#000000' },
  aqua: { bg: '#00ffff', text: '#000000' },
  aquamarine: { bg: '#7fffd4', text: '#000000' },
  azure: { bg: '#f0ffff', text: '#000000' },
  beige: { bg: '#f5f5dc', text: '#000000' },
  bisque: { bg: '#ffe4c4', text: '#000000' },
  black: { bg: '#000000', text: '#ffffff' },
  blanchedalmond: { bg: '#ffebcd', text: '#000000' },
  blue: { bg: '#0000ff', text: '#ffffff' },
  blueviolet: { bg: '#8a2be2', text: '#ffffff' },
  brown: { bg: '#a52a2a', text: '#ffffff' },
  burlywood: { bg: '#deb887', text: '#000000' },
  cadetblue: { bg: '#5f9ea0', text: '#ffffff' },
  chartreuse: { bg: '#7fff00', text: '#000000' },
  chocolate: { bg: '#d2691e', text: '#ffffff' },
  coral: { bg: '#ff7f50', text: '#ffffff' },
  cornflowerblue: { bg: '#6495ed', text: '#ffffff' },
  cornsilk: { bg: '#fff8dc', text: '#000000' },
  crimson: { bg: '#dc143c', text: '#ffffff' },
  cyan: { bg: '#00ffff', text: '#000000' },
  darkblue: { bg: '#00008b', text: '#ffffff' },
  darkcyan: { bg: '#008b8b', text: '#ffffff' },
  darkgoldenrod: { bg: '#b8860b', text: '#ffffff' },
  darkgray: { bg: '#a9a9a9', text: '#ffffff' },
  darkgreen: { bg: '#006400', text: '#ffffff' },
  darkgrey: { bg: '#a9a9a9', text: '#ffffff' },
  darkkhaki: { bg: '#bdb76b', text: '#ffffff' },
  darkmagenta: { bg: '#8b008b', text: '#ffffff' },
  darkolivegreen: { bg: '#556b2f', text: '#ffffff' },
  darkorange: { bg: '#ff8c00', text: '#ffffff' },
  darkorchid: { bg: '#9932cc', text: '#ffffff' },
  darkred: { bg: '#8b0000', text: '#ffffff' },
  darksalmon: { bg: '#e9967a', text: '#ffffff' },
  darkseagreen: { bg: '#8fbc8f', text: '#ffffff' },
  darkslateblue: { bg: '#483d8b', text: '#ffffff' },
  darkslategray: { bg: '#2f4f4f', text: '#ffffff' },
  darkslategrey: { bg: '#2f4f4f', text: '#ffffff' },
  darkturquoise: { bg: '#00ced1', text: '#ffffff' },
  darkviolet: { bg: '#9400d3', text: '#ffffff' },
  deeppink: { bg: '#ff1493', text: '#ffffff' },
  deepskyblue: { bg: '#00bfff', text: '#ffffff' },
  dimgray: { bg: '#696969', text: '#ffffff' },
  dimgrey: { bg: '#696969', text: '#ffffff' },
  dodgerblue: { bg: '#1e90ff', text: '#ffffff' },
  firebrick: { bg: '#b22222', text: '#ffffff' },
  floralwhite: { bg: '#fffaf0', text: '#000000' },
  forestgreen: { bg: '#228b22', text: '#ffffff' },
  fuchsia: { bg: '#ff00ff', text: '#ffffff' },
  gainsboro: { bg: '#dcdcdc', text: '#000000' },
  ghostwhite: { bg: '#f8f8ff', text: '#000000' },
  gold: { bg: '#ffd700', text: '#000000' },
  goldenrod: { bg: '#daa520', text: '#ffffff' },
  gray: { bg: '#808080', text: '#ffffff' },
  green: { bg: '#8ace00', text: '#ffffff' },
  greenyellow: { bg: '#adff2f', text: '#000000' },
  grey: { bg: '#808080', text: '#ffffff' },
  honeydew: { bg: '#f0fff0', text: '#000000' },
  hotpink: { bg: '#ff69b4', text: '#ffffff' },
  indianred: { bg: '#cd5c5c', text: '#ffffff' },
  indigo: { bg: '#4b0082', text: '#ffffff' },
  ivory: { bg: '#fffff0', text: '#000000' },
  khaki: { bg: '#f0e68c', text: '#000000' },
  lavender: { bg: '#e6e6fa', text: '#000000' },
  lavenderblush: { bg: '#fff0f5', text: '#000000' },
  lawngreen: { bg: '#7cfc00', text: '#000000' },
  lemonchiffon: { bg: '#fffacd', text: '#000000' },
  lightblue: { bg: '#add8e6', text: '#000000' },
  lightcoral: { bg: '#f08080', text: '#ffffff' },
  lightcyan: { bg: '#e0ffff', text: '#000000' },
  lightgoldenrodyellow: { bg: '#fafad2', text: '#000000' },
  lightgray: { bg: '#d3d3d3', text: '#000000' },
  lightgreen: { bg: '#90ee90', text: '#000000' },
  lightgrey: { bg: '#d3d3d3', text: '#000000' },
  lightpink: { bg: '#ffb6c1', text: '#000000' },
  lightsalmon: { bg: '#ffa07a', text: '#ffffff' },
  lightseagreen: { bg: '#20b2aa', text: '#ffffff' },
  lightskyblue: { bg: '#87cefa', text: '#000000' },
  lightslategray: { bg: '#778899', text: '#ffffff' },
  lightslategrey: { bg: '#778899', text: '#ffffff' },
  lightsteelblue: { bg: '#b0c4de', text: '#000000' },
  lightyellow: { bg: '#ffffe0', text: '#000000' },
  lime: { bg: '#00ff00', text: '#000000' },
  limegreen: { bg: '#32cd32', text: '#ffffff' },
  linen: { bg: '#faf0e6', text: '#000000' },
  magenta: { bg: '#ff00ff', text: '#ffffff' },
  maroon: { bg: '#800000', text: '#ffffff' },
  mediumaquamarine: { bg: '#66cdaa', text: '#ffffff' },
  mediumblue: { bg: '#0000cd', text: '#ffffff' },
  mediumorchid: { bg: '#ba55d3', text: '#ffffff' },
  mediumpurple: { bg: '#9370db', text: '#ffffff' },
  mediumseagreen: { bg: '#3cb371', text: '#ffffff' },
  mediumslateblue: { bg: '#7b68ee', text: '#ffffff' },
  mediumspringgreen: { bg: '#00fa9a', text: '#000000' },
  mediumturquoise: { bg: '#48d1cc', text: '#000000' },
  mediumvioletred: { bg: '#c71585', text: '#ffffff' },
  midnightblue: { bg: '#191970', text: '#ffffff' },
  mintcream: { bg: '#f5fffa', text: '#000000' },
  mistyrose: { bg: '#ffe4e1', text: '#000000' },
  moccasin: { bg: '#ffe4b5', text: '#000000' },
  navajowhite: { bg: '#ffdead', text: '#000000' },
  navy: { bg: '#000080', text: '#ffffff' },
  oldlace: { bg: '#fdf5e6', text: '#000000' },
  olive: { bg: '#808000', text: '#ffffff' },
  olivedrab: { bg: '#6b8e23', text: '#ffffff' },
  orange: { bg: '#ffa500', text: '#ffffff' },
  orangered: { bg: '#ff4500', text: '#ffffff' },
  orchid: { bg: '#da70d6', text: '#ffffff' },
  palegoldenrod: { bg: '#eee8aa', text: '#000000' },
  palegreen: { bg: '#98fb98', text: '#000000' },
  paleturquoise: { bg: '#afeeee', text: '#000000' },
  palevioletred: { bg: '#db7093', text: '#ffffff' },
  papayawhip: { bg: '#ffefd5', text: '#000000' },
  peachpuff: { bg: '#ffdab9', text: '#000000' },
  peru: { bg: '#cd853f', text: '#ffffff' },
  pink: { bg: '#ffc0cb', text: '#000000' },
  plum: { bg: '#dda0dd', text: '#ffffff' },
  powderblue: { bg: '#b0e0e6', text: '#000000' },
  purple: { bg: '#800080', text: '#ffffff' },
  rebeccapurple: { bg: '#663399', text: '#ffffff' },
  red: { bg: '#ff0000', text: '#ffffff' },
  rosybrown: { bg: '#bc8f8f', text: '#ffffff' },
  royalblue: { bg: '#4169e1', text: '#ffffff' },
  saddlebrown: { bg: '#8b4513', text: '#ffffff' },
  salmon: { bg: '#fa8072', text: '#ffffff' },
  sandybrown: { bg: '#f4a460', text: '#ffffff' },
  seagreen: { bg: '#2e8b57', text: '#ffffff' },
  seashell: { bg: '#fff5ee', text: '#000000' },
  sienna: { bg: '#a0522d', text: '#ffffff' },
  silver: { bg: '#c0c0c0', text: '#000000' },
  skyblue: { bg: '#87ceeb', text: '#000000' },
  slateblue: { bg: '#6a5acd', text: '#ffffff' },
  slategray: { bg: '#708090', text: '#ffffff' },
  slategrey: { bg: '#708090', text: '#ffffff' },
  snow: { bg: '#fffafa', text: '#000000' },
  springgreen: { bg: '#00ff7f', text: '#000000' },
  steelblue: { bg: '#4682b4', text: '#ffffff' },
  tan: { bg: '#d2b48c', text: '#ffffff' },
  teal: { bg: '#008080', text: '#ffffff' },
  thistle: { bg: '#d8bfd8', text: '#000000' },
  tomato: { bg: '#ff6347', text: '#ffffff' },
  turquoise: { bg: '#40e0d0', text: '#000000' },
  violet: { bg: '#ee82ee', text: '#ffffff' },
  wheat: { bg: '#f5deb3', text: '#000000' },
  white: { bg: '#ffffff', text: '#000000' },
  whitesmoke: { bg: '#f5f5f5', text: '#000000' },
  yellow: { bg: '#ffff00', text: '#000000' },
  yellowgreen: { bg: '#9acd32', text: '#000000' }
}

const FONT_URL = 'https://raw.githubusercontent.com/Ditzzx-vibecoder/Assets/main/Font/ARIALN.ttf'
const EMOJI_JSON_URL = 'https://media.githubusercontent.com/media/Ditzzx-vibecoder/entahlah/main/emoji-apple.json'
const FONT_PATH = path.join(__dirname, 'ARIALN.ttf')
const EMOJI_JSON_PATH = path.join(__dirname, 'emoji-apple.json')

async function downloadFile(url, dest) {
  const res = await fetch(url)
  const buf = Buffer.from(await res.arrayBuffer())
  writeFileSync(dest, buf)
  return buf
}

async function ensureFont() {
  if (!existsSync(FONT_PATH)) await downloadFile(FONT_URL, FONT_PATH)
  GlobalFonts.registerFromPath(FONT_PATH, 'ArialNarrow')
}

let emojiMap = null
const emojiImageCache = new Map()

function emojiToUnicode(emoji) {
  return [...emoji].map(c => c.codePointAt(0).toString(16).padStart(4, '0')).join('-')
}

async function loadEmojiMap() {
  if (emojiMap) return emojiMap
  if (!existsSync(EMOJI_JSON_PATH)) await downloadFile(EMOJI_JSON_URL, EMOJI_JSON_PATH)
  emojiMap = JSON.parse(readFileSync(EMOJI_JSON_PATH, 'utf-8'))
  return emojiMap
}

async function getEmojiImage(emoji) {
  if (emojiImageCache.has(emoji)) return emojiImageCache.get(emoji)
  const map = await loadEmojiMap()
  const base = emojiToUnicode(emoji)
  const variants = [
    base,
    base.replace(/-fe0f/gi, ''),
    `${base.replace(/-fe0f/gi, '')}-fe0f`,
    base.toUpperCase(),
    base.replace(/-fe0f/gi, '').toUpperCase(),
    base.replace(/-fe0f/gi, '').toUpperCase() + '-FE0F'
  ]
  let b64 = null
  for (const v of variants) {
    if (map[v]) { b64 = map[v]; break }
  }
  if (!b64) return null
  const img = await loadImage(Buffer.from(b64, 'base64'))
  emojiImageCache.set(emoji, img)
  return img
}

async function drawAppleEmoji(ctx, emoji, x, y, size) {
  const img = await getEmojiImage(emoji)
  if (!img) { ctx.fillText(emoji, x, y); return }
  ctx.drawImage(img, x, y, size, size)
}

const EMOJI_REGEX = /(\p{Emoji_Modifier_Base}\p{Emoji_Modifier}|\p{Emoji_Presentation}\uFE0F?|\p{Emoji}\uFE0F|[\u{1F1E0}-\u{1F1FF}]{2}|\p{Extended_Pictographic}\uFE0F?)/gu

function measureTextCustom(ctx, text, fontSize) {
  const parts = text.split(EMOJI_REGEX)
  let w = 0
  for (const part of parts) {
    if (!part) continue
    EMOJI_REGEX.lastIndex = 0
    if (EMOJI_REGEX.test(part)) w += fontSize
    else w += ctx.measureText(part).width
    EMOJI_REGEX.lastIndex = 0
  }
  return w
}

async function drawTextWithEmojis(ctx, text, x, y, fontSize) {
  const parts = text.split(EMOJI_REGEX)
  let curX = x
  for (const part of parts) {
    if (!part) continue
    EMOJI_REGEX.lastIndex = 0
    if (EMOJI_REGEX.test(part)) {
      await drawAppleEmoji(ctx, part, curX, y, fontSize)
      curX += fontSize
    } else {
      ctx.fillText(part, curX, y)
      curX += ctx.measureText(part).width
    }
    EMOJI_REGEX.lastIndex = 0
  }
}

function wrapText(ctx, text, maxWidth, fontSize) {
  ctx.font = `${fontSize}px ArialNarrow`
  const words = text.split(' ')
  const lines = []
  let cur = ''
  for (const word of words) {
    const test = cur ? cur + ' ' + word : word
    if (measureTextCustom(ctx, test, fontSize) > maxWidth && cur) {
      lines.push(cur)
      cur = word
    } else {
      cur = test
    }
  }
  if (cur) lines.push(cur)
  return lines
}

function fitsAt(ctx, text, fontSize, maxWidth, maxHeight, lineGap) {
  const lines = wrapText(ctx, text, maxWidth, fontSize)
  const longestWord = Math.max(...text.split(' ').map(w => measureTextCustom(ctx, w, fontSize)))
  const totalHeight = lines.length * (fontSize + lineGap) - lineGap
  return longestWord <= maxWidth && totalHeight <= maxHeight
}

function findBestFontSize(ctx, text, maxWidth, maxHeight, lineGap) {
  let lo = 10
  let hi = 700
  let best = lo

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (fitsAt(ctx, text, mid, maxWidth, maxHeight, lineGap)) {
      best = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return best
}

async function generateBrat({ text = 'Halo Guys Nama Saya', theme = 'white', blur = 0 } = {}) {
  const selectedTheme = THEMES[theme] || THEMES.white
  const blurAmount = [0, 1, 2, 3].includes(blur) ? blur : 0

  const size = 1000
  const padding = 80
  const lineGap = 20
  const maxWidth = size - padding * 2
  const maxHeight = size - padding * 2

  await ensureFont()
  await loadEmojiMap()

  const canvas = createCanvas(size, size)
  const ctx = canvas.getContext('2d')

  const fontSize = findBestFontSize(ctx, text, maxWidth, maxHeight, lineGap)
  const lines = wrapText(ctx, text, maxWidth, fontSize)

  ctx.fillStyle = selectedTheme.bg
  ctx.fillRect(0, 0, size, size)

  ctx.fillStyle = selectedTheme.text
  ctx.font = `${fontSize}px ArialNarrow`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'

  ctx.save()
  if (blurAmount > 0) ctx.filter = `blur(${blurAmount}px)`

  const totalTextHeight = lines.length * (fontSize + lineGap) - lineGap
  let y = (size - totalTextHeight) / 2
  for (const line of lines) {
    await drawTextWithEmojis(ctx, line, padding, y, fontSize)
    y += fontSize + lineGap
  }

  ctx.restore()

  const buffer = await canvas.encode('png')
  return buffer
}

// ─────────────────────────────────────────────────────────
// Endpoints
// ─────────────────────────────────────────────────────────
module.exports = function (app) {

  // ─── Cache 5 minutos ───
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function cacheKey({ text, theme, blur }) {
    return `${text}|${theme}|${blur}`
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

  // GET /maker/brat?text=...&theme=white|black|green&blur=0-3
  app.get('/maker/brat', async (req, res) => {
    try {
      const { text, theme = 'white', blur = 0 } = req.query

      if (!text) return res.json({ status: false, message: '🍡 Falta el parametro ?text=' })

      if (!THEMES[theme]) {
        return res.json({
          status: false,
          message: `🍡 Theme invalido. Themes disponibles: ${Object.keys(THEMES).join(', ')}`
        })
      }

      const parsedBlur = parseInt(blur, 10) || 0
      const key = cacheKey({ text, theme, blur: parsedBlur })

      const cached = getCache(key)
      if (cached) {
        res.set('Content-Type', 'image/png')
        res.set('X-Cache', 'HIT')
        return res.send(cached)
      }

      const buffer = await generateBrat({ text, theme, blur: parsedBlur })

      setCache(key, buffer)

      res.set('Content-Type', 'image/png')
      res.set('X-Cache', 'MISS')
      res.send(buffer)

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  // GET /canvas/brat/v2 -> lista de todos los themes disponibles
  app.get('/canvas/brat/v2/themes', (req, res) => {
    res.json({
      status: true,
      data: Object.keys(THEMES).map(name => ({
        name,
        bg: THEMES[name].bg,
        text: THEMES[name].text
      }))
    })
  })
}
