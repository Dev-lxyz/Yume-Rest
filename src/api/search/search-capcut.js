/*
 Create: t.me/AwasPhpJir
 RestApis: api.ikyyxd.my.id
 Note: CapCut Templates Search con proxy rotation
*/

const axios = require('axios')

const PROXY_API = 'https://api.ikyyxd.my.id/v2l/proxy-free/ikyy-xsample'
const BASE_URL = 'https://www.capcut.com'
const API_ENDPOINT = '/kep/api/getSimilarTemplates'

// ─── cache de proxies en memoria, se refresca cada 10 min ───
let PROXY_LIST = []
let proxyListExp = 0
const PROXY_TTL = 10 * 60 * 1000

async function fetchProxies() {
  if (PROXY_LIST.length && Date.now() < proxyListExp) return PROXY_LIST

  const res = await axios.get(PROXY_API, { timeout: 10000 })
  if (!Array.isArray(res.data)) throw new Error('Formato de proxy invalido')

  PROXY_LIST = res.data.filter(p => typeof p === 'string' && p.trim().split(':').length === 4)
  if (!PROXY_LIST.length) throw new Error('No se encontraron proxies validos')

  proxyListExp = Date.now() + PROXY_TTL
  return PROXY_LIST
}

function getRandomProxyConfig() {
  const p = PROXY_LIST[Math.floor(Math.random() * PROXY_LIST.length)]
  const [host, port, user, pass] = p.trim().split(':')
  return {
    ip: host,
    config: {
      host,
      port: parseInt(port),
      auth: { username: user, password: pass },
      protocol: 'http'
    }
  }
}

async function searchTemplates(keyword, size, language, regionCode, tabs, proxyData) {
  const client = axios.create({
    baseURL: BASE_URL,
    proxy: proxyData.config,
    timeout: 30000,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36',
      'Accept': '*/*',
      'Content-Type': 'application/json',
      'Origin': BASE_URL,
      'Referer': `${BASE_URL}/template`,
      'Sec-Fetch-Dest': 'empty',
      'Sec-Fetch-Mode': 'cors',
      'Sec-Fetch-Site': 'same-origin'
    }
  })

  const payload = { keyword, tabs, language, regionCode, size }

  const res = await client.post(API_ENDPOINT, payload)

  if (res.data.status !== 1000 || !res.data.data?.videoTemplateList) {
    throw new Error(`API Error: ${JSON.stringify(res.data)}`)
  }

  const templates = res.data.data.videoTemplateList.videoTemplates || []

  return templates.map(t => ({
    template_id: t.templateId,
    title: t.title,
    description: t.titleDesc,
    use_count: t.useCount,
    like_count: t.likeCount,
    comment_count: t.commentCount,
    duration: t.templateDuration,
    cover_url: t.coverUrl,
    video_url: t.videoUrl,
    structured_data: t.structuredData || null
  }))
}

async function searchWithRetry(keyword, size, language, regionCode, tabs, maxAttempts = 5) {
  const proxies = await fetchProxies()
  let lastError = ''
  let usedProxyIp = ''

  for (let i = 0; i < maxAttempts; i++) {
    const proxyData = getRandomProxyConfig()
    usedProxyIp = proxyData.ip

    try {
      const results = await searchTemplates(keyword, size, language, regionCode, tabs, proxyData)
      return { results, usedProxyIp }
    } catch (err) {
      lastError = err.message
    }
  }

  throw new Error(`Todos los intentos fallaron (${maxAttempts}). Ultimo error: ${lastError}`)
}

module.exports = function (app) {

  // ─── Cache 5 minutos ───
  const cache = new Map()
  const CACHE_TTL = 5 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  // GET /search/capcut?q=...&size=10&lang=en&region=US&tabs=video
  // tabs puede ser "video", "image" o "video,image"
  app.get('/search/capcut', async (req, res) => {
    try {
      const { q, size = 10, lang = 'en', region = 'US', tabs = 'video' } = req.query
      if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })

      const tabsArr = tabs.split(',').map(t => t.trim()).filter(Boolean)

      const key = `${q}|${size}|${lang}|${region}|${tabsArr.join(',')}`
      const cached = getCache(key)
      if (cached) return res.json({ status: true, cached: true, data: cached })

      const { results, usedProxyIp } = await searchWithRetry(
        q, parseInt(size, 10) || 10, lang, region, tabsArr
      )

      if (!results.length) return res.json({ status: false, message: `No se encontraron templates para "${q}"` })

      const data = {
        keyword: q,
        total_results: results.length,
        templates: results,
        proxy_ip: usedProxyIp,
        timestamp: new Date().toISOString()
      }

      setCache(key, data)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
