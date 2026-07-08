const { connect } = require('puppeteer-real-browser')

// ─── Helpers ─────────────────────────────────────────────────
async function detectAcceptLanguage(page) {
  return page.evaluate(async () => {
    try {
      const data = await fetch('https://httpbin.org/get').then(r => r.json())
      return data?.headers?.['Accept-Language'] ?? data?.headers?.['accept-language'] ?? null
    } catch { return null }
  })
}

function parseProxy(raw) {
  if (!raw) return null
  const match = raw.match(/^(?:(.+):(.+)@)?([^:@]+):(\d+)$/)
  if (!match) return null
  const [, username, password, host, port] = match
  return { host, port, username: username || undefined, password: password || undefined }
}

// ─── Core ─────────────────────────────────────────────────────
async function wafSession(url, proxy = null) {
  const { browser } = await connect({
    headless: false,
    turnstile: true,
    disableXvfb: false,
    connectOption: { defaultViewport: null },
  })

  try {
    const opts = {}
    if (proxy?.host && proxy?.port)
      opts.proxyServer = `http://${proxy.host}:${proxy.port}`

    const context = await browser.createBrowserContext(opts)

    try {
      const page = await context.newPage()

      if (proxy?.username && proxy?.password)
        await page.authenticate({ username: proxy.username, password: proxy.password })

      const acceptLanguage = await detectAcceptLanguage(page)

      await page.setRequestInterception(true)
      page.on('request', req => req.continue())

      const result = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timeout — Cloudflare no respondió a tiempo')), 50000)

        page.on('response', async res => {
          try {
            if (!([200, 302].includes(res.status()) && [url, url + '/'].includes(res.url()))) return

            await page.waitForNavigation({ waitUntil: 'load', timeout: 5000 }).catch(() => {})

            const cookies = await page.cookies()
            const rawHeaders = res.request().headers()
            const headers = { ...rawHeaders }

            const strip = ['content-type', 'accept-encoding', 'accept', 'content-length']
            for (const key of strip) delete headers[key]

            if (acceptLanguage) headers['accept-language'] = acceptLanguage

            clearTimeout(timer)
            resolve({ cookies, headers })
          } catch {}
        })

        page.goto(url, { waitUntil: 'domcontentloaded' }).catch(reject)
      })

      return result

    } finally {
      await context.close().catch(() => {})
    }
  } finally {
    await browser.close().catch(() => {})
  }
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /tools/waf?url=https://example.com&proxy=user:pass@host:port
  app.get('/tools/waf', async (req, res) => {
    try {
      const { url, proxy } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      if (!/^https?:\/\//i.test(url))
        return res.status(400).json({ status: false, message: 'URL inválida — debe comenzar con http:// o https://' })

      const parsedProxy = parseProxy(proxy || '')

      const result = await wafSession(url, parsedProxy)

      // Formatear cookies como string para usar directo en requests
      const cookieString = result.cookies
        .map(c => `${c.name}=${c.value}`)
        .join('; ')

      // Extraer cf_clearance si existe
      const cfClearance = result.cookies.find(c => c.name === 'cf_clearance')?.value || null

      return res.json({
        status: true,
        url,
        proxy: parsedProxy ? `${parsedProxy.host}:${parsedProxy.port}` : null,
        cf_clearance: cfClearance,
        cookie_string: cookieString,
        cookies: result.cookies,
        headers: result.headers,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

  // POST /tools/waf (body: { url, proxy })
  app.post('/tools/waf', async (req, res) => {
    try {
      const { url, proxy } = req.body || {}

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta el campo url' })

      if (!/^https?:\/\//i.test(url))
        return res.status(400).json({ status: false, message: 'URL inválida' })

      const parsedProxy = parseProxy(proxy || '')
      const result = await wafSession(url, parsedProxy)

      const cookieString = result.cookies.map(c => `${c.name}=${c.value}`).join('; ')
      const cfClearance = result.cookies.find(c => c.name === 'cf_clearance')?.value || null

      return res.json({
        status: true,
        url,
        proxy: parsedProxy ? `${parsedProxy.host}:${parsedProxy.port}` : null,
        cf_clearance: cfClearance,
        cookie_string: cookieString,
        cookies: result.cookies,
        headers: result.headers,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}