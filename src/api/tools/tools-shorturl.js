const crypto = require('crypto')

module.exports = function (app) {

  // Códigos cortos en memoria: Map<code, item>
  const shorts = new Map()
  const DEFAULT_EXPIRE = 60 * 24 * 7 // 7 días por defecto

  // Alfabeto sin caracteres confusos (0/O, 1/l/I)
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'

  function genCode(len = 6) {
    let code = ''
    const bytes = crypto.randomBytes(len)
    for (let i = 0; i < len; i++) code += ALPHABET[bytes[i] % ALPHABET.length]
    return code
  }

  function newCode() {
    let code
    do { code = genCode(6) } while (shorts.has(code))
    return code
  }

  function baseUrl(req) {
    return `${req.protocol}://${req.get('host')}`
  }

  function normalizeUrl(req, value) {
    // Si es relativa (/download/stream?token=...), la volvemos absoluta
    if (value.startsWith('/')) return baseUrl(req) + value
    const u = new URL(value)
    if (!['http:', 'https:'].includes(u.protocol)) {
      throw new Error('Solo http/https permitidos')
    }
    return u.toString()
  }

  function pruneExpired() {
    const now = Date.now()
    for (const [code, item] of shorts) {
      if (item.expiresAt && now > item.expiresAt) shorts.delete(code)
    }
  }

  // ============================================================
  // 🔗 Crear short link
  //    GET  /short?url=/download/stream?token=xxx
  //    GET  /short?url=https://...&expire=60&custom=abc
  //    expire: minutos (0 = nunca expira, default 10080 = 7 días)
  // ============================================================
  app.get('/tools/shortlink.php', (req, res) => {
    try {
      const { url, expire, custom } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      const target = normalizeUrl(req, String(url))

      // expire en minutos (0 = sin expiración)
      let minutes = Number(expire)
      if (!Number.isFinite(minutes) || minutes < 0) minutes = DEFAULT_EXPIRE / 60000
      if (minutes > 10080) minutes = 10080 // máx 7 días

      let code
      if (custom) {
        const c = String(custom).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32)
        if (!c) throw new Error('custom inválido')
        if (shorts.has(c)) throw new Error('Ese código ya existe')
        code = c
      } else {
        code = newCode()
      }

      const now = Date.now()
      const expiresAt = minutes > 0 ? now + minutes * 60000 : null

      const item = {
        code,
        url: target,
        createdAt: now,
        expiresAt,
        clicks: 0,
        lastClick: null
      }
      shorts.set(code, item)

      // Limpieza perezosa
      if (shorts.size > 500) pruneExpired()

      res.json({
        status: true,
        data: {
          code,
          short: `${baseUrl(req)}/s/${code}`,
          url: target,
          expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
          created_at: new Date(now).toISOString()
        }
      })
    } catch (err) {
      res.status(400).json({ status: false, message: err.message })
    }
  })

  // ============================================================
  // 🚀 Redirigir
  // ============================================================
  app.get('/s/:code', (req, res) => {
    const item = shorts.get(req.params.code)

    if (!item) {
      return res.status(404).json({
        status: false,
        message: 'Short link inexistente'
      })
    }

    if (item.expiresAt && Date.now() > item.expiresAt) {
      shorts.delete(item.code)
      return res.status(410).json({
        status: false,
        message: 'Short link expirado'
      })
    }

    item.clicks++
    item.lastClick = Date.now()

    res.setHeader('Cache-Control', 'no-store')
    res.redirect(302, item.url)
  })

  // ============================================================
  // ℹ️ Info del short link
  // ============================================================
  app.get('/s/:code/info', (req, res) => {
    const item = shorts.get(req.params.code)
    if (!item) {
      return res.status(404).json({ status: false, message: 'No existe' })
    }
    res.json({
      status: true,
      data: {
        code: item.code,
        short: `${baseUrl(req)}/s/${item.code}`,
        url: item.url,
        clicks: item.clicks,
        last_click: item.lastClick ? new Date(item.lastClick).toISOString() : null,
        created_at: new Date(item.createdAt).toISOString(),
        expires_at: item.expiresAt ? new Date(item.expiresAt).toISOString() : null
      }
    })
  })

  // ============================================================
  // 🗑️ Eliminar short link
  // ============================================================
  app.delete('/s/:code', (req, res) => {
    if (!shorts.has(req.params.code)) {
      return res.status(404).json({ status: false, message: 'No existe' })
    }
    shorts.delete(req.params.code)
    res.json({ status: true, message: 'Short link eliminado' })
  })

  // ============================================================
  // 📋 Listar (útil para debug/admin)
  // ============================================================
  app.get('/short/list', (req, res) => {
    pruneExpired()
    const list = [...shorts.values()]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 100)
      .map(i => ({
        code: i.code,
        short: `${baseUrl(req)}/s/${i.code}`,
        url: i.url,
        clicks: i.clicks,
        expires_at: i.expiresAt ? new Date(i.expiresAt).toISOString() : null
      }))
    res.json({ status: true, total: list.length, data: list })
  })
}