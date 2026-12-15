const axios = require('axios')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:152.0) Gecko/20100101 Firefox/152.0'

// 🔥 Sesión global con cache de cookies (evita re-login en cada request)
let client = null
let cookies = new Map() // name -> value
let sessionCreatedAt = 0
const SESSION_TTL = 30 * 60 * 1000 // 30 min

// 🍪 Parsear Set-Cookie (puede venir string o array)
function parseSetCookie(header) {
  const list = Array.isArray(header) ? header : [header]
  for (const line of list) {
    if (!line) continue
    const [pair] = line.split(';')
    const idx = pair.indexOf('=')
    if (idx === -1) continue
    const name = pair.slice(0, idx).trim()
    const value = pair.slice(idx + 1).trim()
    if (name && value) cookies.set(name, value)
  }
}

// 🍪 Construir header Cookie desde el Map
function cookieHeader() {
  return [...cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
}

// 🔁 Interceptores: inyectan cookies en request y guardan Set-Cookie en response
function attachCookieInterceptors(http) {
  http.interceptors.request.use((config) => {
    const c = cookieHeader()
    if (c) config.headers['cookie'] = c
    return config
  })
  http.interceptors.response.use((res) => {
    if (res.headers['set-cookie']) parseSetCookie(res.headers['set-cookie'])
    return res
  })
  return http
}

async function getPinterestClient() {
  const now = Date.now()
  // Reutiliza si existe y no ha expirado
  if (client && (now - sessionCreatedAt) < SESSION_TTL) {
    return client
  }
  cookies = new Map()
  client = axios.create({
    timeout: 15000,
    headers: {
      'user-agent': UA,
      'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.9',
    }
  })
  attachCookieInterceptors(client)
  await client.get('https://id.pinterest.com/')
  sessionCreatedAt = now
  return client
}

// 🎯 Extraer la mejor URL de video de un pin
function extractVideo(pin) {
  const vList = pin.videos?.video_list
  if (!vList) return null

  // Lista de keys MP4 conocidas (agregamos más por si Pinterest cambia)
  const MP4_KEYS = ['V_EXP4', 'V_720P', 'V_540P', 'V_480P', 'V_360P', 'V_270P', 'V_240P']
  // Lista de keys HLS conocidas
  const HLS_KEYS = ['V_HLSV4', 'V_HLSV3_MOBILE', 'V_HLSV3', 'V_HLS']

  // 1️⃣ Buscar MP4 (preferido)
  for (const key of MP4_KEYS) {
    const url = vList[key]?.url
    if (url && !url.includes('.m3u8')) {
      const quality = key.replace('V_', '').toLowerCase()
      return { url, type: 'mp4', quality, key }
    }
  }

  // 2️⃣ Fallback: HLS (último recurso) — se devuelve con video_type: 'hls'
  for (const key of HLS_KEYS) {
    const url = vList[key]?.url
    if (url) {
      return { url, type: 'hls', quality: key === 'V_HLSV4' ? '720p' : 'mobile', key }
    }
  }

  return null
}

async function searchPinterestVideos(q, { onlyMp4 = false, debug = false } = {}) {
  const http = await getPinterestClient()

  const sourceUrl = '/search/videos/?q=' + encodeURIComponent(q) + '&rs=content_type_filter&filter_location=1'
  const dataPayload = JSON.stringify({
    options: {
      query: q, scope: 'videos', appliedProductFilters: '---', domains: null, user: null,
      seoDrawerEnabled: false, applied_unified_filters: null, auto_correction_disabled: false,
      journey_depth: null, source_id: null, source_module_id: null, source_url: sourceUrl,
      static_feed: false, selected_one_bar_modules: null, query_pin_sigs: null, page_size: null,
      price_max: null, price_min: null, query_image_pins: null, request_params: null,
      top_pin_ids: null, article: null, corpus: null, customized_rerank_type: null,
      filters: null, rs: 'content_type_filter', redux_normalize_feed: true,
    },
    context: {},
  })

  const searchUrl = 'https://id.pinterest.com/resource/BaseSearchResource/get/?source_url='
    + encodeURIComponent(sourceUrl)
    + '&data=' + encodeURIComponent(dataPayload)
    + '&_=' + Date.now()

  const { data, status } = await http.get(searchUrl, {
    headers: {
      'accept': 'application/json, text/javascript, */*; q=0.01',
      'referer': 'https://id.pinterest.com/search/videos/?q=' + encodeURIComponent(q) + '&rs=content_type_filter&filter_location=1',
      'x-requested-with': 'XMLHttpRequest',
      'x-app-version': '8048c97',
      'x-pinterest-appstate': 'active',
      'x-pinterest-source-url': sourceUrl,
      'x-pinterest-pws-handler': 'www/search/[scope].js',
    },
    validateStatus: () => true,
  })

  const results = data?.resource_response?.data?.results || []

  // 📊 Stats para debug
  const stats = {
    raw_results: results.length,
    with_video_list: 0,
    with_mp4: 0,
    with_hls_only: 0,
    no_video: 0,
    keys_seen: new Set(),
  }

  const videos = []
  for (const p of results) {
    const vList = p.videos?.video_list
    if (!vList) { stats.no_video++; continue }

    stats.with_video_list++
    // Guardar qué keys trae (para debug)
    for (const k of Object.keys(vList)) stats.keys_seen.add(k)

    const extracted = extractVideo(p)
    if (!extracted) { stats.no_video++; continue }

    if (extracted.type === 'mp4') stats.with_mp4++
    else stats.with_hls_only++

    // Si onlyMp4=true, saltamos los HLS
    if (onlyMp4 && extracted.type !== 'mp4') continue

    videos.push({
      id: p.id,
      title: p.grid_title || p.title || null,
      description: p.description || null,
      video: extracted.url,
      video_type: extracted.type, // 'mp4' | 'hls'
      quality: extracted.quality,
      source_key: extracted.key,   // útil para debug
      thumbnail: p.images?.orig?.url || null,
      duration: p.videos?.duration || null,
      link: 'https://www.pinterest.com/pin/' + p.id,
      pinner: p.pinner?.full_name || null,
      username: p.pinner?.username || null,
      likes: p.reaction_counts?.['1'] || 0,
    })
  }

  const response = {
    apiStatus: data?.resource_response?.status === 'success' ? 'success' : 'failed',
    code: status,
    total: videos.length,
    videos,
  }

  if (debug) {
    response.debug = {
      raw_results: stats.raw_results,
      with_video_list: stats.with_video_list,
      with_mp4: stats.with_mp4,
      with_hls_only: stats.with_hls_only,
      no_video: stats.no_video,
      keys_seen: [...stats.keys_seen],
    }
  }

  return response
}

module.exports = function (app) {
  app.get('/search/pinterest-video', async (req, res) => {
    try {
      const { q, onlyMp4, debug } = req.query
      if (!q) return res.status(400).json({ status: false, message: 'Falta el parámetro ?q= (termino de búsqueda)' })

      const result = await searchPinterestVideos(q, {
        onlyMp4: onlyMp4 === '1' || onlyMp4 === 'true',
        debug: debug === '1' || debug === 'true',
      })

      return res.json({ status: true, input: q, ...result })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })
}