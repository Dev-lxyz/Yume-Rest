/*
 * Video Streamer (directo o con proxy)
 * Route : GET /download/video
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const PROXY_API = 'https://api.ikyyxd.my.id/v2l/proxy-free/ikyy-xsample'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  let cache = { list: [], at: 0 }

  async function getProxies() {
    if (cache.list.length && Date.now() - cache.at < 3 * 60 * 1000) return cache.list
    const { data } = await axios.get(PROXY_API, { timeout: 15000 })
    const list = Array.isArray(data) ? data : []
    cache = { list, at: Date.now() }
    return list
  }

  function parseProxy(str) {
    const parts = String(str).split(':')
    if (parts.length < 2) return null
    const [host, port, username, password] = parts
    return {
      host,
      port: parseInt(port),
      auth: username && password ? { username, password } : undefined
    }
  }

  function buildHeaders(range) {
    const h = {
      'User-Agent': UA,
      'Accept': '*/*',
      'Accept-Encoding': 'identity',
      'Referer': 'https://www.youtube.com/',
      'Origin': 'https://www.youtube.com'
    }
    if (range) h.Range = range
    return h
  }

  // ============================
  //  GET /download/video
  // ============================
  app.get('/proxy', async (req, res) => {
    try {
      const { url, proxy } = req.query

      if (!url) {
        return res.status(400).json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const range = req.headers.range || null
      const useProxy = String(proxy).toLowerCase() === 'true'

      // ---- MODO DIRECTO (sin proxy) ----
      if (!useProxy) {
        const upstream = await axios.get(url, {
          responseType: 'stream',
          timeout: 30000,
          maxRedirects: 5,
          validateStatus: s => s < 400,
          headers: buildHeaders(range)
        })

        const forward = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']
        for (const h of forward) {
          if (upstream.headers[h]) res.setHeader(h, upstream.headers[h])
        }
        res.setHeader('X-Proxy-Used', 'none')

        res.status(upstream.status)
        res.flushHeaders?.()
        upstream.data.on('error', () => { if (!res.writableEnded) res.end() })
        upstream.data.pipe(res)
        return
      }

      // ---- MODO PROXY ----
      const proxies = await getProxies()
      if (!proxies.length) {
        return res.status(502).json({ status: false, message: 'No hay proxies disponibles' })
      }

      let lastErr = null

      for (let i = 0; i < proxies.length; i++) {
        const p = parseProxy(proxies[i])
        if (!p) continue

        try {
          const upstream = await axios.get(url, {
            responseType: 'stream',
            timeout: 20000,
            maxRedirects: 5,
            validateStatus: s => s < 400,
            headers: buildHeaders(range),
            proxy: { host: p.host, port: p.port, auth: p.auth, protocol: 'http' }
          })

          const forward = ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']
          for (const h of forward) {
            if (upstream.headers[h]) res.setHeader(h, upstream.headers[h])
          }
          res.setHeader('X-Proxy-Used', proxies[i])
          res.setHeader('X-Proxy-Index', String(i))

          res.status(upstream.status)
          res.flushHeaders?.()
          upstream.data.on('error', () => { if (!res.writableEnded) res.end() })
          upstream.data.pipe(res)
          return

        } catch (e) {
          lastErr = e
          if (res.headersSent) return
          continue
        }
      }

      if (!res.headersSent) {
        res.status(502).json({
          status: false,
          message: 'Todos los proxies fallaron',
          last_error: lastErr?.message || 'unknown'
        })
      }

    } catch (err) {
      if (!res.headersSent) {
        res.status(500).json({ status: false, message: err.message })
      }
    }
  })

}