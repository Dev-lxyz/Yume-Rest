/*
 * Mega.nz Downloader
 * Route : GET /download/mega
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const CryptoJS = require('crypto-js')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'

  function decryptAttr(enc, fileKey) {
    try {
      const ab = s => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
      const k = new Uint32Array(ab(fileKey).buffer)
      const key = new Uint32Array([k[0] ^ k[4], k[1] ^ k[5], k[2] ^ k[6], k[3] ^ k[7]])

      const decrypted = CryptoJS.AES.decrypt(
        { ciphertext: CryptoJS.lib.WordArray.create(ab(enc)) },
        CryptoJS.lib.WordArray.create(new Uint8Array(key.buffer)),
        { iv: CryptoJS.lib.WordArray.create(new Uint8Array(16)), mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.NoPadding }
      )

      const str = CryptoJS.enc.Utf8.stringify(decrypted)
      const start = str.indexOf('{"n"')
      const end = str.lastIndexOf('}')
      if (start === -1) return { n: 'Unknown File' }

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

  app.get('/download/mega', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: '❀ Falta parametro ?url=' })

      const { fileId, fileKey } = parseMegaUrl(url)

      // 1. Obtener info del archivo
      const { data } = await axios.post(
        'https://g.api.mega.co.nz/cs',
        [{ a: 'g', g: 1, p: fileId }],
        {
          headers: {
            'User-Agent': UA,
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

      // 2. Descargar binario desde Mega (el link `g` ya está firmado)
      const upstream = await axios.get(info.g, {
        responseType: 'stream',
        timeout: 0,
        maxRedirects: 5,
        validateStatus: () => true,
        headers: {
          'User-Agent': UA,
          'Accept': '*/*',
          'Referer': 'https://mega.nz/'
        }
      })

      if (upstream.status >= 400) {
        return res.status(upstream.status).json({
          status: false,
          message: `Mega CDN devolvió ${upstream.status}`
        })
      }

      // 3. Detectar MIME por extensión
      const ext = (filename.split('.').pop() || '').toLowerCase()
      const mimeMap = {
        mp4: 'video/mp4',
        webm: 'video/webm',
        mkv: 'video/x-matroska',
        mp3: 'audio/mpeg',
        m4a: 'audio/mp4',
        pdf: 'application/pdf',
        zip: 'application/zip',
        rar: 'application/x-rar-compressed',
        '7z': 'application/x-7z-compressed',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        png: 'image/png',
        gif: 'image/gif',
        webp: 'image/webp'
      }

      // 4. Headers de respuesta
      res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream')
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`)
      if (info.s) res.setHeader('Content-Length', String(info.s))
      res.setHeader('X-Filename', encodeURIComponent(filename))
      res.setHeader('X-File-Size', String(info.s))
      res.setHeader('X-File-Size-Formatted', formatSize(info.s))

      // 5. Pipear
      upstream.data.pipe(res)
      upstream.data.on('error', () => { if (!res.writableEnded) res.end() })
      res.on('close', () => { try { upstream.data.destroy() } catch (_) {} })

    } catch (e) {
      if (!res.headersSent) {
        res.status(500).json({ status: false, message: e.message })
      }
    }
  })
}