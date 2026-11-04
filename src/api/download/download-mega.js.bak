const { File } = require('megajs')

module.exports = function (app) {

  /**
   * Rescata la URL de MEGA desde cualquier texto.
   * Acepta:
   *   - https://mega.nz/file/ID#KEY
   *   - https://mega.nz/#!ID!KEY
   *   - Texto con la URL embebida (ej: mensaje de WhatsApp)
   *   - URL sin # pero con la key separada (?key=...)
   */
  const extractMegaUrl = (text) => {
    if (!text) return null
    const clean = decodeURIComponent(text).trim()

    // Formato legacy: #!ID!KEY
    const legacy = clean.match(/mega\.nz\/#!([A-Za-z0-9_-]+)!([A-Za-z0-9_-]+)/)
    if (legacy) return `https://mega.nz/#!${legacy[1]}!${legacy[2]}`

    // Formato nuevo: /file/ID#KEY
    const modern = clean.match(/mega\.nz\/(?:file|folder)\/([A-Za-z0-9_-]+)#([A-Za-z0-9_-]+)/)
    if (modern) return `https://mega.nz/file/${modern[1]}#${modern[2]}`

    // Formato nuevo sin # pero con ID y KEY separados por espacio/coma (rescatado de un mensaje)
    // Ej: "https://mega.nz/file/ID KEY"
    const loose = clean.match(/mega\.nz\/(?:file|folder)\/([A-Za-z0-9_-]+)[\s,;]+([A-Za-z0-9_-]+)/)
    if (loose) return `https://mega.nz/file/${loose[1]}#${loose[2]}`

    // Solo /file/ID sin KEY → inválido
    const justId = clean.match(/mega\.nz\/(?:file|folder)\/([A-Za-z0-9_-]+)/)
    if (justId) return `https://mega.nz/file/${justId[1]}` // sin key, se detecta abajo

    return null
  }

  /**
   * Une la URL base con una key separada (cuando el # se cortó).
   */
  const joinKey = (baseUrl, key) => {
    if (!baseUrl || !key) return baseUrl
    if (baseUrl.includes('#')) return baseUrl
    if (baseUrl.includes('/file/') || baseUrl.includes('/folder/')) {
      return `${baseUrl}#${key}`
    }
    // Legacy sin #
    const idMatch = baseUrl.match(/mega\.nz\/([A-Za-z0-9_-]+)$/)
    if (idMatch) return `https://mega.nz/#!${idMatch[1]}!${key}`
    return baseUrl
  }

  /**
   * Detecta si la URL tiene la clave para descifrar.
   */
  const hasKey = (url) => {
    if (!url) return false
    // Formato legacy: #!ID!KEY
    if (/mega\.nz\/#![A-Za-z0-9_-]+![A-Za-z0-9_-]+/.test(url)) return true
    // Formato nuevo: /file/ID#KEY
    if (/mega\.nz\/(?:file|folder)\/[A-Za-z0-9_-]+#[A-Za-z0-9_-]+/.test(url)) return true
    return false
  }

  app.get('/download/mega', async (req, res) => {
    // Acepta ?url=, ?text=, ?key=
    let { url, text, key } = req.query
    const input = url || text

    if (!input) {
      return res.status(400).json({
        status: false,
        message: 'Falta el parámetro url o text (pega el link completo de MEGA)'
      })
    }

    // 1. Rescatar la URL de MEGA del texto
    let megaUrl = extractMegaUrl(input)

    // 2. Si vino key separada y la URL no tiene #, unirlas
    if (megaUrl && key && !megaUrl.includes('#')) {
      megaUrl = joinKey(megaUrl, key)
    }

    // 3. Verificar que la URL tenga la clave para descifrar
    if (!megaUrl || !hasKey(megaUrl)) {
      return res.status(400).json({
        status: false,
        message: 'No se pudo extraer la clave de descifrado de MEGA.',
        hint: 'Pega el link COMPLETO (con el #). Ejemplos válidos:',
        ejemplos: [
          'https://mega.nz/file/ID#KEY',
          'https://mega.nz/#!ID!KEY'
        ],
        recibido: input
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
      res.status(502).json({
        status: false,
        message: e.message,
        url_usada: megaUrl
      })
    }
  })

  // POST para cuando el bot pueda enviar el body
  app.post('/download/mega', async (req, res) => {
    const { url, text, key } = req.body || {}
    const input = url || text

    if (!input) {
      return res.status(400).json({ status: false, message: 'Falta url o text' })
    }

    let megaUrl = extractMegaUrl(input)
    if (megaUrl && key && !megaUrl.includes('#')) {
      megaUrl = joinKey(megaUrl, key)
    }

    if (!megaUrl || !hasKey(megaUrl)) {
      return res.status(400).json({
        status: false,
        message: 'No se pudo extraer la clave',
        recibido: input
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
      res.status(502).json({ status: false, message: e.message, url_usada: megaUrl })
    }
  })
}