const axios = require('axios')

const API_KEY = 'dfcb6d76f2f6a9894gjkege8a4ab232222'
const VALID_FORMATS = ['mp3', '144', '240', '360', '480', '720', '1080']

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:149.0) Gecko/20100101 Firefox/149.0',
  'Accept': '*/*',
  'Accept-Language': 'es-ES,es;q=0.9',
  'Referer': 'https://en.loader.to/',
  'Origin': 'https://en.loader.to',
}

async function downloadYoutube(videoUrl, format = 'mp3') {
  // 1. Iniciar
  const apiUrl = `https://p.savenow.to/api/v2/download?format=${format}&url=${encodeURIComponent(videoUrl)}&apikey=${API_KEY}`
  const { data: init } = await axios.get(apiUrl, { headers: HEADERS, timeout: 20000 })

  if (!init.success) throw new Error(init.message || 'No se pudo iniciar la descarga')

  // 2. Esperar progreso
  let downloadUrl = ''
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 2000))

    const { data: progress } = await axios.get(`${init.progress_url}&_=${Date.now()}`, {
      headers: HEADERS,
      timeout: 15000,
    })

    if (progress.download_url) {
      downloadUrl = progress.download_url
      break
    }
  }

  if (!downloadUrl) throw new Error('Tardó demasiado en procesarse — intenta de nuevo')

  return {
    title: init.title,
    format: init.format || format,
    download: downloadUrl,
  }
}

module.exports = function (app) {

  // GET /download/ytloader?url=...&format=mp3
  app.get('/download/ytloader', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query

      if (!url)
        return res.status(400).json({
          status: false,
          message: 'Falta ?url=',
        })

      if (!VALID_FORMATS.includes(format))
        return res.status(400).json({
          status: false,
          message: `Format inválido. Disponibles: ${VALID_FORMATS.join(', ')}`,
        })

      const result = await downloadYoutube(url, format)

      return res.json({
        status: true,
        title: result.title,
        format: result.format,
        download: result.download,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}