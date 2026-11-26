module.exports = function (app) {
  const axios = require('axios')
  const { performance } = require('perf_hooks')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'

  function extraerJSON(html) {
    const match = html.match(/ytInitialData\s*=\s*/)
    if (!match) return null

    const inicio = html.indexOf('{', match.index + match[0].length)
    if (inicio === -1) return null

    let nivel = 0
    let string = false
    let escape = false

    for (let i = inicio; i < html.length; i++) {
      const c = html[i]

      if (string) {
        if (escape) escape = false
        else if (c === '\\') escape = true
        else if (c === '"') string = false
        continue
      }

      if (c === '"') string = true
      else if (c === '{') nivel++
      else if (c === '}' && --nivel === 0) {
        return JSON.parse(html.slice(inicio, i + 1))
      }
    }

    return null
  }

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
    const ytData = extraerJSON(html)

    if (!ytData)
      throw new Error('No se pudo leer la página de YouTube')

    const resultados = []
    const vistos = new Set()

    function recorrer(obj) {
      if (!obj || resultados.length >= limite) return

      if (Array.isArray(obj)) {
        for (const item of obj) {
          recorrer(item)
          if (resultados.length >= limite) return
        }
        return
      }

      if (typeof obj !== 'object') return

      const v = obj.videoRenderer

      if (v?.videoId && !vistos.has(v.videoId)) {
        vistos.add(v.videoId)

        const titulo = v.title?.runs?.map(r => r.text).join('') || v.title?.simpleText || 'Sin título'
        const canal = v.ownerText?.runs?.map(r => r.text).join('') ||
          v.shortBylineText?.runs?.map(r => r.text).join('') ||
          v.channelName ||
          'Desconocido'

        const fecha = v.publishedTimeText?.runs?.map(r => r.text).join('') ||
          v.publishedTimeText?.simpleText || ''

        resultados.push({
          id: v.videoId,
          titulo,
          canal,
          duracion: v.lengthText?.simpleText || v.lengthText?.runs?.map(r => r.text).join('') || '--:--',
          vistas: v.viewCountText?.simpleText || v.viewCountText?.runs?.map(r => r.text).join('') || '',
          fecha,
          url: `https://youtu.be/${v.videoId}`,
          thumb: v.thumbnail?.thumbnails?.slice(-1)[0]?.url || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`
        })
      }

      if (resultados.length >= limite) return

      for (const key of Object.keys(obj)) {
        if (key === 'videoRenderer') continue
        recorrer(obj[key])
        if (resultados.length >= limite) return
      }
    }

    recorrer(ytData)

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

      if (!query || typeof query !== 'string' || !query.trim())
        return res.status(400).json({
          status: false,
          message: 'Query requerida'
        })

      const limite = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50)
      const { resultados, speedms: searchms, fetchms, parsems } = await buscarYouTube(query.trim(), limite)
      const speedms = Math.round(performance.now() - inicio)

      return res.json({
        status: true,
        query: query.trim(),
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