/*
 * Proxy Video Streamer
 * API   : https://api.ikyyxd.my.id/v2l/proxy-free/ikyy-xsample
 * Route : GET /download/proxyvideo
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const PROXY_API = 'https://api.ikyyxd.my.id/v2l/proxy-free/ikyy-xsample'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  // Cache de proxies (3 min)
  let cache = { list: [], at: 0 }

  async function getProxies() {
    if (cache.list.length && Date.now() - cache.at < 3 * 60 * 1000) {
      return cache.list
    }
    const { data } = await axios.get(PROXY_API, { timeout: 15000 })
    const list = Array.isArray(data) ? data : []
    cache = { list, at: Date.now() }
    return list
  }

  // Formato: "ip:port:user:pass"
  function parseProxy(str) {
    const parts = String(str).split(':')
    if (parts.length < 2) return null
    const [host, port, username, password] = parts
    if (!host || !port) return null
    return {
      host,
      port: parseInt(port),
      auth: username && password ? { username, password } : undefined,
      _raw: str
    }
  }

  // Intenta obtener el stream vía proxy
  async function fetchViaProxy(videoUrl, proxy, rangeHeader) {
    const headers = {
      'User-Agent': UA,
      'Accept': '*/*',
      'Accept-Encoding': 'identity',
      'Referer': 'https://www.youtube.com/',
      'Origin': 'https://www.youtube.com'
    }
    if (rangeHeader) headers.Range = rangeHeader

    const res = await axios.get(videoUrl, {
      responseType: 'stream',
      timeout: 20000,
      proxy: {
        host: proxy.host,
        port: proxy.port,
        auth: proxy.auth,
        protocol: 'http'
      },
      headers,
      maxRedirects: 5,
      validateStatus: s => s < 400
    })

    return res
  }

  // ============================
  //  GET /download/proxyvideo
  // ============================
  app.get('/download/proxyvideo', async (req, res) => {
    let sent = false

    try {
      const { url, max = 20, test } = req.query

      if (!url) {
        return res.status(400).json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      // Modo test: solo verifica qué proxy funciona, sin streamear
      if (test === '1') {
        const proxies = await getProxies()
        if (!proxies.length) {
          return res.json({ status: false, message: 'No hay proxies disponibles' })
        }

        const limit = Math.min(parseInt(max) || 10, proxies.length)
        const results = []

        for (let i = 0; i < limit; i++) {
          const proxy = parseProxy(proxies[i])
          if (!proxy) continue

          const start = Date.now()
          try {
            const r = await fetchViaProxy(url, proxy, 'bytes=0-1023')
            r.data.destroy()
            results.push({
              proxy: proxy._raw,
              status: r.status,
              ok: true,
              content_type: r.headers['content-type'] || null,
              content_length: r.headers['content-length'] || null,
              time_ms: Date.now() - start
            })
          } catch (e) {
            results.push({
              proxy: proxy._raw,
              ok: false,
              error: e.message,
              time_ms: Date.now() - start
            })
          }
        }

        return res.json({
          status: true,
          tested: results.length,
          working: results.filter(r => r.ok).length,
          results
        })
      }

      // Modo stream: intenta con proxies hasta que uno funcione
      const proxies = await getProxies()
      if (!proxies.length) {
        return res.status(502).json({ status: false, message: 'No hay proxies disponibles' })
      }

      const limit = Math.min(parseInt(max) || 20, proxies.length)
      const range = req.headers.range || null

      let lastErr = null
      let workingProxy = null

      for (let i = 0; i < limit; i++) {
        const proxy = parseProxy(proxies[i])
        if (!proxy) continue

        try {
          const r = await fetchViaProxy(url, proxy, range)

          // Reenviar headers importantes
          const forward = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']
          for (const h of forward) {
            if (r.headers[h]) res.setHeader(h, r.headers[h])
          }
          res.setHeader('X-Proxy-Used', proxy._raw)
          res.setHeader('X-Proxy-Index', String(i))

          res.status(r.status)
          res.flushHeaders?.()

          // Pipe y manejo de errores mid-stream
          r.data.on('error', (e) => {
            if (!res.writableEnded) {
              try { res.end() } catch (_) {}
            }
          })

          r.data.pipe(res)
          sent = true
          workingProxy = proxy._raw
          return

        } catch (e) {
          lastErr = e
          // Si ya enviamos algo, no podemos reintentar
          if (res.headersSent) return
          // Continuar con el siguiente proxy
          continue
        }
      }

      if (!res.headersSent) {
        res.status(502).json({
          status: false,
          message: 'Todos los proxies fallaron',
          last_error: lastErr?.message || 'unknown',
          tried: limit
        })
      }

    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({
          status: false,
          message: err.message
        })
      }
    }
  })

}