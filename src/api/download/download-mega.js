/*
 * Mega.nz Downloader (megajs)
 * Route : GET /download/mega2
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const path = require('node:path')
  const { File } = require('megajs')

  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  const MIME_TYPES = {
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.pdf': 'application/pdf',
    '.zip': 'application/zip',
    '.rar': 'application/x-rar-compressed',
    '.7z': 'application/x-7z-compressed',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.webp': 'image/webp'
  }

  // ─── Normaliza cualquier URL de Mega al formato que megajs entiende ───
  function normalizeMegaUrl(input) {
    const s = String(input).trim()

    let fileId = null
    let fileKey = null

    // fileId desde /file/ o /embed/
    const m1 = s.match(/\/(?:file|embed)\/([a-zA-Z0-9_-]+)/)
    if (m1) fileId = m1[1]

    // key desde #!id!key
    const m2 = s.match(/#!([a-zA-Z0-9_-]+)!([a-zA-Z0-9_-]+)/)
    if (m2) { fileId = fileId || m2[1]; fileKey = m2[2] }

    // key desde #KEY (formato nuevo)
    if (!fileKey && s.includes('#')) {
      const after = s.split('#')[1] || ''
      fileKey = after.replace(/^!/, '').split('!').pop().split('/')[0]
    }

    if (!fileId || !fileKey) {
      throw new Error('URL de Mega inválida (falta file ID o key)')
    }

    // Devolver en formato que megajs acepta
    return `https://mega.nz/file/${fileId}#${fileKey}`
  }

  // ============================
  //  GET /download/mega2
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

      const started = Date.now()

      // Normalizar URL primero
      const normalized = normalizeMegaUrl(url)

      // Cargar atributos del archivo
      const file = File.fromURL(normalized)
      await file.loadAttributes()

      const ext = path.extname(file.name).toLowerCase()
      const mimetype = MIME_TYPES[ext] || 'application/octet-stream'

      res.json({
        status: true,
        data: {
          name: file.name,
          size: file.size,
          size_formatted: formatBytes(file.size),
          extension: ext || null,
          mimetype,
          original_url: url,
          normalized_url: normalized,
          download_url: file.url || null,
          nodeId: file.nodeId || null,
          key: file.key ? Buffer.from(file.key).toString('base64') : null,
          timestamp: file.timestamp || null
        },
        time_ms: Date.now() - started
      })

    } catch (e) {
      res.json({
        status: false,
        message: e.message
      })
    }
  })

}