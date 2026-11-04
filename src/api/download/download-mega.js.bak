const { File } = require('megajs')

module.exports = function (app) {

  // Helper: reconstruir la URL de MEGA aunque el # se haya perdido
  const rebuildMegaUrl = (raw) => {
    if (!raw) return null
    let url = decodeURIComponent(raw).trim()

    // Formato nuevo: /file/ID#KEY  o  /file/ID (sin hash → buscar key en otro parámetro)
    // Formato legacy: /#!ID!KEY
    const legacy = url.match(/mega\.nz\/#!([A-Za-z0-9_-]+)!([A-Za-z0-9_-]+)/)
    if (legacy) return `https://mega.nz/#!${legacy[1]}!${legacy[2]}`

    const modern = url.match(/mega\.nz\/(?:file|folder)\/([A-Za-z0-9_-]+)(?:#([A-Za-z0-9_-]+))?/)
    if (modern) {
      if (modern[2]) return `https://mega.nz/file/${modern[1]}#${modern[2]}`
      return null // falta key
    }
    return null
  }

  app.get('/download/mega', async (req, res) => {
    // Acepta ?url=... o ?url=...&key=... (por si el # se corta)
    const { url, key } = req.query

    if (!url) {
      return res.status(400).json({ status: false, message: 'Falta el parámetro url' })
    }

    // Si el usuario pasó la key por separado (porque el # se cortó)
    let fullUrl = url
    if (key && !url.includes('#')) {
      fullUrl = `${url}#${key}`
    }

    const megaUrl = rebuildMegaUrl(fullUrl)

    if (!megaUrl) {
      return res.status(400).json({
        status: false,
        message: 'URL de MEGA inválida o sin clave. Formatos aceptados: https://mega.nz/file/ID#KEY o https://mega.nz/#!ID!KEY',
        hint: 'Si el # se corta, envía también ?key=TU_CLAVE'
      })
    }

    try {
      const file = File.fromURL(megaUrl)
      await file.loadAttributes()

      res.json({
        status: true,
        data: {
          name: file.name,
          size: file.size,
          size_formatted: (file.size / 1048576).toFixed(2) + ' MB',
          download_url: file.downloadURL,
          source: megaUrl
        }
      })
    } catch (e) {
      res.status(502).json({ status: false, message: e.message })
    }
  })

  // Endpoint POST por si el usuario prefiere mandar body (evita problemas con #)
  app.post('/download/mega', async (req, res) => {
    const { url, key } = req.body || {}
    if (!url) {
      return res.status(400).json({ status: false, message: 'Falta el parámetro url' })
    }

    let fullUrl = url
    if (key && !url.includes('#')) {
      fullUrl = `${url}#${key}`
    }

    const megaUrl = rebuildMegaUrl(fullUrl)
    if (!megaUrl) {
      return res.status(400).json({ status: false, message: 'URL de MEGA inválida o sin clave' })
    }

    try {
      const file = File.fromURL(megaUrl)
      await file.loadAttributes()
      res.json({
        status: true,
        data: {
          name: file.name,
          size: file.size,
          size_formatted: (file.size / 1048576).toFixed(2) + ' MB',
          download_url: file.downloadURL,
          source: megaUrl
        }
      })
    } catch (e) {
      res.status(502).json({ status: false, message: e.message })
    }
  })
}