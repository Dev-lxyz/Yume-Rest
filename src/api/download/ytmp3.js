module.exports = function (app) {
  const axios = require('axios')
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Referer': 'https://v2.y2jar.cc/'
  }

  function extractVideoId(url) {
    const match = url.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i)
    return match ? match[1] : null
  }

  async function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  async function scrapeYoutubeToMp3(youtubeUrl) {
    const videoId = extractVideoId(youtubeUrl)
    if (!videoId) throw new Error('URL de YouTube no válida')

    // 1. Info del video
    let info = {}
    try {
      const infoRes = await axios.get(`https://v2.y2jar.cc/i/${videoId}`, { headers, timeout: 10000 })
      info = infoRes.data
    } catch (_) {}

    // 2. Conversión con polling (max 12 intentos = ~60s)
    let downloadUrl = null

    for (let i = 0; i < 12; i++) {
      try {
        const res = await axios.get(`https://capi.y2jar.cc/scr/${videoId}?s=5`, { headers, timeout: 15000 })

        if (res.data.downloadUrl) {
          downloadUrl = res.data.downloadUrl
          break
        }

        if (res.data.status) {
          await delay(5000)
        } else {
          break
        }
      } catch (e) {
        if (e.response?.status === 404) throw new Error('Video no encontrado o no convertible')
        await delay(3000)
      }
    }

    if (!downloadUrl) throw new Error('Timeout: no se pudo obtener el link de descarga')

    return {
      title    : info.title || 'Unknown Title',
      author   : info.author || 'Unknown',
      thumbnail: info.thumbnailUrl || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      dl_url : downloadUrl
    }
  }

  app.get('/download/ytmp3', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const result = await scrapeYoutubeToMp3(url)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}
