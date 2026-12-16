import http from 'node:http'
import https from 'node:https'

const ENDPOINTS = [
  'https://ws75.aptoide.com/api/7/apps/search',
  'https://ws75.aptoide.com/api/7/listSearch',
  'https://webservices.aptoide.com/webservices/3/listSearch'
]

const UA_APTOIDE = 'Aptoide/9.20.0 (Android)'
const FETCH_TIMEOUT = 6000

const httpAgent = new http.Agent({ keepAlive: true, keepAliveMsecs: 30000, maxSockets: 64 })
const httpsAgent = new https.Agent({ keepAlive: true, keepAliveMsecs: 30000, maxSockets: 64 })

export default function (app) {

  function normalizeApp(a) {
    const file = a.file || {}
    const sizeMb = file.filesize
      ? (file.filesize / 1024 / 1024).toFixed(1) + ' MB'
      : null

    return {
      nombre: a.name || 'Sin nombre',
      package: a.package || null,
      version: file.vername || null,
      size: sizeMb,
      sizeBytes: file.filesize || null,
      downloads: a.stats?.downloads || 0,
      rating: a.stats?.rating?.avg || 0,
      icon: a.icon || null,
      url_aptoide: a.package ? `https://es.aptoide.com/app/${a.package}` : null,
      download_url: file.path || file.path_alt || null
    }
  }

  async function fetchEndpoint(base, query, limit) {
    const url = `${base}?query=${encodeURIComponent(query)}&limit=${limit}`
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT)

    try {
      const r = await fetch(url, {
        headers: {
          'User-Agent': UA_APTOIDE,
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate, br'
        },
        signal: controller.signal
      })

      const txt = await r.text()
      if (!txt.trim().startsWith('{')) throw new Error('respuesta no JSON')
      return JSON.parse(txt)
    } finally {
      clearTimeout(timer)
    }
  }

  app.get('/search/aptoide', async (req, res) => {
    try {
      const { q, limit = 10 } = req.query

      if (!q || typeof q !== 'string' || q.trim() === '') {
        return res.json({ status: false, message: 'Falta el parámetro ?q= (búsqueda)' })
      }

      const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100)
      const query = q.trim()

      const t0 = Date.now()
      const errors = []

      const winner = await Promise.any(
        ENDPOINTS.map(base =>
          fetchEndpoint(base, query, limitNum)
            .then(json => ({ json, url: base }))
            .catch(err => {
              errors.push(`${base}: ${err.message}`)
              throw err
            })
        )
      )

      const json = winner.json
      const list = json?.datalist?.list || json?.data?.list || json?.list || []
      const resultados = list.map(normalizeApp)

      return res.json({
        status: true,
        query,
        total: resultados.length,
        speed_ms: Date.now() - t0,
        endpoint: winner.url,
        resultados
      })
    } catch (e) {
      return res.json({
        status: false,
        message: e.message || 'Ningún endpoint de Aptoide respondió JSON'
      })
    }
  })
}