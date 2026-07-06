const crypto = require('crypto')
const axios = require('axios')

module.exports = function (app) {

  const CONFIG = {
    API_URL: 'https://ytb.rip/api/convert',
    CONFIG_TS: 1771534846328,
    HASH_SECRET: 'c7d6fe8b7a87fd4129f36353253e4696b7ca4768d84a5cf5a3432775758ad5d2',
    HEADERS: {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36',
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'id,en-US;q=0.9,en;q=0.8',
      'Origin': 'https://ytb.rip',
      'Referer': 'https://ytb.rip/',
    }
  }

  function generatePayload(url) {
    const ts = Date.now()
    const hash = crypto.createHash('sha256').update(url + ts + CONFIG.HASH_SECRET).digest('hex')
    return {
      sf_url: url,
      ts: String(ts),
      _ts: String(CONFIG.CONFIG_TS),
      _tsc: '0',
      _s: hash
    }
  }

  async function resolveConverter(convUrl) {
    const res = await axios.get(convUrl + '&popup=true', {
      headers: { ...CONFIG.HEADERS }
    })
    const task = res.data?.task
    if (task?.status === 'finished' && task?.downloadUrl) return task.downloadUrl

    const res2 = await axios.get(convUrl, {
      headers: { ...CONFIG.HEADERS },
      maxRedirects: 0,
      validateStatus: s => s < 400,
    })
    const loc = res2.headers?.location || ''
    const taskId = loc.match(/[?&]t=([^&]+)/)?.[1]

    if (taskId) {
      const sseRes = await axios.get(`https://du.sf-converter.com/tasks/${taskId}`, {
        headers: { 'Accept': 'text/event-stream', ...CONFIG.HEADERS },
        responseType: 'stream',
      })
      for await (const chunk of sseRes.data) {
        for (const line of new TextDecoder().decode(chunk).split('\n')) {
          if (line.startsWith('data: ')) {
            const evt = JSON.parse(line.slice(6))
            if (evt.status === 'finished' && evt.downloadUrl) return evt.downloadUrl
          }
        }
      }
    }

    if (loc.startsWith('http')) return loc
    throw new Error('No se pudo obtener el download URL del converter')
  }

  async function fetchData(videoUrl) {
    const payload = generatePayload(videoUrl)
    const res = await axios.post(CONFIG.API_URL, new URLSearchParams(payload).toString(), {
      headers: { ...CONFIG.HEADERS, 'Content-Type': 'application/x-www-form-urlencoded' }
    })
    if (!res.data || !res.data.url) throw new Error('No se pudo obtener datos del video')
    return res.data
  }

  // GET /download/ytbrip/available?url=...
  app.get('/download/ytbrip/available', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const data = await fetchData(url)

      const qualities = data.url
        .filter(u => u.downloadable || u.isConverterUI || u.audio)
        .sort((a, b) => (b.qualityNumber || +b.subname || 0) - (a.qualityNumber || +a.subname || 0))
        .map(q => ({
          label: `${q.name} ${q.subname}`.trim(),
          quality: q.subname,
          type: q.isConverterUI ? 'converter' : q.audio ? 'audio' : 'direct',
          ext: q.audio ? (q.ext || q.type?.split(' ')[0] || 'm4a') : 'mp4',
          filesize: q.contentLength || q.filesize || null,
        }))

      res.json({
        status: true,
        id: data.id,
        title: data.meta?.title || null,
        source: data.meta?.source || null,
        duration: data.meta?.duration || null,
        thumbnail: data.thumb || null,
        qualities,
      })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // GET /download/ytbrip?url=...&quality=720
  app.get('/download/ytaudio', async (req, res) => {
    try {
      const { url, quality = 'mp3' } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })
      if (!quality) return res.json({ status: false, error: 'Falta parametro ?quality= (ej: 720, 480, mp3)' })

      const data = await fetchData(url)

      const match = data.url
        .filter(u => u.downloadable || u.isConverterUI || u.audio)
        .find(u => u.subname === String(quality) || u.quality === String(quality))

      if (!match) return res.json({ status: false, error: `Calidad "${quality}" no disponible` })

      const type = match.isConverterUI ? 'converter' : match.audio ? 'audio' : 'direct'
      let downloadUrl = match.url
      if (type === 'converter') downloadUrl = await resolveConverter(downloadUrl)

      const ext = match.audio ? (match.ext || match.type?.split(' ')[0] || 'm4a') : 'mp4'

      res.json({
        status: true,
        id: data.id,
        title: data.meta?.title || null,
        duration: data.meta?.duration || null,
        thumbnail: data.thumb || null,
        quality: match.subname,
        type,
        ext,
        filesize: match.contentLength || match.filesize || null,
        download_url: downloadUrl,
      })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}