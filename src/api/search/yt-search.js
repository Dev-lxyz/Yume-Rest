module.exports = function (app) {
  const axios = require('axios')
  const { performance } = require('perf_hooks')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

  async function buscarYouTube(query, limite = 5) {
    const inicio = performance.now()
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=es`

    const peticion = performance.now()
    const { data: html } = await axios.get(url, {
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'es-ES,es;q=0.9',
        'Cookie': 'CONSENT=YES+1; SOCS=CAI'
      },
      timeout: 15000,
      responseType: 'text'
    })
    const fetchms = Math.round(performance.now() - peticion)

    const parseo = performance.now()
    const m = html.match(/ytInitialData\s*=\s*(\{.+?\});<\/script>/s)

    if (!m)
      throw new Error('No se pudo leer la página de YouTube')

    const ytData = JSON.parse(m[1])
    const secciones = ytData?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || []
    const resultados = []

    for (const sec of secciones) {
      const items = sec?.itemSectionRenderer?.contents || []

      for (const item of items) {
        const v = item.videoRenderer
        if (!v?.videoId || !v.lengthText) continue

        const fecha = v.publishedTimeText?.runs?.map(r => r.text).join('') || v.publishedTimeText?.simpleText || ''

        resultados.push({
          id: v.videoId,
          titulo: v.title?.runs?.map(r => r.text).join('') || 'Sin título',
          canal: v.ownerText?.runs?.map(r => r.text).join('') || 'Desconocido',
          duracion: v.lengthText?.simpleText || '--:--',
          vistas: v.viewCountText?.simpleText || '',
          fecha,
          url: `https://youtu.be/${v.videoId}`,
          thumb: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
        })

        if (resultados.length >= limite)
          break
      }

      if (resultados.length >= limite)
        break
    }

    const parsems = Math.round(performance.now() - parseo)
    const speedms = Math.round(performance.now() - inicio)

    return {
      resultados,
      speedms,
      fetchms,
      parsems
    }
  }

  app.get('/search/ytsearch', async (req, res) => {
    const inicio = performance.now()

    try {
      const query = req.query.q || req.query.query

      if (!query)
        return res.status(400).json({
          status: false,
          message: 'Query requerida'
        })

      const limite = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50)
      const { resultados, speedms: searchms, fetchms, parsems } = await buscarYouTube(query, limite)
      const speedms = Math.round(performance.now() - inicio)

      return res.json({
        status: true,
        query,
        total: resultados.length,
        speedms,
        timings: {
          fetchms,
          parsems,
          searchms
        },
        data: resultados
      })
    } catch (e) {
      console.error('[YTSEARCH]', e.message)

      return res.status(500).json({
        status: false,
        message: e.message,
        speedms: Math.round(performance.now() - inicio)
      })
    }
  })
}