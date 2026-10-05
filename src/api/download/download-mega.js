/*
 * Mega.nz Downloader
 * Base  : https://mega.nz
 * Route : GET /download/mega
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const CryptoJS = require('crypto-js')

  const mega = {

    decryptAttr: (enc, fileKey) => {
      try {
        const ab = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64')
        const kResult = ab(fileKey)

        const k = new Uint32Array(kResult.buffer)
        const key = new Uint32Array([
          k[0] ^ k[4],
          k[1] ^ k[5],
          k[2] ^ k[6],
          k[3] ^ k[7]
        ])

        const keyWA = CryptoJS.lib.WordArray.create(new Uint8Array(key.buffer))
        const ivWA = CryptoJS.lib.WordArray.create(new Uint8Array(16))
        const cipherWA = CryptoJS.lib.WordArray.create(ab(enc))

        const decrypted = CryptoJS.AES.decrypt(
          { ciphertext: cipherWA },
          keyWA,
          { iv: ivWA, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.NoPadding }
        )

        const str = CryptoJS.enc.Utf8.stringify(decrypted)

        const start = str.indexOf('{"n"')
        const end = str.lastIndexOf('}')

        if (start === -1) throw new Error('JSON no encontrado')

        return JSON.parse(str.substring(start, end + 1))
      } catch (e) {
        return { n: 'Unknown File' }
      }
    },

    formatSize: (bytes) => {
      if (!bytes) return '0 B'
      const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
      const i = Math.floor(Math.log(bytes) / Math.log(1024))
      return (bytes / Math.pow(1024, i)).toFixed(2) + ' ' + sizes[i]
    },

    // ─── Parsear URL Mega (soporta todos los formatos) ───
    parseUrl: (url) => {
      if (!url || typeof url !== 'string') return null

      const clean = url.trim()

      // Validar que sea de mega.nz o mega.io
      if (!/^https?:\/\/(www\.)?mega\.(nz|io)\//i.test(clean)) {
        return null
      }

      // Formato NUEVO: https://mega.nz/file/XXXXX#KEY
      // Formatos con folder: https://mega.nz/folder/XXX#KEY/file/XXX
      let fileId = null
      let fileKey = null

      // /file/{id}
      const fileMatch = clean.match(/\/file\/([a-zA-Z0-9_-]+)/)
      if (fileMatch) fileId = fileMatch[1]

      // /#!{id}!{key} (formato viejo)
      if (!fileId) {
        const oldMatch = clean.match(/#!([a-zA-Z0-9_-]+)!([a-zA-Z0-9_-]+)/)
        if (oldMatch) {
          fileId = oldMatch[1]
          fileKey = oldMatch[2]
        }
      }

      // /{id}#{key} (formato viejo sin #!)
      if (!fileId) {
        const oldShort = clean.match(/mega\.(?:nz|io)\/([a-zA-Z0-9_-]{8,})#([a-zA-Z0-9_-]+)/)
        if (oldShort) {
          fileId = oldShort[1]
          fileKey = oldShort[2]
        }
      }

      // fileKey (después del #)
      if (!fileKey) {
        const hashIdx = clean.indexOf('#')
        if (hashIdx !== -1) {
          const afterHash = clean.substring(hashIdx + 1)
          // Formato viejo: !xxx!key
          if (afterHash.startsWith('!')) {
            const parts = afterHash.split('!').filter(Boolean)
            if (parts.length >= 2) fileKey = parts[1]
          } else {
            // Formato nuevo: key directo (sin #!)
            fileKey = afterHash.split('!')[0].split('/')[0]
          }
        }
      }

      if (!fileId || !fileKey) return null

      return { fileId, fileKey }
    },

    fetch: async (url) => {
      const parsed = mega.parseUrl(url)
      if (!parsed) {
        throw new Error('URL de Mega inválida (debe ser mega.nz o mega.io)')
      }

      const { fileId, fileKey } = parsed

      const { data } = await axios.post(
        'https://g.api.mega.co.nz/cs',
        [{ a: 'g', g: 1, p: fileId }],
        {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
            'Content-Type': 'application/json',
            'Origin': 'https://mega.nz',
            'Referer': 'https://mega.nz/'
          },
          timeout: 15000,
          validateStatus: s => s < 600
        }
      )

      // Mega devuelve array con códigos de error numéricos negativos
      if (!data || !Array.isArray(data) || typeof data[0] === 'number') {
        const code = Array.isArray(data) ? data[0] : null
        const errors = {
          '-1': 'Error interno de Mega',
          '-2': 'Petición inválida',
          '-3': 'Rate limit alcanzado, intenta más tarde',
          '-4': 'Cuota excedida',
          '-6': 'Archivo no encontrado',
          '-8': 'Enlace expirado',
          '-9': 'Archivo no existe',
          '-11': 'Acceso denegado',
          '-16': 'Cuenta de Mega bloqueada temporalmente',
          '-17': 'Archivo bloqueado por DMCA'
        }
        throw new Error(errors[String(code)] || `Error de Mega: ${code || 'desconocido'}`)
      }

      const info = data[0]
      const attr = mega.decryptAttr(info.at, fileKey)

      const filename = attr.n || 'Unknown File'

      return {
        status: true,
        data: {
          filename,
          extension: filename.includes('.') ? filename.split('.').pop() : null,
          size: info.s,
          size_formatted: mega.formatSize(info.s),
          download_url: info.g,
          file_id: fileId,
          file_key: fileKey
        }
      }
    }
  }

  // ============================
  //  GET /download/mega
  // ============================
  app.get('/download/mega', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const data = await mega.fetch(url)
      res.json(data)

    } catch (e) {
      res.json({
        status: false,
        message: e.message
      })
    }
  })

}