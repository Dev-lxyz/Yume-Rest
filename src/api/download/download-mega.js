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
      const { url, raw } = req.query
      if (!url) return res.json({ status: false, message: '❀ Falta parametro ?url=' })

      const { fileId, fileKey } = parseMegaUrl(url)

      const apiRes = await axios.post(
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

      const data = apiRes.data

      // ?raw=1 → solo el JSON crudo de Mega
      if (raw === '1') {
        return res.json({
          status: true,
          raw: data
        })
      }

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
          message: errors[String(code)] || `Error de Mega: ${code || 'desconocido'}`,
          raw: data
        })
      }

      const info = data[0]
      const attr = fileKey ? decryptAttr(info.at, fileKey) : { n: 'Unknown File' }
      const filename = attr.n || 'Unknown File'

      res.json({
        status: true,
        data: {
          filename,
          extension: filename.includes('.') ? filename.split('.').pop() : null,
          size: info.s,
          size_formatted: formatSize(info.s),
          download_url: info.g,
          file_id: fileId,
          file_key: fileKey
        },
        raw: data
      })

    } catch (e) {
      res.json({ status: false, message: e.message })
    }
  })
}