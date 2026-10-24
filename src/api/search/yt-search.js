module.exports = function (app) {
  const axios = require('axios')

  const instance = axios.create({
    timeout: 6000,
    headers: {
      'User-Agent': 'Mozilla/5.0',
      'Accept-Language': 'es-PE,es;q=0.9'
    }
  })

  function formatUploaded(t = '') {
    if (!t) return ''
    let txt = t.toLowerCase().trim()

    // normaliza cortes tipo "hace 1 a" -> detecta si viene cortado
    const map = {
      'a': (n) => n == 1 ? 'año' : 'años',
      'm': (n) => n == 1 ? 'mes' : 'meses',
      's': (n) => n == 1 ? 'semana' : 'semanas',
      'd': (n) => n == 1 ? 'día' : 'días',
      'h': (n) => n == 1 ? 'hora' : 'horas',
      'min': (n) => n == 1 ? 'minuto' : 'minutos'
    }

    // si es "hace X + letra sola"
    let m = txt.match(/hace\s+(\d+)\s+([a-z]+)$/)
    if (m) {
      let num = parseInt(m[1])
      let key = m[2]
      if (map[key]) return `hace ${num} ${map[key](num)}`
      // por si viene "a" cortado de años
      if (key === 'a' || key === 'an' || key.startsWith('a')) return `hace ${num} ${num == 1 ? 'año' : 'años'}`
    }

    // reemplazos generales por si youtube manda "1 a", "12 a", etc
    txt = txt.replace(/(\d+)\s*año/, (_, n) => `${n} ${n == 1 ? 'año' : 'años'}`)
             .replace(/\b(\d+)\s*a\b/g, (_, n) => `${n} ${n == 1 ? 'año' : 'años'}`)
             .replace(/\b(\d+)\s*mes\b/g, (_, n) => `${n} ${n == 1 ? 'mes' : 'meses'}`)

    return txt
  }

  app.get('/search/yt-search', async (req, res) => {
    try {
      const { q } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          message: "Falta el parámetro 'q'"
        })
      }

      const { data } = await instance.get(
        'https://www.youtube.com/results',
        { params: { search_query: q } }
      )

      const match = data.match(/var ytInitialData = (.*?);<\/script>/)
      if (!match) throw new Error('No se pudo obtener data')

      const json = JSON.parse(match[1])

      const contents =
        json.contents
          ?.twoColumnSearchResultsRenderer
          ?.primaryContents
          ?.sectionListRenderer
          ?.contents?.[0]
          ?.itemSectionRenderer
          ?.contents || []

      const first = contents.find(v => v.videoRenderer)
      if (!first) throw new Error('No se encontraron resultados')

      const r = first.videoRenderer

      let views = r.viewCountText?.simpleText || ''
      views = views.replace(/ vistas?/i, '').trim()

      return res.json({
        status: true,
        result: {
          title: r.title?.runs?.[0]?.text || '',
          videoId: r.videoId,
          author: r.ownerText?.runs?.[0]?.text || '',
          url: 'https://youtu.be/' + r.videoId,
          duration: r.lengthText?.simpleText || '0:00',
          views,
          uploaded: formatUploaded(r.publishedTimeText?.simpleText || ''),
          thumbnail: r.thumbnail?.thumbnails?.slice(-1)[0]?.url || ''
        }
      })

    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })
}