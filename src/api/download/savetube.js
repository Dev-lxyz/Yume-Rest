const crypto = require('node:crypto')
const axios = require('axios')

module.exports = function (app) {
  const SECRET_KEY = 'C5D58EF67A7584E4A29F6C35BBC4EB12'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Mobile Safari/537.36'
  const TIMEOUT = 15000

  const FALLBACK_CDNS = [
    'cdn300.savetube.vip',
    'cdn302.savetube.vip',
    'cdn303.savetube.vip',
    'cdn308.savetube.vip',
    'cdn309.savetube.vip'
  ]

  function extractId(url) {
    if (!url) return null
    const m = String(url).match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/)
    if (m) return m[1]
    if (/^[a-zA-Z0-9_-]{11}$/.test(String(url).trim())) return String(url).trim()
    return null
  }

  function decrypt(b64) {
    const buf = Buffer.from(b64, 'base64')
    const iv = buf.subarray(0, 16)
    const content = buf.subarray(16)
    const key = Buffer.from(SECRET_KEY, 'hex')
    const d = crypto.createDecipheriv('aes-128-cbc', key, iv)
    return JSON.parse(Buffer.concat([d.update(content), d.final()]).toString())
  }

  async function getCdns() {
    const set = new Set()
    try {
      const r = await axios.get('https://media.savetube.vip/api/random-cdn', {
        headers: { 'user-agent': UA },
        timeout: 8000
      })
      if (r.data?.cdn) set.add(r.data.cdn)
    } catch {}
    for (const c of FALLBACK_CDNS) set.add(c)
    return [...set]
  }

  async function fetchInfo(videoId) {
    const videoUrls = [
      `https://www.youtube.com/watch?v=${videoId}`,
      `https://youtu.be/${videoId}`
    ]
    const versions = ['', '3.6', '3.5', '3.4'] // '' = sin versión (lo que hace el JS real)
    const cdns = await getCdns()
    const attempts = []

    for (const cdn of cdns) {
      for (const version of versions) {
        const endpoint = version
          ? `https://${cdn}/v2/info?v=${version}`
          : `https://${cdn}/v2/info`

        for (const videoUrl of videoUrls) {
          try {
            const r = await axios.post(endpoint, { url: videoUrl }, {
              headers: {
                'user-agent': UA,
                'content-type': 'application/json',
                referer: 'https://save-tube.com/'
              },
              timeout: TIMEOUT,
              validateStatus: () => true
            })

            const preview = JSON.stringify(r.data).slice(0, 120)
            const hasEncrypted = r.status === 200 && typeof r.data?.data === 'string'

            if (hasEncrypted) {
              try {
                const info = decrypt(r.data.data)
                if (info.key) {
                  return { cdn, version: version || 'default', info, attempts }
                }
                attempts.push({ cdn, version: version || 'default', url: 'normalized', status: r.status, note: 'decrypt OK pero sin key', info_preview: JSON.stringify(info).slice(0, 200) })
              } catch (e) {
                attempts.push({ cdn, version: version || 'default', url: 'normalized', status: r.status, note: 'decrypt falló', error: e.message })
              }
            } else {
              attempts.push({ cdn, version: version || 'default', url: 'normalized', status: r.status, preview })
            }
          } catch (e) {
            attempts.push({ cdn, version: version || 'default', url: 'normalized', error: e.message })
          }
        }
      }
    }

    const err = new Error(`SaveTube rechazó el video ${videoId} en TODAS las combinaciones`)
    err.videoId = videoId
    err.attempts = attempts
    throw err
  }

  async function fetchDownload(cdn, { type, quality, key }) {
    const r = await axios.post(`https://${cdn}/download`, {
      downloadType: type,
      quality,
      key
    }, {
      headers: {
        'user-agent': UA,
        'content-type': 'application/json',
        referer: 'https://save-tube.com/'
      },
      timeout: TIMEOUT,
      validateStatus: () => true
    })

    if (!r.data?.data?.downloadUrl) {
      throw new Error(`Download falló. Body: ${JSON.stringify(r.data).slice(0, 300)}`)
    }
    return r.data.data.downloadUrl
  }

  // ⬇️ /dl/savetube?url=...&format=mp3|720|1080
  app.get('/dl/savetube', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const videoId = extractId(url)
      if (!videoId) return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })

      const { cdn, version, info } = await fetchInfo(videoId)

      const fmt = String(format).toLowerCase().replace('p', '')
      const isAudio = ['mp3', 'audio', '128'].includes(fmt)

      let type, quality
      if (isAudio) {
        type = 'audio'
        quality = '128'
        const arr = info.audio_formats || []
        if (arr.length) {
          const match = arr.find(f => String(f.quality) === '128' || f.quality == 128)
          quality = String(match?.quality || arr[0].quality || 128)
        }
      } else {
        type = 'video'
        const target = fmt === '4k' ? 1080 : (Number(fmt) || 720)
        const arr = info.video_formats || []
        const nums = arr.map(f => Number(f.quality)).filter(n => !isNaN(n)).sort((a, b) => b - a)
        quality = String(nums.find(n => n <= target) || nums[0] || target)
      }

      const dl = await fetchDownload(cdn, { type, quality, key: info.key })

      return res.json({
        status: true,
        data: {
          title: info.title || null,
          thumbnail: info.thumbnail || null,
          duration: info.duration || null,
          quality,
          type,
          format: type === 'audio' ? 'mp3' : `mp4 ${quality}p`,
          dl,
          _debug: { cdn, version }
        }
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message,
        videoId: err.videoId || null,
        attempts: err.attempts || null
      })
    }
  })

  // 🩺 Debug: prueba combinaciones y devuelve todo el detalle
  app.get('/dl/savetube/debug', async (req, res) => {
    try {
      const { url } = req.query
      const videoId = extractId(url || '')
      if (!videoId) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const { cdn, version, info, attempts } = await fetchInfo(videoId)
      return res.json({
        status: true,
        data: {
          worked: { cdn, version },
          info_keys: Object.keys(info),
          has_key: !!info.key,
          audio_formats: (info.audio_formats || []).map(f => f.quality),
          video_formats: (info.video_formats || []).map(f => f.quality),
          attempts
        }
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message,
        videoId: err.videoId,
        attempts: err.attempts
      })
    }
  })
}