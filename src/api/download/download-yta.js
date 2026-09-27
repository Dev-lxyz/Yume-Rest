module.exports = function (app) {
  const axios = require('axios')

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  }

  app.get('/download/ytaudio', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({ 
          status: false, 
          message: '🍡 Falta el parámetro ?url=' 
        })
      }

      const hostUrl = `${req.protocol}://${req.get('host')}`
      const cnvResponse = await axios.get(`${hostUrl}/download/cnvmp3.php`, {
        params: { url },
        headers: HEADERS
      })

      const cnvData = cnvResponse.data?.data
      if (!cnvData || !cnvData.download) {
        return res.status(500).json({ 
          status: false, 
          message: 'No se pudo procesar la descarga desde cnvmp3.php' 
        })
      }

      const dlResponse = await axios.get(`${hostUrl}/dl/cnvmp3`, {
        params: { url: cnvData.download },
        headers: HEADERS
      })

      const dlData = dlResponse.data?.data
      if (!dlData || !dlData.dl) {
        return res.status(500).json({ 
          status: false, 
          message: 'No se pudo obtener el enlace final de descarga' 
        })
      }

      return res.json({
        status: true,
        date: {
          title: cnvData.title || 'Sin título',
          quality: cnvData.quality || 'Desconocida',
          sizemb: dlData.size ? `${dlData.size} MB` : 'Desconocido',
          dl: dlData.dl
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
