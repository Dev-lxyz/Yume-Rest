const axios = require('axios')
const { wrapper } = require('axios-cookiejar-support')
const { CookieJar } = require('tough-cookie')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:152.0) Gecko/20100101 Firefox/152.0'

// 🔥 Sesión global con TTL
let client = null
let jar = null
let sessionCreatedAt = 0
const SESSION_TTL = 30 * 60 * 1000

async function getPinterestClient() {
  const now = Date.now()
  if (client && jar && (now - sessionCreatedAt) < SESSION_TTL) return client

  jar = new CookieJar()
  client = wrapper(axios.create({
    jar,
    withCredentials: true,
    timeout: 15000,
    headers: {
      'user-agent': UA,
      'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.9',
    }
  }))
  await client.get('https://id.pinterest.com/')
  sessionCreatedAt = now
  return client
}

// 🎯 Clasificar URL: mp4 o hls
function classifyUrl(url) {
  if (!url) return null
  const lower = url.toLowerCase()
  if (lower.includes('.m3u8') || lower.includes('hlsv') || lower.includes('/hls/')) return 'hls'
  // Cualquier otra cosa es MP4 (expMp4, /mc/, .mp4, /mp4/...)
  return 'mp4'
}

// 🎯 Extraer calidad de la URL o del nombre de la key
function extractQuality(key, url) {
  // Buscar "720P", "1080p", "480", etc en el nombre de la key
  const m = key.match(/(\d{3,4})P/i)
  if (m) return parseInt(m[1]) + 'p'

  // Buscar en la URL (ej: /720p/, _720_)
  const u = url.match(/[/_](\d{3,4})p?[/_.]/i)
  if (u) return parseInt(u[1]) + 'p'

  // Mapas por nombre de key EXP
  if (/EXP6/i.test(key)) return '1080p'
  if (/EXP4/i.test(key)) return '720p'
  if (/EXP3/i.test(key)) return '540p'

  return 'auto'
}

// 🎬 Extrae MP4 (best) y HLS (best) de un pin
function extractVideo(pin) {
  const vList = pin.videos?.video_list
  if (!vList || typeof vList !== 'object') return null

  const mp4s = []
  const hlss = []
  const seen = new Set()

  for (const [key, val] of Object.entries(vList)) {
    const url = val?.url
    if (!url || typeof url !== 'string' || seen.has(url)) continue
    seen.add(url)

    const type = classifyUrl(url)
    const quality = extractQuality(key, url)
    const score = parseInt(quality) || 0

    const candidate = { url, key, quality, score }
    if (type === 'hls') hlss.push(candidate)
    else mp4s.push(candidate)
  }

  // Ordenar de mayor a menor calidad
  mp4s.sort((a, b) => b.score - a.score)
  hlss.sort((a, b) => b.score - a.score)

  const bestMp4 = mp4s[0] || null
  const bestHls = hlss[0] || null

  if (!bestMp4 && !bestHls) return null
  return { mp4: bestMp4, hls: bestHls, allMp4: mp4s, allHls: hlss }
}

async function searchPinterestVideos(q, { onlyMp4 = false, debug = false } = {}) {
  const http = await getPinterestClient()
  const cookieString = await jar.getCookieString('https://id.pinterest.com')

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
      'cookie': cookieString,
    },
    validateStatus: () => true,
  })

  const results = data?.resource_response?.data?.results || []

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
    for (const k of Object.keys(vList)) stats.keys_seen.add(k)

    const extracted = extractVideo(p)
    if (!extracted) { stats.no_video++; continue }

    if (extracted.mp4) stats.with_mp4++
    else stats.with_hls_only++

    // Si onlyMp4 → saltamos pines sin MP4
    if (onlyMp4 && !extracted.mp4) continue

    const bestMp4 = extracted.mp4
    const bestHls = extracted.hls

    videos.push({
      id: p.id,
      title: p.grid_title || p.title || null,
      description: p.description || null,

      // 🎯 Video principal (MP4 si hay, si no HLS)
      video: bestMp4?.url || bestHls?.url || null,
      video_type: bestMp4 ? 'mp4' : 'hls',
      quality: bestMp4?.quality || bestHls?.quality || null,

      // 🔥 MP4 explícito
      video_mp4: bestMp4?.url || null,
      quality_mp4: bestMp4?.quality || null,
      source_key_mp4: bestMp4?.key || null,

      // 🔥 HLS explícito (por si el cliente lo necesita)
      video_hls: bestHls?.url || null,
      quality_hls: bestHls?.quality || null,
      source_key_hls: bestHls?.key || null,

      // 📊 Todas las variantes MP4 disponibles
      mp4_variants: extracted.allMp4.map(v => ({
        quality: v.quality,
        url: v.url,
        key: v.key,
      })),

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
      if (!q) return res.status(400).json({ status: false, message: 'Falta el parámetro ?q=' })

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