
module.exports = function (app) {
  const BASE_URL = 'https://music.youtube.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

  let cachedContext = null
  let lastContextTime = 0

  async function getInnertubeConfig() {
    const now = Date.now()
    if (cachedContext && now - lastContextTime < 1800000) return cachedContext

    const [musicHtml, visitorData] = await Promise.all([
      fetch(BASE_URL, {
        headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' }
      }).then(async r => {
        if (!r.ok) throw new Error(`YouTube Music HTTP ${r.status}`)
        return r.text()
      }),
      fetch('https://www.youtube.com/sw.js_data')
        .then(r => r.text())
        .then(t => JSON.parse(t.slice(5))[0][2][0][0][13])
        .catch(() => undefined)
    ])

    const clientVersion = musicHtml.match(/"INNERTUBE_CLIENT_VERSION":\s*"([^"]+)"/)?.[1] || '1.20261011.16.00'

    cachedContext = {
      clientVersion,
      visitorData
    }

    lastContextTime = now
    return cachedContext
  }

  function extractVideoId(input) {
    if (!input) return null
    const str = String(input).trim()
    const m = str.match(/(?:youtu\.be\/|music\.youtube\.com\/(?:watch\?v=|watch\?.+&v=)|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=|shorts\/))([a-zA-Z0-9_-]{11})/)
    if (m) return m[1]
    if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str
    return null
  }

  async function getAudioStream(videoIdOrUrl) {
    const videoId = extractVideoId(videoIdOrUrl)
    if (!videoId) throw new Error('URL o VideoId inválido')

    const cfg = await getInnertubeConfig()

    const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'VISIONOS',
            clientVersion: '1.02',
            deviceMake: 'Apple',
            deviceModel: 'RealityDevice17,1',
            osName: 'visionOS',
            osVersion: '26.5.23O471',
            visitorData: cfg.visitorData,
            hl: 'en',
            gl: 'US'
          }
        },
        videoId
      })
    })

    if (!res.ok) throw new Error(`Player HTTP ${res.status}`)

    const data = await res.json()
    if (data.playabilityStatus?.status !== 'OK') {
      throw new Error(data.playabilityStatus?.reason || 'No se pudo reproducir')
    }

    const afs = data.streamingData?.adaptiveFormats || []
    const m4a = afs.find(f => f.itag === 140 && f.url)
    const webm = afs.find(f => f.itag === 251 && f.url)
    const best = m4a || webm || afs.find(f => f.mimeType?.includes('audio') && f.url)

    if (!best) throw new Error('No se encontró stream de audio')

    const url = best.contentLength
      ? `${best.url}&range=0-${Number(best.contentLength) - 1}`
      : best.url

    return {
      videoId,
      url,
      mimeType: best.mimeType?.split(';')[0] || 'audio/mp4',
      format: best.mimeType?.includes('mp4') ? 'm4a (aac)' : 'webm (opus)',
      bitrate: best.bitrate || null,
      audioQuality: best.audioQuality || null,
      contentLength: best.contentLength ? parseInt(best.contentLength, 10) : null
    }
  }

  function formatSize(bytes) {
    if (!bytes) return null
    return bytes < 1048576
      ? `${(bytes / 1024).toFixed(2)} KB`
      : `${(bytes / 1048576).toFixed(2)} MB`
  }

  app.get('/download/ytmusic', async (req, res) => {
    try {
      const input = req.query.url || req.query.id

      if (!input) {
        return res.status(400).json({
          status: false,
          message: 'El parámetro url o id es requerido',
          example: '/download/ytmusic?url=https://youtu.be/VIDEO_ID'
        })
      }

      const audio = await getAudioStream(input)

      return res.json({
        status: true,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        data: {
          videoId: audio.videoId,
          url: `https://youtu.be/${audio.videoId}`,
          download: {
            url: audio.url,
            mimeType: audio.mimeType,
            format: audio.format,
            bitrate: audio.bitrate,
            audioQuality: audio.audioQuality,
            contentLength: audio.contentLength,
            size: formatSize(audio.contentLength)
          }
        }
      })
    } catch (e) {
      return res.status(500).json({
        status: false,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        message: e.message
      })
    }
  })

  app.get('/t', async (req, res) => {
    try {
      const input = req.query.url || req.query.id

      if (!input) {
        return res.status(400).json({
          status: false,
          message: 'El parámetro url o id es requerido'
        })
      }

      const audio = await getAudioStream(input)

      return res.json({
        status: true,
        creator: "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
        data: audio
      })
    } catch (e) {
      return res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })
}
