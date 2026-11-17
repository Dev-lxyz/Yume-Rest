const crypto = require('node:crypto')

const GATEWAY = 'https://g.api.mega.co.nz/'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

class MEGAError extends Error {
  constructor(message) {
    super(message)
    this.name = 'MEGAError'
  }
}

// ─── Utilidades cripto ───
const seq = () => Math.floor(Math.random() * 1e9) + 1
const sha256 = (b) => crypto.createHash('sha256').update(b).digest()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const b64url = (b) => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')

function aesDecryptCbcZeroIv(key, data) {
  const d = crypto.createDecipheriv('aes-128-cbc', key, Buffer.alloc(16, 0))
  d.setAutoPadding(false)
  return Buffer.concat([d.update(data), d.final()])
}

function unmergeKeyMac(key) {
  const newKey = Buffer.alloc(32)
  key.copy(newKey, 0)
  for (let i = 0; i < 16; i++) newKey[i] ^= newKey[i + 16]
  return newKey
}

function getCipher16(key) {
  return unmergeKeyMac(key).subarray(0, 16)
}

// ─── Hashcash ───
async function generateHashcashToken(challenge) {
  const [versionStr, easinessStr, , tokenStr] = challenge.split(':')
  const version = Number(versionStr)
  if (version !== 1) throw new MEGAError('unsupported hashcash version: ' + version)
  const easiness = Number(easinessStr)
  const threshold = (((easiness & 63) << 1) + 1) << ((easiness >> 6) * 7 + 3)
  const token = Buffer.from(tokenStr, 'base64')
  const buffer = Buffer.alloc(4 + 262144 * 48)
  for (let i = 0; i < 262144; i++) buffer.set(token, 4 + i * 48)
  for (;;) {
    const digest = sha256(buffer)
    const view = new DataView(digest.buffer, digest.byteOffset, digest.byteLength)
    if (view.getUint32(0) <= threshold) return `1:${tokenStr}:${b64url(buffer.slice(0, 4))}`
    let j = 0
    while (true) {
      buffer[j]++
      if (buffer[j++]) break
    }
  }
}

// ─── Request a MEGA API ───
async function megaRequest(body) {
  let lastError = null
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const qs = new URLSearchParams({ id: String(seq()) })
      const url = GATEWAY + 'cs?' + qs

      let res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': UA },
        body: JSON.stringify(body)
      })

      const hc = res.headers.get('x-hashcash')
      if (hc) {
        const token = await generateHashcashToken(hc)
        res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'user-agent': UA, 'x-hashcash': token },
          body: JSON.stringify(body)
        })
      }

      let data
      try { data = await res.json() } catch { data = res.status }

      if (data === -3 || (Array.isArray(data) && data.length === 1 && data[0] === -3)) {
        await sleep(700)
        continue
      }
      if (data === -4 || (Array.isArray(data) && data.length === 1 && data[0] === -4)) {
        await sleep(2500)
        continue
      }
      return data
    } catch (e) {
      lastError = e
      await sleep(1000 * (attempt + 1))
    }
  }
  throw new MEGAError('MEGA API retries exhausted' + (lastError ? ': ' + lastError.message : ''))
}

// ─── Parsear link ───
function parseMegaLink(link) {
  if (!link || typeof link !== 'string') return null

  let s = link.trim()
  try {
    if (/%[0-9A-F]{2}/i.test(s)) s = decodeURIComponent(s)
  } catch {}

  let m = s.match(/mega\.nz\/file\/([A-Za-z0-9_-]+)#([A-Za-z0-9_-]+)/i)
  if (m) return { fileId: m[1], fileKey: m[2] }

  m = s.match(/mega\.nz\/#!([A-Za-z0-9_-]+)!([A-Za-z0-9_-]+)/i)
  if (m) return { fileId: m[1], fileKey: m[2] }

  m = s.match(/^([A-Za-z0-9_-]+)#([A-Za-z0-9_-]+)$/)
  if (m) return { fileId: m[1], fileKey: m[2] }

  return null
}

// ─── Detectar MIME ───
function getMime(filename) {
  const ext = (filename.split('.').pop() || '').toLowerCase()
  const map = {
    mp4: 'video/mp4', mkv: 'video/x-matroska', webm: 'video/webm', mov: 'video/quicktime', avi: 'video/x-msvideo',
    mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', flac: 'audio/flac', ogg: 'audio/ogg',
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
    pdf: 'application/pdf',
    zip: 'application/zip', rar: 'application/vnd.rar', '7z': 'application/x-7z-compressed',
    apk: 'application/vnd.android.package-archive',
    txt: 'text/plain',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  }
  return map[ext] || 'application/octet-stream'
}

// ─── Obtener info + URL directa (sin descargar) ───
async function getMegaInfo(link) {
  const parsed = parseMegaLink(link)
  if (!parsed) {
    throw new MEGAError(
      'Link inválido. Recibido: ' + JSON.stringify(link) +
      '. Si tiene #, URL-encodealo (encodeURIComponent) para que no se corte.'
    )
  }

  const { fileId, fileKey } = parsed
  const keyBuf = Buffer.from(fileKey, 'base64url')
  if (keyBuf.length < 16) throw new MEGAError('Key inválida')

  const aesKey = keyBuf.length > 16 ? getCipher16(keyBuf) : keyBuf

  const infoRes = await megaRequest([{ a: 'g', g: 1, p: fileId }])
  const info = Array.isArray(infoRes) ? infoRes[0] : infoRes
  if (!info || typeof info === 'number' || !info.g) {
    throw new MEGAError('No se pudo obtener info del archivo: ' + JSON.stringify(infoRes))
  }

  let filename = 'archivo'
  if (info.at) {
    try {
      const attrsRaw = Buffer.from(info.at, 'base64')
      const attrsDec = aesDecryptCbcZeroIv(aesKey, attrsRaw)
      let end = 0
      while (end < attrsDec.length && attrsDec[end] !== 0) end++
      const attrsStr = attrsDec.subarray(0, end).toString('utf8')
      if (attrsStr.startsWith('MEGA{')) {
        const attrs = JSON.parse(attrsStr.slice(4))
        filename = attrs.n || filename
      }
    } catch {}
  }

  return {
    filename,
    size: info.s || 0,
    downloadUrl: info.g,
    key: fileKey
  }
}

// ─── Endpoint ───
module.exports = function (app) {

  app.get('/download/mega', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: 'Falta el parámetro url. Pasalo URL-encodeado (encodeURIComponent) para que el # no se corte.'
        })
      }

      const { filename, size, downloadUrl, key } = await getMegaInfo(url)
      const sizeMb = (size / (1024 * 1024)).toFixed(2)
      const mimetype = getMime(filename)

      res.json({
        status: true,
        data: {
          filename,
          size,
          sizeMb,
          mimetype,
          url: downloadUrl,
          key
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