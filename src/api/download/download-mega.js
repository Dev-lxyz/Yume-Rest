/*
 * Mega.nz Downloader
 * Route : GET /download/mega
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 *
 * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const CryptoJS = require('crypto-js')

  // ── MIME types ────────────────────────────────────────────────
  const MIME_TYPES = {
    // texto
    txt: 'text/plain', html: 'text/html', htm: 'text/html', css: 'text/css',
    js: 'application/javascript', mjs: 'application/javascript',
    json: 'application/json', xml: 'application/xml', csv: 'text/csv',
    md: 'text/markdown', yml: 'text/yaml', yaml: 'text/yaml',
    // documentos
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    // comprimidos
    zip: 'application/zip', rar: 'application/vnd.rar',
    '7z': 'application/x-7z-compressed', tar: 'application/x-tar',
    gz: 'application/gzip', bz2: 'application/x-bzip2',
    // imágenes
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif',
    webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp',
    ico: 'image/x-icon', tiff: 'image/tiff', heic: 'image/heic',
    // audio
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg',
    m4a: 'audio/mp4', flac: 'audio/flac', aac: 'audio/aac',
    // video
    mp4: 'video/mp4', mkv: 'video/x-matroska', webm: 'video/webm',
    avi: 'video/x-msvideo', mov: 'video/quicktime', wmv: 'video/x-ms-wmv',
    flv: 'video/x-flv', m4v: 'video/x-m4v',
    // android / otros
    apk: 'application/vnd.android.package-archive',
    exe: 'application/x-msdownload',
    iso: 'application/x-iso9660-image'
  }

  function getMimeType(filename) {
    const ext = String(filename).split('.').pop().toLowerCase()
    return MIME_TYPES[ext] || 'application/octet-stream'
  }

  // ── Decrypt attr ──────────────────────────────────────────────
  function decryptAttr(enc, fileKey) {
    try {
      const b64 = s =>
        Buffer.from(String(s).replace(/-/g, '+').replace(/_/g, '/'), 'base64')

      const keyBytes = b64(fileKey)
      if (keyBytes.length < 32) return { n: 'Unknown File' }

      // Copia exacta (evita el pool interno de Buffer)
      const k = new Uint32Array(Uint8Array.from(keyBytes).buffer)
      const aesKey = new Uint32Array([
        k[0] ^ k[4],
        k[1] ^ k[5],
        k[2] ^ k[6],
        k[3] ^ k[7]
      ])

      const ctBytes = Uint8Array.from(b64(enc))

      const decrypted = CryptoJS.AES.decrypt(
        { ciphertext: CryptoJS.lib.WordArray.create(ctBytes) },
        CryptoJS.lib.WordArray.create(new Uint8Array(aesKey.buffer)),
        {
          iv: CryptoJS.lib.WordArray.create(new Uint8Array(16)),
          mode: CryptoJS.mode.CBC,
          padding: CryptoJS.pad.NoPadding
        }
      )

      const str = CryptoJS.enc.Utf8.stringify(decrypted)
      const start = str.indexOf('{')
      const end = str.lastIndexOf('}')
      if (start === -1 || end === -1) return { n: 'Unknown File' }

      return JSON.parse(str.substring(start, end + 1))
    } catch {
      return { n: 'Unknown File' }
    }
  }

  function formatSize(bytes) {
    if (!bytes) return '0 B'
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(1024))
    return (bytes / Math.pow(1024, i)).toFixed(2) + ' ' + sizes[i]
  }

  function parseMegaUrl(url) {
    const s = String(url).trim()

    let fileId = null
    const m1 = s.match(/\/(?:file|embed)\/([a-zA-Z0-9_-]+)/)
    if (m1) fileId = m1[1]

    let fileKey = null
    const m2 = s.match(/#!([a-zA-Z0-9_-]+)!([a-zA-Z0-9_-]+)/)
    if (m2) { fileId = fileId || m2[1]; fileKey = m2[2] }

    if (!fileKey && s.includes('#')) {
      const after = s.split('#')[1] || ''
      fileKey = after.replace(/^!/, '').split('!').pop().split('/')[0]
    }

    return { fileId, fileKey }
  }

  // ── Route ─────────────────────────────────────────────────────
  app.get('/download/mega', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const { fileId, fileKey } = parseMegaUrl(url)

      if (!fileId) {
        return res.json({ status: false, message: '❌ No se pudo extraer el file_id del enlace' })
      }

      const { data } = await axios.post(
        'https://g.api.mega.co.nz/cs',
        [{ a: 'g', g: 1, p: fileId }],
        {
          headers: {
            'User-Agent': 'Mozilla/5.0',
            'Content-Type': 'application/json',
            'Origin': 'https://mega.nz',
            'Referer': 'https://mega.nz/'
          },
          timeout: 15000,
          validateStatus: s => s < 600
        }
      )

      if (!data || !Array.isArray(data) || typeof data[0] === 'number') {
        const code = Array.isArray(data) ? data[0] : null
        const errors = {
          '-1': 'Error interno de Mega',
          '-2': 'Petición inválida',
          '-3': 'Rate limit, intenta más tarde',
          '-4': 'Cuota excedida',
          '-6': 'Archivo no encontrado',
          '-8': 'Enlace expirado',
          '-9': 'Archivo no existe',
          '-11': 'Acceso denegado',
          '-16': 'Cuenta bloqueada temporalmente',
          '-17': 'Archivo bloqueado por DMCA'
        }
        return res.json({
          status: false,
          message: errors[String(code)] || `Error de Mega: ${code || 'desconocido'}`
        })
      }

      const info = data[0]
      const attr = fileKey ? decryptAttr(info.at, fileKey) : { n: 'Unknown File' }
      const filename = attr.n || 'Unknown File'
      const extension = filename.includes('.') ? filename.split('.').pop() : null

      res.json({
        status: true,
        data: {
          filename,
          extension,
          mimetype: getMimeType(filename),
          size: info.s,
          size_formatted: formatSize(info.s),
          url,                    // ← enlace original que mandaste
          download_url: info.g,   // ← enlace directo de descarga
          file_id: fileId,
          file_key: fileKey
        }
      })

    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })
}