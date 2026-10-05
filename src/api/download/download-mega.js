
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
      const file = File.fromURL(url)
      await file.loadAttributes()

      const ext = path.extname(file.name).toLowerCase()
      const mimetype = MIME_TYPES[ext] || 'application/octet-stream'

      res.json({
        status: true,
        data: {
          name: file.name,
          size: formatBytes(file.size),
          extension: ext || null,
          mimetype,
          url,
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