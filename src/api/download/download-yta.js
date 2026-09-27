/*
 * Created by : febry.is-a.dev
 * GitHub     : vandebry10-star
 * Date       : 13-07-2026
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  const toptu = async (youtubeUrl) => {
    const videoId = youtubeUrl.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/)?.[1]
    if (!videoId) throw new Error('Invalid YouTube URL')

    // 1. Metadata desde toptu.pl
    let item
    try {
      const metaRes = await axios.get(`https://toptu.pl/check?q=${videoId}`, {
        timeout: 15000,
        headers: {
          'User-Agent': UA,
          'Accept': 'application/json, text/plain, */*',
          'Referer': `https://toptu.pl/`,
          'Origin': 'https://toptu.pl'
        }
      })
      const metaData = metaRes.data
      if (!metaData?.items?.length) throw new Error('No result')
      item = metaData.items[0]
    } catch (e) {
      throw new Error('toptu.pl fallo: ' + (e.response?.status || e.message))
    }

    /*
     * Created by : febry.is-a.dev
     * * Do not remove the watermark.
     */

    // 2. Link de descarga desde y2jar.cc
    let downloadUrl = null
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 2000))
      try {
        const dlRes = await axios.get(`https://capi.y2jar.cc/scr/${videoId}?s=5`, {
          timeout: 15000,
          headers: {
            'User-Agent': UA,
            'Accept': 'application/json, text/plain, */*',
            'Referer': 'https://v2.y2jar.cc/',
            'Origin': 'https://v2.y2jar.cc'
          }
        })
        const dlData = dlRes.data
        if (dlData.downloadUrl) { downloadUrl = dlData.downloadUrl; break }
        if (dlData.message) throw new Error(dlData.message)
      } catch (e) {
        // si es 404 -> cortar, si es timeout/red -> seguir intentando
        if (e.response?.status === 404) throw new Error('Video no encontrado')
        if (e.message && !/timeout|ECONN|ENOTFOUND|socket/i.test(e.message)) {
          // mensaje del server
          if (e.message !== 'Conversion timed out') continue
        }
      }
    }
    if (!downloadUrl) throw new Error('Conversion timed out')

    return {
      title: item.title,
      channel: item.channel,
      videoId: item.id,
      thumbnail: item.thumbnail,
      download: downloadUrl
    }
  }

  app.get('/download/yta', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const result = await toptu(url)

      res.json({ status: true, data: result })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}