const axios = require('axios')

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:152.0) Gecko/20100101 Firefox/152.0',
  'Accept': '*/*',
  'Accept-Language': 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
  'Origin': 'https://mp3yt.is',
  'Referer': 'https://mp3yt.is/',
}

const FORMATS = ['mp3', 'mp4', 'm4a', 'webm']

// ─── Core ─────────────────────────────────────────────────────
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
    `link=${encodeURIComponent(url)}&format=${format}&audioBitrate=320&videoQuality=480&vCodec=h264`,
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
    thumbnail: info.thumbnail || null,
    format,
    quality: "480p",
    filename: convert.filename || null,
    dl: convert.url,
  }
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /download/cnvcx?url=https://youtu.be/xxx&format=mp3
  app.get('/download/ytvideo', async (req, res) => {
    try {
      const { url, format = 'mp4' } = req.query

      if (!url)
        return res.status(400).json({
          status: false,
          message: 'Falta el parametro ?url=',
          formats: FORMATS,
        })

      if (!FORMATS.includes(format))
        return res.status(400).json({
          status: false,
          message: `Format inválido. Disponibles: ${FORMATS.join(', ')}`,
        })

      const result = await cnvcx(url, format)

      return res.json({ status: true, data: { ...result } })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}