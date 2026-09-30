const axios = require('axios')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

module.exports = function (app) {

  const FILES_DIR = path.join(__dirname, 'files')
  if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true })

  const PROXY_API = 'https://api.ikyyxd.my.id/v2l/proxy-free/ikyy-xsample'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  // Cache de proxies (3 min)
  let proxyCache = { list: [], at: 0 }

  async function getProxies() {
    if (proxyCache.list.length && Date.now() - proxyCache.at < 3 * 60 * 1000) {
      return proxyCache.list
    }
    try {
      const { data } = await axios.get(PROXY_API, { timeout: 15000 })
      const list = Array.isArray(data) ? data : []
      proxyCache = { list, at: Date.now() }
      return list
    } catch {
      return proxyCache.list
    }
  }

  function parseProxy(str) {
    const parts = String(str).split(':')
    if (parts.length < 2) return null
    const [host, port, username, password] = parts
    return {
      host,
      port: parseInt(port),
      auth: username && password ? { username, password } : undefined,
      _raw: str
    }
  }

  // Detecta si la URL necesita proxy (googlevideo/youtube)
  function needsProxy(url) {
    return /googlevideo\.com|youtube\.com|ytimg\.com/i.test(url)
  }

  async function fetchWithProxy(fileUrl, expireMinutes = 60) {
    const useProxy = needsProxy(fileUrl)
    const headers = {
      'User-Agent': UA,
      'Accept': '*/*',
      'Accept-Encoding': 'identity',
      'Referer': 'https://www.youtube.com/',
      'Origin': 'https://www.youtube.com'
    }

    // ---- Intento directo primero ----
    if (!useProxy) {
      return await axios.get(fileUrl, {
        responseType: 'arraybuffer',
        timeout: 60000,
        maxRedirects: 5,
        validateStatus: s => s < 400,
        headers
      })
    }

    // ---- URL de YouTube/googlevideo → usar proxy ----
    const proxies = await getProxies()
    if (!proxies.length) {
      throw new Error('No hay proxies disponibles para googlevideo')
    }

    let lastErr = null

    // Intentar hasta 10 proxies
    for (let i = 0; i < Math.min(10, proxies.length); i++) {
      const p = parseProxy(proxies[i])
      if (!p) continue

      try {
        const res = await axios.get(fileUrl, {
          responseType: 'arraybuffer',
          timeout: 60000,
          maxRedirects: 5,
          validateStatus: s => s < 400,
          headers,
          proxy: {
            host: p.host,
            port: p.port,
            auth: p.auth,
            protocol: 'http'
          }
        })

        // Guardar qué proxy funcionó (útil para debug)
        res.__proxyUsed = p._raw
        return res

      } catch (e) {
        lastErr = e
        continue
      }
    }

    throw new Error(
      'Todos los proxies fallaron para esa URL' +
      (lastErr ? ': ' + lastErr.message : '')
    )
  }

  async function uploadFromUrl(fileUrl, expireMinutes = 60) {
    const res = await fetchWithProxy(fileUrl, expireMinutes)

    const contentType = res.headers['content-type'] || ''
    const extMap = {
      'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp',
      'image/gif': '.gif', 'video/mp4': '.mp4', 'audio/mpeg': '.mp3',
      'audio/mp4': '.m4a', 'application/pdf': '.pdf'
    }
    const ext = extMap[contentType.split(';')[0].trim()]
      || path.extname(fileUrl.split('?')[0]) || '.bin'

    const token = crypto.randomBytes(16).toString('hex')
    const sig = crypto.randomBytes(24).toString('base64url')
    const sec = crypto.randomBytes(24).toString('base64url')
    const iv = crypto.randomBytes(12).toString('base64url')
    const exp = Date.now() + expireMinutes * 60 * 1000

    const filename = `${token}${ext}`
    const filePath = path.join(FILES_DIR, filename)
    const buffer = Buffer.from(res.data)

    fs.writeFileSync(filePath, buffer)

    // Auto-eliminar al expirar
    setTimeout(() => {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
    }, expireMinutes * 60 * 1000)

    const sizeMb = (buffer.length / 1024 / 1024).toFixed(2)

    return { token, sig, sec, iv, exp, filename, ext, sizeMb, proxyUsed: res.__proxyUsed || null }
  }

  // ─── Servir archivo ───────────────────────────────────────
  app.get('/files/spotify/:token', (req, res) => {
    const { token } = req.params
    const { exp } = req.query

    if (exp && Date.now() > parseInt(exp)) {
      return res.status(410).json({ status: false, message: 'Link expirado' })
    }

    const file = fs.readdirSync(FILES_DIR).find(f => f.startsWith(token))
    if (!file) {
      return res.status(404).json({ status: false, message: 'Archivo no encontrado o expirado' })
    }

    const filePath = path.join(FILES_DIR, file)
    res.setHeader('Content-Disposition', `attachment; filename="${file}"`)
    res.sendFile(filePath)
  })

  // ─── Upload desde URL (con auto-proxy para googlevideo) ───
  app.get('/proxy', async (req, res) => {
    try {
      const { url, expire = 60, proxy } = req.query
      if (!url) return res.json({ status: false, message: 'Falta parametro ?url=' })

      // Forzar proxy o no
      let forced = null
      if (proxy === 'true') forced = true
      else if (proxy === 'false') forced = false

      let result

      if (forced === false) {
        // Forzar directo (sin proxy)
        const r = await axios.get(url, {
          responseType: 'arraybuffer',
          timeout: 60000,
          maxRedirects: 5,
          validateStatus: s => s < 400,
          headers: {
            'User-Agent': UA,
            'Accept': '*/*',
            'Accept-Encoding': 'identity',
            'Referer': 'https://www.youtube.com/',
            'Origin': 'https://www.youtube.com'
          }
        })

        const contentType = r.headers['content-type'] || ''
        const extMap = {
          'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp',
          'image/gif': '.gif', 'video/mp4': '.mp4', 'audio/mpeg': '.mp3',
          'audio/mp4': '.m4a', 'application/pdf': '.pdf'
        }
        const ext = extMap[contentType.split(';')[0].trim()]
          || path.extname(url.split('?')[0]) || '.bin'

        const token = crypto.randomBytes(16).toString('hex')
        const sig = crypto.randomBytes(24).toString('base64url')
        const sec = crypto.randomBytes(24).toString('base64url')
        const iv = crypto.randomBytes(12).toString('base64url')
        const exp = Date.now() + parseInt(expire) * 60 * 1000

        const filename = `${token}${ext}`
        const filePath = path.join(FILES_DIR, filename)
        const buffer = Buffer.from(r.data)
        fs.writeFileSync(filePath, buffer)

        setTimeout(() => {
          if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
        }, parseInt(expire) * 60 * 1000)

        result = {
          token, sig, sec, iv, exp, filename, ext,
          sizeMb: (buffer.length / 1024 / 1024).toFixed(2),
          proxyUsed: null
        }
      } else {
        // Auto: directo si no es YouTube, proxy si es YouTube
        result = await uploadFromUrl(url, parseInt(expire))
      }

      const dlUrl = `${req.protocol}://${req.get('host')}/files/spotify/${result.token}?exp=${result.exp}&sig=${result.sig}&sec=${result.sec}&iv=${result.iv}`

      res.json({
        status: true,
        data: {
          dl: dlUrl,
          size_mb: parseFloat(result.sizeMb) + " MB",
          token: result.token,
          expire_at: new Date(result.exp).toISOString(),
          expire_minutes: parseInt(expire),
          proxy_used: result.proxyUsed || null,
          proxied: !!result.proxyUsed
        }
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}