const crypto = require('node:crypto')

const GATEWAY = 'https://g.api.mega.co.nz/'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'

class MEGAError extends Error {
  constructor(message) {
    super(message)
    this.name = 'MEGAError'
  }
}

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

function ctrIv(nonce, start) {
  const iv = Buffer.alloc(16)
  nonce.copy(iv, 0)
  if (start !== 0) {
    let cnt = Math.floor(start / 16)
    let i = 15
    while (cnt !== 0) {
      const mod = (cnt + iv[i]) % 256
      cnt = Math.floor((cnt + iv[i]) / 256)
      iv[i] = mod
      i -= 1
      if (i < 0) i = 15
    }
  }
  return iv
}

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
        await sleep(700); continue
      }
      if (data === -4 || (Array.isArray(data) && data.length === 1 && data[0] === -4)) {
        await sleep(2500); continue
      }
      return data
    } catch (e) {
      lastError = e
      await sleep(1000 * (attempt + 1))
    }
  }
  throw new MEGAError('MEGA API retries exhausted' + (lastError ? ': ' + lastError.message : ''))
}

function parseMegaLink(link) {
  let m = link.match(/mega\.nz\/file\/([^#\s]+)#([^&\s]+)/i)
  if (m) return { fileId: m[1], fileKey: m[2] }
  m = link.match(/mega\.nz\/#!([^!\s]+)!([^&\s]+)/i)
  if (m) return { fileId: m[1], fileKey: m[2] }
  return null
}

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

async function getMegaInfo(link) {
  const parsed = parseMegaLink(link)
  if (!parsed) throw new MEGAError('Link inválido. Usa: https://mega.nz/file/ID#KEY')

  const { fileId, fileKey } = parsed
  const keyBuf = Buffer.from(fileKey, 'base64url')
  if (keyBuf.length < 16) throw new MEGAError('Key inválida')

  const aesKey = keyBuf.length > 16 ? getCipher16(keyBuf) : keyBuf
  const nonce = keyBuf.length >= 24 ? keyBuf.subarray(16, 24) : Buffer.alloc(8)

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

  return { filename, size: info.s || 0, downloadUrl: info.g, aesKey, nonce }
}

async function downloadMega(link) {
  const { filename, size, downloadUrl, aesKey, nonce } = await getMegaInfo(link)

  const dlRes = await fetch(downloadUrl, { headers: { 'user-agent': UA } })
  if (!dlRes.ok) throw new MEGAError('HTTP ' + dlRes.status + ' al descargar')

  const encrypted = Buffer.from(await dlRes.arrayBuffer())
  const decipher = crypto.createDecipheriv('aes-128-ctr', aesKey, ctrIv(nonce, 0))
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()])

  return { filename, size, buffer: decrypted }
}

/* ============================================================
   ENDPOINTS
   ============================================================ */
module.exports = function (app) {
  const handle = async (req, res) => {
    const url = req.query.url || req.body?.url
    const wantInfo = req.query.info === '1' || req.body?.info === true
    const wantBase64 = req.query.base64 === '1' || req.body?.base64 === true

    if (!url) {
      return res.status(400).json({
        status: false,
        message: 'Falta el parámetro url',
        examples: {
          get_info: '/download/mega?url=https://mega.nz/file/ID%23KEY&info=1',
          post: 'POST /download/mega {"url":"https://mega.nz/file/ID#KEY","info":true}'
        }
      })
    }

    if (!/mega\.nz/i.test(url)) {
      return res.status(400).json({ status: false, message: 'URL de MEGA inválida', received: url })
    }

    if (!parseMegaLink(url)) {
      return res.status(400).json({
        status: false,
        message: 'No se pudo extraer fileId/fileKey del link.',
        received: url,
        hint: 'Si el # se cortó, el cliente HTTP no envió la key. Usa POST o codifica el # como %23.',
        valid_formats: ['https://mega.nz/file/ID#KEY', 'https://mega.nz/#!ID!KEY']
      })
    }

    try {
      if (wantInfo) {
        const info = await getMegaInfo(url)
        const sizeMb = (info.size / (1024 * 1024)).toFixed(2)
        return res.json({
          status: true,
          data: {
            filename: info.filename,
            size_bytes: info.size,
            size_formatted: `${sizeMb} MB`,
            mime: getMime(info.filename),
            source: url
          }
        })
      }

      const { filename, size, buffer } = await downloadMega(url)
      const mime = getMime(filename)
      const sizeMb = (size / (1024 * 1024)).toFixed(2)

      if (wantBase64) {
        return res.json({
          status: true,
          data: {
            filename,
            size_bytes: size,
            size_formatted: `${sizeMb} MB`,
            mime,
            base64: buffer.toString('base64'),
            source: url
          }
        })
      }

      res.setHeader('Content-Type', mime)
      res.setHeader('Content-Length', buffer.length)
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`)
      res.send(buffer)
    } catch (e) {
      res.status(502).json({
        status: false,
        message: e.message || 'Error al procesar la descarga',
        url_received: url
      })
    }
  }

  app.get('/download/mega', handle)
  app.post('/download/mega', handle)
}