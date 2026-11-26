module.exports = function (app) {
  const crypto = require('crypto')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
  const API = 'https://api.uptodown.app'
  const API_VERSION = '740'
  const API_KEY_SEED = 'MDGMXUMdvHJBG/vjdFgmqX6LUdy7ecfwvYNd0gyfOCs='
  const DEFAULT_LANG = 'es'

  // ─── Helpers ───
  const decodeHtml = s => String(s || '')
    .replace(/&amp;/g, '&')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim()

  async function getAuthToken() {
    const ts = String(Math.floor(Date.now() / 1000))
    const hmac = crypto
      .createHmac('sha256', Buffer.from(API_KEY_SEED, 'utf8'))
      .update(ts, 'utf8')
      .digest('hex')
    const body = new URLSearchParams({ hmac, unixtime: ts, clientID: '8' }).toString()

    const res = await fetch(`${API}/auth/token`, {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        'Client-Version': API_VERSION,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body
    })
    const json = await res.json()
    if (!json.token) throw new Error('No se pudo obtener el token de Uptodown')
    return json.token
  }

  async function getDirectUrl(appId, fileId) {
    const token = await getAuthToken()
    const res = await fetch(`${API}/v1/app/${appId}/file/${fileId}`, {
      headers: {
        'User-Agent': UA,
        'Client-Version': API_VERSION,
        Authorization: `Bearer ${token}`
      }
    })
    const json = await res.json()
    if (!json.success || !json.data || !json.data.downloadURL) {
      throw new Error(json.error?.message || `Error Uptodown (HTTP ${res.status})`)
    }
    const d = json.data
    return {
      url: d.downloadURL,
      version: d.version || d.versionName || null,
      size: d.filesize || d.size || null,
      filename: d.filename || d.fileName || null,
      packageName: d.packagename || d.packageName || null
    }
  }

  async function getIds(appUrl) {
    const urls = [appUrl]
    if (!appUrl.endsWith('/download')) {
      urls.push(appUrl.replace(/\/$/, '') + '/download')
    }
    for (const u of urls) {
      try {
        const res = await fetch(u, { headers: { 'User-Agent': UA } })
        if (!res.ok) continue
        const html = await res.text()
        const appId =
          html.match(/data-app-id="(\d+)"/)?.[1] ||
          html.match(/data-code="(\d+)"/)?.[1]
        const fileId = html.match(/data-file-id="(\d+)"/)?.[1]
        if (appId && fileId) return { appId, fileId, pageUrl: u }
      } catch {}
    }
    throw new Error('No se pudieron resolver los IDs de la app (appId/fileId)')
  }

  // ─── Parser de resultados de búsqueda ───
  const LOCALE_LIST = 'es|en|id|pt|fr|de|it|ru|ar|ja|ko|zh|tr|pl|nl|hi|th|vi|ms|us|www'
  const APP_URL_REGEX = new RegExp(
    `href="(https:\\/\\/[^"\\/]+\\.(?:${LOCALE_LIST})\\.uptodown\\.com(?:\\/android)?\\/?)"`,
    'i'
  )

  function parseSearchResults(html) {
    const results = []
    const seen = new Set()

    const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi
    for (const m of html.matchAll(anchorRegex)) {
      const attrs = m[1]
      const inner = m[2]

      const hrefMatch = attrs.match(APP_URL_REGEX)
      if (!hrefMatch) continue

      const url = hrefMatch[1]
      if (seen.has(url)) continue
      seen.add(url)

      let title = attrs.match(/title="([^"]+)"/)?.[1]
      if (!title) title = inner.match(/<img[^>]+alt="([^"]+)"/i)?.[1]
      if (!title) {
        const text = inner.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
        if (text && text.length < 100) title = text
      }

      const slug = url.match(/https:\/\/([^.\/]+)\./)?.[1] || null
      const image = inner.match(/<img[^>]+src="([^"]+)"/i)?.[1] || null

      results.push({
        title: title ? decodeHtml(title) : (slug || 'Unknown'),
        slug,
        url,
        image
      })
    }

    return results
  }

  // ─── Endpoint: Búsqueda ───
  app.get('/uptodown/search', async (req, res) => {
    try {
      const { q, query, lang = DEFAULT_LANG } = req.query
      const term = q || query
      if (!term) {
        return res.json({ status: false, message: 'Falta ?q= (término de búsqueda)' })
      }

      const searchUrls = [
        `https://${lang}.uptodown.com/android/search?query=${encodeURIComponent(term)}`,
        `https://${lang}.uptodown.com/android/buscar/${encodeURIComponent(term)}`,
        `https://${lang}.uptodown.com/buscar/${encodeURIComponent(term)}`
      ]

      let results = null
      let usedUrl = null
      for (const u of searchUrls) {
        try {
          const r = await fetch(u, { headers: { 'User-Agent': UA }, redirect: 'follow' })
          if (!r.ok) continue
          const text = await r.text()
          const parsed = parseSearchResults(text)
          if (parsed.length > 0) {
            results = parsed
            usedUrl = r.url
            break
          }
        } catch {}
      }

      if (!results) {
        return res.json({
          status: false,
          message: 'No se encontraron resultados o la búsqueda falló'
        })
      }

      return res.json({
        status: true,
        query: term,
        lang,
        source: usedUrl,
        total: results.length,
        results
      })
    } catch (e) {
      return res.json({ status: false, message: e.message })
    }
  })

  // ─── Endpoint: Descarga directa ───
  app.get('/uptodown/dl', async (req, res) => {
    try {
      const { url, appId, fileId } = req.query

      let ids
      if (appId && fileId) {
        ids = { appId, fileId, pageUrl: null }
      } else if (url) {
        if (!/uptodown\.com/i.test(url)) {
          return res.json({ status: false, message: 'La URL debe ser de uptodown.com' })
        }
        ids = await getIds(url)
      } else {
        return res.json({
          status: false,
          message: 'Falta ?url= (app) o los parámetros ?appId= y ?fileId='
        })
      }

      const info = await getDirectUrl(ids.appId, ids.fileId)

      return res.json({
        status: true,
        result: {
          appId: ids.appId,
          fileId: ids.fileId,
          pageUrl: ids.pageUrl,
          downloadUrl: info.url,
          filename: info.filename,
          version: info.version,
          size: info.size,
          packageName: info.packageName
        }
      })
    } catch (e) {
      return res.json({ status: false, message: e.message })
    }
  })
}