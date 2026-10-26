const axios = require('axios')
const { wrapper } = require('axios-cookiejar-support')
const { CookieJar } = require('tough-cookie')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:152.0) Gecko/20100101 Firefox/152.0'

// 🔥 SESIÓN GLOBAL: se crea UNA vez y se reutiliza en todas las peticiones
let client = null
let jar = null

async function getPinterestClient() {
  if (client) return client
  jar = new CookieJar()
  client = wrapper(axios.create({
    jar,
    withCredentials: true,
    timeout: 15000, // bajamos el timeout para que no se quede colgado
    headers: {
      'user-agent': UA,
      'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.9',
    }
  }))

  // Se hace una sola vez: obtiene las cookies iniciales de sesión
  await client.get('https://id.pinterest.com/')
  return client
}

async function searchPinterestVideos(q) {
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

  const videos = results
    .filter(p => p.videos?.video_list) // solo pins con video_list
    .map(p => {
      const vList = p.videos.video_list

      // 🎯 SOLO MP4: probamos las claves de más calidad a menos, ignorando HLS
      // (V_EXP4 es 720p MP4, V_720P también, etc.)
      const mp4Url =
        vList.V_EXP4?.url ||      // MP4 720p (preferido)
        vList.V_720P?.url ||      // MP4 720p
        vList.V_480P?.url ||      // MP4 480p
        vList.V_360P?.url ||      // MP4 360p
        vList.V_270P?.url ||      // MP4 270p (extra)
        null

      // ❌ Si no hay MP4, devolvemos null y luego lo filtramos
      if (!mp4Url) return null

      // 🚫 Descartar cualquier .m3u8 que se haya colado
      if (mp4Url.includes('.m3u8')) return null

      // Detectar calidad real por la URL o por la clave
      let quality = 'unknown'
      if (mp4Url.includes('720') || vList.V_EXP4 || vList.V_720P) quality = '720p'
      else if (mp4Url.includes('480') || vList.V_480P) quality = '480p'
      else if (mp4Url.includes('360') || vList.V_360P) quality = '360p'

      return {
        id: p.id,
        title: p.grid_title || p.title || null,
        description: p.description || null,
        video: mp4Url,
        video_type: 'mp4', // siempre mp4
        quality,
        thumbnail: p.images?.orig?.url || null,
        duration: p.videos?.duration || null,
        link: 'https://www.pinterest.com/pin/' + p.id,
        pinner: p.pinner?.full_name || null,
        username: p.pinner?.username || null,
        likes: p.reaction_counts?.['1'] || 0,
      }
    })
    .filter(Boolean) // elimina los null (pines que solo tenían HLS)

  return {
    apiStatus: data?.resource_response?.status === 'success' ? 'success' : 'failed',
    code: status,
    total: videos.length,
    videos,
  }
}

module.exports = function (app) {
  app.get('/search/pinterest-video', async (req, res) => {
    try {
      const { q } = req.query
      if (!q) return res.status(400).json({ status: false, message: 'Falta el parámetro ?q=' })

      const result = await searchPinterestVideos(q)
      return res.json({ status: true, input: q, ...result })
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })
}