module.exports = function (app) {

  const axios = require('axios')

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:152.0) Gecko/20100101 Firefox/152.0',
    'Accept': '*/*',
    'Accept-Language': 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
    'Origin': 'https://mp3yt.is',
    'Referer': 'https://mp3yt.is/',
  }

  const FORMATS = ['mp3', 'mp4', 'm4a', 'webm']

  const instance = axios.create({
    timeout: 6000,
    headers: {
      'User-Agent': 'Mozilla/5.0',
      'Accept-Language': 'es-PE,es;q=0.9'
    }
  })

  async function cnvcx(url, format = 'mp3') {
    // 1. Key
    const { data: keyData } = await axios.get('https://cnv.cx/v2/sanity/key', {
      headers: HEADERS,
      timeout: 10000,
    })

    if (!keyData?.key) throw new Error('No se pudo obtener la key')

    // 2. Info del video
    const { data: info } = await axios.post(
      'https://cnv.cx/v2/getVideoInfo',
      `link=${encodeURIComponent(url)}`,
      {
        headers: { ...HEADERS, 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 15000,
      }
    )

    if (!info?.title) throw new Error('No se pudo obtener info del video')

    // 3. Convertir
    const { data: convert } = await axios.post(
      'https://cnv.cx/v2/converter',
      `link=${encodeURIComponent(url)}&format=${format}&audioBitrate=320&videoQuality=720&vCodec=h264`,
      {
        headers: {
          ...HEADERS,
          'Content-Type': 'application/x-www-form-urlencoded',
          'key': keyData.key,
        },
        timeout: 30000,
      }
    )

    if (convert.status !== 'tunnel' || !convert.url)
      throw new Error(convert.message || convert.error || 'Conversión fallida')

    return {
      title: info.title || null,
      channel: info.channelTitle || null,
      duration: info.videoTime || null,
      description: info.description || null,
      views: info.viewCount || null,
      likes: info.likeCount || null,
      published: info.publishedAt || null,
      thumbnail: info.thumbnail || null,
      format,
      filename: convert.filename || null,
      download: convert.url,
    }
  }

  async function searchYouTube(q) {
    const { data: html } = await instance.get(
      'https://www.youtube.com/results',
      { params: { search_query: q } }
    )

    const match = html.match(/var ytInitialData = (.*?);<\/script>/)
    if (!match) throw new Error('No se pudo obtener data de YouTube')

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
    return {
      videoId  : r.videoId,
      url      : 'https://youtu.be/' + r.videoId,
      title    : r.title?.runs?.[0]?.text || '',
      author   : r.ownerText?.runs?.[0]?.text || '',
      duration : r.lengthText?.simpleText || '0:00',
      views    : (r.viewCountText?.simpleText || '').replace(/ views?/i, '').trim(),
      uploaded : r.publishedTimeText?.simpleText || '',
      thumbnail: r.thumbnail?.thumbnails?.slice(-1)[0]?.url || '',
    }
  }

  async function uploadToCdn(fileUrl, filename) {
    const { data } = await axios.post('https://cdn.adoolab.xyz/api/upload-url', {
      url: fileUrl,
      expiration: '5m',
      customName: filename.replace(/\.[^.]+$/, '')
    }, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 60000
    })

    if (!data?.url) throw new Error('CDN no devolvio URL')
    return data
  }

  app.get('/api/play/youtube', async (req, res) => {
    try {
      const { q, format = 'mp3', proxy = 'false' } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          message: "Falta el parámetro 'q'",
          formats: FORMATS
        })
      }

      if (!FORMATS.includes(format)) {
        return res.status(400).json({
          status: false,
          message: `Format inválido. Disponibles: ${FORMATS.join(', ')}`
        })
      }

      const useProxy = proxy === 'true'

      // buscar en YouTube si no es una URL directa
      let videoUrl = q
      let searchMeta = null

      if (!q.includes('youtu')) {
        searchMeta = await searchYouTube(q)
        videoUrl = searchMeta.url
      }

      // convertir con cnv.cx
      const result = await cnvcx(videoUrl, format)

      let cdnInfo = null

      if (useProxy) {
        const cdn = await uploadToCdn(result.download, result.filename || `download.${format}`)
        cdnInfo = {
          url       : cdn.url,
          filename  : cdn.name || result.filename,
          size      : cdn.size ? `${(cdn.size / 1048576).toFixed(2)} MB` : null,
          expiration: cdn.expiration || '5m'
        }
      }

      return res.json({
        status: true,
        result: {
          title      : result.title || searchMeta?.title,
          channel    : result.channel || searchMeta?.author,
          duration   : result.duration || searchMeta?.duration,
          description: result.description,
          views      : result.views || searchMeta?.views,
          likes      : result.likes,
          published  : result.published || searchMeta?.uploaded,
          thumbnail  : result.thumbnail || searchMeta?.thumbnail,
          url        : videoUrl,
          format,
          filename   : result.filename,
          download   : {
            url  : result.download,
            proxy: useProxy,
            ...(cdnInfo && { cdn: cdnInfo })
          }
        }
      })

    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })

}
