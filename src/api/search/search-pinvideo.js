const axios = require('axios')
const { wrapper } = require('axios-cookiejar-support')
const { CookieJar } = require('tough-cookie')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:152.0) Gecko/20100101 Firefox/152.0'

async function searchPinterestVideos(q) {
  const jar = new CookieJar()
  const client = wrapper(axios.create({ jar, withCredentials: true, timeout: 20000 }))

  await client.get('https://id.pinterest.com/', {
    headers: {
      'user-agent': UA,
      'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'accept-language': 'en-US,en;q=0.9',
    },
  })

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

  const { data, status } = await client.get(searchUrl, {
    headers: {
      'user-agent': UA,
      'accept': 'application/json, text/javascript, */*; q=0.01',
      'accept-language': 'en-US,en;q=0.9',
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
    .filter(p => p.videos?.video_list)
    .map(p => {
      const vList = p.videos.video_list

      // ─── Priorizar MP4 directo sobre HLS ──────────────────
      const mp4Url =
        vList.V_720P?.url ||
        vList.V_480P?.url ||
        vList.V_360P?.url ||
        vList.V_DASH_MAIN?.url ||
        vList.V_EXP7?.url ||
        vList.V_EXP6?.url ||
        vList.V_EXP5?.url ||
        vList.V_EXP4?.url ||
        vList.V_EXP3?.url ||
        vList.V_EXP2?.url ||
        vList.V_EXP1?.url ||
        // Fallback: convertir HLS a MP4 cambiando la ruta
        (() => {
          const hls = vList.V_HLSV4?.url || vList.V_HLSV3_MOBILE?.url || null
          if (!hls) return null
          // https://v1.pinimg.com/videos/iht/hls/xx/xx/xx/id.m3u8
          // →  https://v1.pinimg.com/videos/mc/720p/xx/xx/xx/id.mp4
          return hls
            .replace('/hls/', '/mc/720p/')
            .replace('.m3u8', '.mp4')
        })()

      if (!mp4Url) return null

      return {
        id: p.id,
        title: p.grid_title || p.title || null,
        description: p.description || null,
        video: mp4Url,
        thumbnail: p.images?.orig?.url || null,
        duration: p.videos?.duration || null,
        link: 'https://www.pinterest.com/pin/' + p.id,
        pinner: p.pinner?.full_name || null,
        username: p.pinner?.username || null,
        likes: p.reaction_counts?.['1'] || 0,
      }
    })
    .filter(Boolean)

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

      if (!q)
        return res.status(400).json({
          status: false,
          message: 'Falta ?q=',
        })

      const result = await searchPinterestVideos(q)

      return res.json({
        status: true,
        input: q,
        ...result,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}