module.exports = function (app) {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

  async function buscarYouTube(query, limite = 5) {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=es`

    const res = await fetch(url, {
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'es-ES,es;q=0.9',
        'Cookie': 'CONSENT=YES+1; SOCS=CAI'
      },
      signal: AbortSignal.timeout(15000)
    })

    if (!res.ok)
      throw new Error(`YouTube HTTP ${res.status}`)

    const html = await res.text()
    const m = html.match(/ytInitialData\s*=\s*(\{.+?\});<\/script>/s)

    if (!m)
      throw new Error('No se pudo leer la página de YouTube')

    const ytData = JSON.parse(m[1])
    const secciones = ytData?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || []
    const resultados = []

    for (const sec of secciones) {
      for (const item of sec?.itemSectionRenderer?.contents || []) {
        const v = item.videoRenderer

        if (!v?.videoId || !v.lengthText) continue

        resultados.push({
          id: v.videoId,
          titulo: v.title?.runs?.[0]?.text || 'Sin título',
          canal: v.ownerText?.runs?.[0]?.text || 'Desconocido',
          duracion: v.lengthText?.simpleText || '--:--',
          vistas: v.viewCountText?.simpleText || '',
          fecha: v.publishedTimeText?.simpleText || '',
          url: `https://youtu.be/${v.videoId}`,
          thumb: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
        })

        if (resultados.length >= limite)
          return resultados
      }
    }

    return resultados
  }

  app.get('/search/ytsearch', async (req, res) => {
    try {
      const query = req.query.q || req.query.query

      if (!query)
        return res.status(400).json({
          status: false,
          message: 'Query requerida'
        })

      const limite = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50)
      const resultados = await buscarYouTube(query, limite)

      return res.json({
        status: true,
        query,
        total: resultados.length,
        data: resultados
      })
    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })
}