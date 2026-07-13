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
    return data // devuelvo todo para ver la estructura real
  }

  async function download(key, type, quality) {
    const c = cdn()
    const { data } = await axios.get(`https://cdn${c}.savetube.su/download/${type}/${quality}/${key}`, {
      headers,
      timeout: 30000
    })
    return data
  }

  async function savetube(url, type = 'audio', qualityKey = 3) {
    const raw = await getInfo(url)

    // intentar sacar la data de distintas estructuras posibles
    const info = raw?.data || raw?.result || raw

    if (!info?.key) {
      throw new Error(`Estructura inesperada del API. Raw: ${JSON.stringify(raw).slice(0, 500)}`)
    }

    const { key, duration, durationLabel, fromCache, id, thumbnail, title, titleSlug, url: videoUrl, thumbnail_formats } = info

    const quality = type === 'audio' ? audioQualities[qualityKey] : videoQualities[qualityKey]
    if (!quality) throw new Error('Quality invalida')

    const dl = await download(key, type, quality)

    // intentar sacar downloadUrl de distintas estructuras
    const downloadUrl = dl?.data?.downloadUrl || dl?.downloadUrl || dl?.link || dl?.url || null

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
      download: downloadUrl
    }
  }

  app.get('/download/savetube2', async (req, res) => {
    try {
      const { url, type, quality } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: 'Falta parametro ?url=',
          qualities: { audio: audioQualities, video: videoQualities }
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

      res.json({ status: true, data: result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // endpoint debug: muestra el raw del API
  app.get('/download/savetube2/debug', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta ?url=' })

      const raw = await getInfo(url)
      res.json({ status: true, raw })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  app.get('/download/savetube/qualities', (req, res) => {
    res.json({ status: true, data: { audio: audioQualities, video: videoQualities } })
  })

}
