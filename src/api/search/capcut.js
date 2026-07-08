const axios = require('axios')

const UA = 'Mozilla/5.0 (Linux; Android 16; NX729J) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.7499.34 Mobile Safari/537.36'

// ─── Formatear duración ───────────────────────────────────────
function formatDuration(ms) {
  if (!ms) return null
  const totalSec = Math.floor(ms / 1000)
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

// ─── Core ─────────────────────────────────────────────────────
async function searchCapCut(keyword) {
  const searchUrl = `https://www.capcut.com/search?keyword=${encodeURIComponent(keyword)}&tab=video`

  const { data: html } = await axios.get(searchUrl, {
    headers: {
      'User-Agent': UA,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    timeout: 15000,
  })

  // Extraer el JSON de la página igual que el download
  const script = html.match(/id="__MODERN_ROUTER_DATA__">(.*?)<\/script>/)?.[1]
  if (!script) throw new Error('No se pudo extraer datos de búsqueda')

  const routerData = JSON.parse(script)

  // Buscar la key de search en loaderData
  const loaderData = routerData.loaderData
  const searchKey = Object.keys(loaderData).find(k => k.includes('search'))
  if (!searchKey) throw new Error('No se encontró data de búsqueda en el HTML')

  const searchData = loaderData[searchKey]

  // Extraer lista de items
  const items =
    searchData?.videoList ||
    searchData?.list ||
    searchData?.data?.list ||
    searchData?.items ||
    []

  return items.map(item => {
    const author = item?.author || item?.user || {}
    const stats = item?.statistics || item?.stats || {}

    return {
      id: item?.templateId || item?.item_id || item?.id || null,
      title: item?.structuredData?.name || item?.desc || item?.title || null,
      cover: item?.coverUrl || item?.cover || null,
      duration: formatDuration(item?.templateDuration || item?.duration),
      region: item?.ugcLang || item?.region || null,
      link: item?.templateId
        ? `https://www.capcut.com/template-detail/${item.templateId}/`
        : item?.id
        ? `https://www.capcut.com/video/${item.id}`
        : null,
      author: {
        name: author?.name || author?.nickname || null,
        avatar: author?.avatarUrl || author?.avatar || null,
      },
      stats: {
        plays: item?.playAmount?.toLocaleString('de-DE') || stats?.play_count || null,
        uses: item?.usageAmount?.toLocaleString('de-DE') || null,
        likes: item?.likeAmount?.toLocaleString('de-DE') || stats?.digg_count || null,
        comments: item?.commentAmount?.toLocaleString('de-DE') || stats?.comment_count || null,
      },
      video: item?.videoUrl || null,
    }
  })
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /search/capcut?q=gaming
  app.get('/search/capcut', async (req, res) => {
    try {
      const { q } = req.query

      if (!q)
        return res.status(400).json({
          status: false,
          message: 'Falta ?q=',
          example: '/search/capcut?q=gaming',
        })

      const results = await searchCapCut(q)

      return res.json({
        status: true,
        query: q,
        total: results.length,
        results,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
      // Agrega esto antes del find:
console.log('[CapCut Search Keys]', Object.keys(loaderData || {}))
console.log('[CapCut Search Data sample]', JSON.stringify(routerData).slice(0, 500))
    }
  })

}