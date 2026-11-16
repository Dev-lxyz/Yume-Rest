module.exports = function (app) {
  const axios  = require('axios')
  const crypto = require('node:crypto')

  const jantung = {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36',
    'Accept-Language': 'id-ID,id;q=0.9',
    'Sec-Ch-Ua': '"Chromium";v="147", "Not.A/Brand";v="8"',
    'Sec-Ch-Ua-Mobile': '?1',
    'Sec-Ch-Ua-Platform': '"Android"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'cross-site',
    'Origin': 'https://ytshortdown.com',
    'Referer': 'https://ytshortdown.com/'
  }

  const bukaRahasia = (b64) => {
    const raw = Buffer.from(String(b64).replace(/\s/g, ''), 'base64')
    if (raw.length < 17) throw new Error('Data enkripsinya kepotong lek, gak bisa didekrip.')
    const decipher = crypto.createDecipheriv(
      'aes-128-cbc',
      Buffer.from('C5D58EF67A7584E4A29F6C35BBC4EB12', 'hex'),
      raw.subarray(0, 16)
    )
    return JSON.parse(Buffer.concat([decipher.update(raw.subarray(16)), decipher.final()]).toString('utf8'))
  }

  app.get('/download/yta', async (req, res) => {
    const url = req.query.url

    if (!url) {
      return res.json({ status: false, message: '❀ Falta el parámetro ?url=' })
    }

    try {
      if (!/(^|\/\/|\.)(youtube\.com|youtu\.be)\//i.test(url)) {
        throw new Error('Eso no es un link de YouTube, pásame un link que sirva.')
      }

      const cdnRes = await axios.get('https://media.savetube.vip/api/random-cdn', {
        headers: { ...jantung, 'Accept': '*/*' },
        timeout: 30000,
        validateStatus: () => true
      })
      const cdn = cdnRes.data?.cdn
      if (!cdn) throw new Error('No se pudo obtener el CDN de savetube, intenta de nuevo en un rato.')

      const infoRes = await axios.post(`https://${cdn}/v2/info`, { url }, {
        headers: { ...jantung, 'Accept': 'application/json, text/plain, */*', 'Content-Type': 'application/json' },
        timeout: 60000,
        validateStatus: () => true
      })
      if (!infoRes.data?.status || !infoRes.data?.data) {
        throw new Error(infoRes.data?.message || 'No se pudo leer la info del video.')
      }

      const meta = bukaRahasia(infoRes.data.data)
      if (!meta?.key) throw new Error('No se encontró la key del video, parece que la estructura de savetube cambió.')

      const videos = [...new Map((meta.video_formats || []).map(v => [v.height, v])).values()]
        .sort((a, b) => b.height - a.height)
      if (!videos.length) {
        throw new Error('No hay formatos de video disponibles. Puede que el video esté privado, eliminado o bloqueado en tu región.')
      }

      const ambilLink = async (downloadType, quality) => {
        const r = await axios.post(`https://${cdn}/download`, { downloadType, quality, key: meta.key }, {
          headers: { ...jantung, 'Accept': 'application/json, text/plain, */*', 'Content-Type': 'application/json' },
          timeout: 120000,
          validateStatus: () => true
        })
        if (!r.data?.status || !r.data?.data?.downloadUrl) {
          throw new Error(r.data?.message || `No se pudo preparar el link ${downloadType} ${quality}.`)
        }
        return r.data.data.downloadUrl
      }

      const audioQuality = String(meta.audio_formats?.[0]?.quality || 128)
      const [audioUrl, ...videoUrls] = await Promise.all([
        ambilLink('audio', audioQuality).catch(() => null),
        ...videos.map(v => ambilLink('video', String(v.height)).catch(() => null))
      ])
      if (!audioUrl && videoUrls.every(v => !v)) {
        throw new Error('Todos los links fallaron en el servidor, intenta más tarde.')
      }

      const formats = videos.map((v, i) => ({
        height: v.height,
        quality: v.quality,
        label: v.label,
        downloadUrl: videoUrls[i]
      }))

      const qPick = req.query.quality ? String(req.query.quality).replace(/p$/i, '') : null
      const pilih =
        (qPick && formats.find(v => String(v.quality) === qPick)) ||
        formats.find(v => v.height === meta.default_selected) ||
        formats.find(v => v.downloadUrl) ||
        formats[0]

      res.json({
        status: true,
        data: {
          id: meta.id,
          url: meta.url,
          title: meta.title,
          titleSlug: meta.titleSlug,
          duration: meta.duration,
          durationLabel: meta.durationLabel,
          thumbnail: meta.thumbnail,
          video: { quality: String(pilih.height), label: pilih.label, downloadUrl: pilih.downloadUrl },
          audio: { quality: audioQuality, label: meta.audio_formats?.[0]?.label || 'MP3', downloadUrl: audioUrl },
          video_formats: formats
        }
      })
    } catch (error) {
      res.json({ status: false, error: error.message })
    }
  })
}