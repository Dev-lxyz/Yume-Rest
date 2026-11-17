module.exports = function (app) {
  const axios = require('axios')

  const ASAL = 'https://ytdownloader.tech'

  const jantung = {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36',
    'Accept': '*/*',
    'Accept-Language': 'id-ID,id;q=0.9',
    'Sec-Ch-Ua': '"Chromium";v="147", "Not.A/Brand";v="8"',
    'Sec-Ch-Ua-Mobile': '?1',
    'Sec-Ch-Ua-Platform': '"Android"',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'same-origin',
    'Origin': ASAL,
    'Referer': ASAL + '/'
  }

  const tidur  = ms => new Promise(r => setTimeout(r, ms))
  const ukuran = b  => !b ? null : b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : (b / 1e6).toFixed(1) + ' MB'
  const waktu  = s  => !s ? null : Math.floor(s / 60) + '.' + String(s % 60).padStart(2, '0') + ' min'

  app.get('/download/youtube/v2', async (req, res) => {
    const { url, quality, bitrate } = req.query

    if (!url) {
      return res.json({ status: false, message: '❀ Falta el parámetro ?url=' })
    }

    try {
      if (!/(^|\/\/|\.)(youtube\.com|youtu\.be)\//i.test(url)) {
        throw new Error('Eso no es un link de YouTube, pásame un link que sirva.')
      }

      let meta = null
      for (let coba = 0; coba < 3 && !meta; coba++) {
        if (coba) await tidur(coba === 1 ? 2500 : 5000)
        const r = await axios.post(ASAL + '/api/resolve', { url }, {
          headers: { ...jantung, 'Content-Type': 'application/json' },
          timeout: 60000, validateStatus: () => true
        })
        if (r.status === 200 && r.data?.videoId) meta = r.data
        else if (r.status !== 503) throw new Error(r.data?.error || 'El servidor rechazó el resolve (' + r.status + ').')
      }
      if (!meta) throw new Error('El servidor está ocupado / no configurado, intenta de nuevo en un rato.')

      const views = meta.prepared?.views || {}
      const ttl   = meta.prepared?.ttlMs || 600000

      const siapin = async (prepKey, body, maxPoll) => {
        const v = views[prepKey]
        if (v && v.job && (v.url || v.saveUrl || v.token)) return v

        const start = await axios.post(ASAL + '/api/prepare', body, {
          headers: { ...jantung, 'Content-Type': 'application/json' },
          timeout: 60000, validateStatus: () => true
        })
        if (!start.data?.job) return null
        if (start.data.status === 'ready') return start.data

        for (let i = 0; i < maxPoll; i++) {
          await tidur(3000)
          const poll = await axios.get(ASAL + '/api/prepare?job=' + encodeURIComponent(start.data.job), {
            headers: jantung, timeout: 30000, validateStatus: () => true
          })
          if (poll.status === 429) continue
          if (poll.status === 404) return null
          if (poll.data?.status === 'ready') return poll.data
        }
        return null
      }

      const linkDari = v => v?.url || (v?.saveUrl ? ASAL + v.saveUrl : null)

      const videos  = (meta.video || []).slice().sort((a, b) => b.height - a.height)
      const formats = []
      for (const f of videos) {
        const v = await siapin('video:' + f.height, { videoId: meta.videoId, formatId: f.formatId, media: 'video' }, 10)
        formats.push({
          height: f.height,
          quality: f.formatId,
          label: f.height + 'p',
          size_bytes: f.sizeBytes || null,
          size_label: ukuran(f.sizeBytes),
          downloadUrl: linkDari(v)
        })
      }

      const m4aView   = meta.m4a ? await siapin('m4a:'   + meta.m4a.formatId, { videoId: meta.videoId, formatId: meta.m4a.formatId, media: 'm4a' }, 16) : null
      const audioView = meta.mp3 ? await siapin('audio:' + meta.mp3.formatId, { videoId: meta.videoId, formatId: meta.mp3.formatId, media: 'audio', title: meta.title, artist: meta.channel }, 16) : null

      const br = ['128', '192', '320'].includes(String(bitrate)) ? String(bitrate) : '128'
      const mp3Url = audioView?.token
        ? ASAL + '/api/mp3?token=' + encodeURIComponent(audioView.token) + '&bitrate=' + br
        : null

      const qPick = quality ? String(quality).replace(/p$/i, '') : null
      const pilih = (qPick && formats.find(f => String(f.height) === qPick)) || formats.find(f => f.downloadUrl) || formats[0]

      if (!pilih?.downloadUrl && !mp3Url && !m4aView?.url) {
        throw new Error('Todos los formatos fallaron en el servidor, intenta más tarde.')
      }

      res.json({
        status: true,
        data: {
          id: meta.videoId,
          url,
          title: meta.title,
          channel: meta.channel,
          duration: meta.durationSeconds,
          durationLabel: waktu(meta.durationSeconds),
          thumbnail: 'https://i.ytimg.com/vi/' + meta.videoId + '/maxresdefault.jpg',
          video: pilih
            ? {
                quality: pilih.quality,
                label: pilih.label,
                size_bytes: pilih.size_bytes,
                size_label: pilih.size_label,
                downloadUrl: pilih.downloadUrl
              }
            : null,
          audio: {
            mp3: { bitrate_kbps: Number(br), downloadUrl: mp3Url },
            m4a: { bitrate_kbps: meta.m4a?.bitrateKbps || 128, downloadUrl: linkDari(m4aView) }
          },
          video_formats: formats,
          ttl_ms: ttl
        }
      })
    } catch (error) {
      res.json({ status: false, error: error.message })
    }
  })
}