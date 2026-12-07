module.exports = function (app) {
  const API_BASE = 'https://shinobu-uzuki.vercel.app/api/download/v3'

  // ─── Extraer ID de YouTube ───
  function extractYouTubeId(input) {
    if (!input) return null
    const t = input.trim()
    // Si ya es un ID de 11 caracteres
    if (/^[a-zA-Z0-9_-]{11}$/.test(t)) return t
    // Si es una URL de YouTube
    const m = t.match(
      /(?:youtu\.be\/|v\/|embed\/|shorts\/|watch\?(?:.*&)?v=)([a-zA-Z0-9_-]{11})/
    )
    return m ? m[1] : null
  }

  // ─── Endpoint principal ───
  app.get('/dl/ytmp4', async (req, res) => {
    try {
      const { url, id, quality = '360', type = 'video' } = req.query
      const input = url || id

      if (!input) {
        return res.json({ status: false, message: 'Falta ?url= o ?id= (link o ID de YouTube)' })
      }

      const videoId = extractYouTubeId(input)
      if (!videoId) {
        return res.json({ status: false, message: 'No se pudo extraer el ID de YouTube del enlace' })
      }

      // Construir la URL de la API de Shinobu Uzuki
      const ytUrl = `https://www.youtube.com/watch?v=${videoId}`
      const apiUrl = new URL(API_BASE)
      apiUrl.searchParams.set('url', ytUrl)
      apiUrl.searchParams.set('type', type)
      if (quality) apiUrl.searchParams.set('quality', quality)

      // Llamar a la API
      const response = await fetch(apiUrl.toString(), {
        headers: {
          accept: 'application/json',
          'user-agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'
        }
      })

      if (!response.ok) {
        const errText = await response.text()
        return res.json({
          status: false,
          message: `API error (${response.status}): ${errText.slice(0, 200)}`
        })
      }

      const data = await response.json()

      if (!data.success) {
        return res.json({
          status: false,
          message: data.message || 'La API no pudo procesar la descarga'
        })
      }

      // Devolvemos la respuesta completa de la API (incluye download.url, title, channel, availableFormats, etc.)
      return res.json({
        status: true,
        result: data
      })
    } catch (e) {
      return res.json({ status: false, message: e.message })
    }
  })
}