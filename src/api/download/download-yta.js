module.exports = function (app) {
  const RE_YT_ID = /(?:youtube\.com\/(?:shorts\/|[^\/\n\s]+\/\S+\/|(?:v|e(?:mbed)?)\/|\S*?[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/

  const HDR_YT = {
    'accept': 'application/json, text/plain, */*',
    'accept-language': 'es-ES,es;q=0.9',
    'content-type': 'application/json',
    'origin': 'https://y2meta.pro',
    'referer': 'https://y2meta.pro/',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'
  }

  const extractYouTubeId = (text) => {
    const m = String(text || '').match(RE_YT_ID)
    return m ? m[1] : null
  }

  const delay = (ms) => new Promise(r => setTimeout(r, ms))

  // ─── Resolver un job de conversión (polling) ───
  async function resolveJob(jobId, format) {
    const maxTries = 20
    const interval = 3000

    for (let i = 0; i < maxTries; i++) {
      const url = `https://embed.dlsrv.online/api/v3/progress?job=${jobId}`
      const res = await fetch(url, { headers: HDR_YT })
      if (!res.ok) throw new Error(`Progress HTTP ${res.status}`)
      const data = await res.json()

      // Estados posibles: processing, ok, success, fail
      if (data.status === 'ok' || data.status === 'success') {
        return {
          downloadUrl: data.link || data.url || data.download,
          title: data.title || null,
          duration: data.duration || null,
          filesize: data.filesize || null,
          format,
          raw: data
        }
      }
      if (data.status === 'fail') {
        throw new Error(data.msg || 'La conversión falló en el servidor')
      }
      await delay(interval)
    }
    throw new Error('Tiempo de espera agotado para la conversión')
  }

  // ─── Iniciar descarga ───
  async function getY2meta(videoId, format = 'mp3', quality = null) {
    const id = extractYouTubeId(videoId) || videoId
    if (!id || id.length !== 11) throw new Error('ID de YouTube inválido')

    // 1. Intentar el endpoint v3 (job asíncrono)
    const bodyV3 = JSON.stringify({
      videoId: id,
      format: format,            // 'mp3' o 'mp4'
      quality: quality || (format === 'mp3' ? '128' : '360')
    })

    let res = await fetch('https://embed.dlsrv.online/api/v3/download', {
      method: 'POST',
      headers: HDR_YT,
      body: bodyV3
    })

    if (res.ok) {
      const data = await res.json()
      // Si devuelve un job, esperamos
      if (data.job) {
        return await resolveJob(data.job, format)
      }
      // Si devuelve la URL directa
      if (data.link || data.url) {
        return {
          downloadUrl: data.link || data.url,
          title: data.title || null,
          duration: data.duration || null,
          filesize: data.filesize || null,
          format,
          raw: data
        }
      }
    }

    // 2. Fallback: endpoints v1 (/api/download/mp3 o /api/download/mp4)
    //    Este es el que usa yt1s.com.co y suele ser síncrono.
    const apiV1 = format === 'mp3'
      ? 'https://embed.dlsrv.online/api/download/mp3'
      : 'https://embed.dlsrv.online/api/download/mp4'

    const bodyV1 = JSON.stringify({
      videoId: id,
      quality: quality || (format === 'mp3' ? '128' : '360')
    })

    const resV1 = await fetch(apiV1, {
      method: 'POST',
      headers: HDR_YT,
      body: bodyV1
    })

    if (!resV1.ok) {
      throw new Error(`API de descarga respondió ${resV1.status}`)
    }

    const html = await resV1.text()
    // El HTML de respuesta suele traer: href='https://...';
    const match = html.match(/href='(.+?)';/) || html.match(/href="(.+?)"/)
    if (!match) {
      throw new Error('No se pudo extraer la URL de descarga de la respuesta')
    }

    return {
      downloadUrl: match[1],
      title: null,
      duration: null,
      filesize: null,
      format,
      raw: { html }
    }
  }

  // ─── Endpoint ───
  app.get('/download/yta', async (req, res) => {
    try {
      const { url, id, format = 'mp3', quality } = req.query
      const input = url || id

      if (!input) {
        return res.json({ status: false, message: 'Falta ?url= o ?id= (link o ID de YouTube)' })
      }

      const videoId = extractYouTubeId(input)
      if (!videoId) {
        return res.json({ status: false, message: 'No se pudo extraer el ID de YouTube del enlace' })
      }

      // Validar formato
      const fmt = String(format).toLowerCase()
      if (!['mp3', 'mp4'].includes(fmt)) {
        return res.json({ status: false, message: 'Formato inválido. Usa mp3 o mp4' })
      }

      const result = await getY2meta(videoId, fmt, quality)

      return res.json({
        status: true,
        result: {
          videoId,
          title: result.title,
          duration: result.duration,
          filesize: result.filesize,
          format: result.format,
          quality: quality || (fmt === 'mp3' ? '128' : '360'),
          download: {
            url: result.downloadUrl
          },
          source: `https://www.youtube.com/watch?v=${videoId}`
        }
      })
    } catch (e) {
      return res.json({ status: false, message: e.message })
    }
  })
}