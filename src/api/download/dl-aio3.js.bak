module.exports = function (app) {

  const axios = require('axios')

  const cdn = () => Math.floor(Math.random() * 11) + 51

  const headers = {
    accept: '*/*',
    origin: 'https://ytshorts.savetube.me',
    referer: 'https://ytshorts.savetube.me/',
    'user-agent': 'Postify/1.0.0',
  }

  const audioQualities = { 1: '32', 2: '64', 3: '128', 4: '192' }
  const videoQualities = { 1: '144', 2: '240', 3: '360', 4: '480', 5: '720', 6: '1080', 7: '1440', 8: '2160' }

  async function getInfo(url) {
    const c = cdn()
    const { data } = await axios.get(`https://cdn${c}.savetube.su/info?url=${encodeURIComponent(url)}`, {
      headers: { ...headers, authority: `cdn${c}.savetube.su` },
      timeout: 20000
    })
    return data.data
  }

  async function download(key, type, quality) {
    const c = cdn()
    const { data } = await axios.get(`https://cdn${c}.savetube.su/download/${type}/${quality}/C5D58EF67A7584E4A29F6C35BBC4EB12`, {
      headers,
      timeout: 30000
    })
    return data
  }

  async function savetube(url, type = 'audio', qualityKey = 3) {
    const info = await getInfo(url)
    const { key, duration, durationLabel, fromCache, id, thumbnail, title, titleSlug, url: videoUrl, thumbnail_formats } = info

    const quality = type === 'audio' ? audioQualities[qualityKey] : videoQualities[qualityKey]
    if (!quality) throw new Error('Quality invalida')

    const dl = await download(key, type, quality)

    return {
      title,
      titleSlug,
      id,
      thumbnail,
      thumbnail_formats,
      duration,
      durationLabel,
      fromCache,
      videoUrl,
      type,
      quality: quality + (type === 'audio' ? 'kbps' : 'p'),
      download: dl.data.downloadUrl
    }
  }

  app.get('/download/savetube2', async (req, res) => {
    try {
      const { url, type, quality } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: 'Falta parametro ?url=',
          qualities: {
            audio: audioQualities,
            video: videoQualities
          }
        })
      }

      const t = (type || 'audio').toLowerCase()

      if (!['audio', 'video'].includes(t)) {
        return res.json({
          status: false,
          error: "Type invalido, usa 'audio' o 'video'"
        })
      }

      const qKey = parseInt(quality) || 3
      const result = await savetube(url, t, qKey)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

  // calidades disponibles
  app.get('/download/savetube/qualities', (req, res) => {
    res.json({
      status: true,
      data: {
        audio: audioQualities,
        video: videoQualities
      }
    })
  })

}
