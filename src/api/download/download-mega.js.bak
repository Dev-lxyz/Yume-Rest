const axios = require('axios')
const CryptoJS = require('crypto-js')

// ─── Helpers ─────────────────────────────────────────────────
function b64UrlDecode(str) {
  let s = String(str).replace(/-/g, '+').replace(/_/g, '/')
  while (s.length % 4) s += '='
  return Buffer.from(s, 'base64')
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

// ─── Derivación correcta de la clave AES de Mega ───
// Mega usa una clave de 32 bytes (256 bits) dividida en 8 uint32.
// AES key = XOR entre los primeros 4 y los últimos 4 uint32.
function deriveMegaAesKey(fileKeyBytes) {
  const k = []
  for (let i = 0; i < 8; i++) {
    k.push(fileKeyBytes.readUInt32BE(i * 4))
  }
  const aesKeyBytes = Buffer.alloc(16)
  aesKeyBytes.writeUInt32BE(((k[0] ^ k[4]) >>> 0), 0)
  aesKeyBytes.writeUInt32BE(((k[1] ^ k[5]) >>> 0), 4)
  aesKeyBytes.writeUInt32BE(((k[2] ^ k[6]) >>> 0), 8)
  aesKeyBytes.writeUInt32BE(((k[3] ^ k[7]) >>> 0), 12)
  return aesKeyBytes
}

// ─── Descifrado del atributo `at` de Mega ───
function decryptMegaAttr(atB64, fileKeyB64) {
  const fileKey = b64UrlDecode(fileKeyB64)
  if (fileKey.length < 32) throw new Error('File key inválida (se esperaban 32 bytes)')

  const aesKey = deriveMegaAesKey(fileKey)

  const keyWA = CryptoJS.lib.WordArray.create(aesKey)
  const ivWA = CryptoJS.lib.WordArray.create(Buffer.alloc(16)) // IV = 0
  const cipherWA = CryptoJS.lib.WordArray.create(b64UrlDecode(atB64))

  const decrypted = CryptoJS.AES.decrypt(
    { ciphertext: cipherWA },
    keyWA,
    { iv: ivWA, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.NoPadding }
  )

  // Convertir WordArray → Buffer crudo (evita fallos con UTF-8 inválido)
  const words = decrypted.words
  const sigBytes = decrypted.sigBytes
  const buf = Buffer.alloc(sigBytes)
  for (let i = 0; i < sigBytes; i++) {
    buf[i] = (words[i >>> 2] >>> (24 - (i % 4) * 8)) & 0xff
  }

  // El atributo viene como: "MEGA{json...}" + relleno de ceros
  const str = buf.toString('utf8')
  const idx = str.indexOf('MEGA')
  if (idx === -1) throw new Error('Prefijo MEGA no encontrado')

  const jsonStart = str.indexOf('{', idx)
  const jsonEnd = str.lastIndexOf('}')
  if (jsonStart === -1 || jsonEnd === -1) throw new Error('JSON del atributo no encontrado')

  return JSON.parse(str.substring(jsonStart, jsonEnd + 1))
}

// ─── Fetch principal a la API de Mega ───
async function fetchMega(url) {
  if (!url.includes('mega.nz') && !url.includes('mega.co.nz')) {
    throw new Error('La URL debe ser de mega.nz o mega.co.nz')
  }

  const fileIdMatch = url.match(/\/file\/([a-zA-Z0-9_-]+)/)
  if (!fileIdMatch) {
    throw new Error('Solo se soportan URLs de archivo (/file/...). Las carpetas requieren más lógica.')
  }

  const fileId = fileIdMatch[1]
  const fileKey = url.includes('#') ? url.split('#')[1] : null
  if (!fileKey) throw new Error('URL inválida: falta la clave después de #')

  // Llamada a la API pública de Mega
  const { data } = await axios.post(
    'https://g.api.mega.co.nz/cs',
    [{ a: 'g', g: 1, p: fileId }],
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/122.0.0.0 Safari/537.36',
        'Content-Type': 'application/json',
        'Referer': 'https://mega.nz/'
      },
      timeout: 15000
    }
  )

  if (!data || !data[0] || typeof data[0] === 'number') {
    const code = data ? data[0] : 'desconocido'
    const codes = {
      '-1': 'Archivo no encontrado o eliminado',
      '-2': 'Petición inválida',
      '-3': 'Archivo eliminado por DMCA',
      '-4': 'Límite de transferencia excedido',
      '-6': 'Enlace caducado',
      '-9': 'Archivo no existe',
      '-11': 'Acceso denegado',
      '-16': 'Cuenta bloqueada',
      '-17': 'Límite de uso excedido'
    }
    throw new Error(`Error de Mega (${code}): ${codes[String(code)] || 'desconocido'}`)
  }

  const info = data[0]

  let filename = 'Unknown'
  let attributes = null
  if (info.at) {
    try {
      attributes = decryptMegaAttr(info.at, fileKey)
      filename = attributes.n || 'Unknown'
    } catch (e) {
      filename = `[Sin nombre - ${e.message}]`
    }
  }

  return {
    id: fileId,
    filename,
    size: info.s || 0,
    sizeFormatted: formatBytes(info.s || 0),
    downloadUrl: info.g || null,
    attributes,
    key: fileKey
  }
}

// ─── Endpoints ───────────────────────────────────────────────
module.exports = function (app) {

  // GET /anime/mega?url=https://mega.nz/file/xxx#key
  app.get('/anime/mega', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: '🍡 Falta el parámetro ?url=' })
      if (!/^https?:\/\/(www\.)?mega\.(nz|co\.nz)\//.test(url)) {
        return res.status(400).json({ status: false, message: '🍡 La URL debe ser de mega.nz' })
      }

      const result = await fetchMega(url)
      res.json({ status: true, result })
    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })

  // POST /anime/mega  (body: { urls: ["...", "..."] })
  // Útil para resolver varios enlaces de Mega de un solo episodio
  app.post('/anime/mega', async (req, res) => {
    try {
      const { urls } = req.body || {}
      if (!Array.isArray(urls) || !urls.length) {
        return res.status(400).json({ status: false, message: '🍡 Envía un array "urls" en el body' })
      }

      const results = await Promise.all(
        urls.map(async (u) => {
          try {
            const data = await fetchMega(u)
            return { url: u, status: true, data }
          } catch (err) {
            return { url: u, status: false, message: err.message }
          }
        })
      )

      res.json({ status: true, total: results.length, results })
    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })

}