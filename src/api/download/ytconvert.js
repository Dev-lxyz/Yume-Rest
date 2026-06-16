module.exports = function (app) {
  const BASE = 'https://ytdl.y2mp3.co/api'

  const HEADERS = {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36',
    'Referer': 'https://ytconvert.org/'
  }

  const VIDEO_QUALITIES = [
    '360p',
    '480p',
    '720p',
    '1080p',
    '1440p',
    '2160p'
  ]

  const AUDIO_QUALITIES = [
    '128',
    '192',
    '256',
    '320'
  ]

  async function getInfo(url) {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
    )

    if (!res.ok) {
      throw new Error(`oEmbed ${res.status}`)
    }

    const data = await res.json()

    return {
      title: data.title,
      author: data.author_name,
      thumbnail: data.thumbnail_url
    }
  }

  async function createJob(url, type, format, quality) {
    const res = await fetch(
      `${BASE}/v2/download`,
      {
        method: 'POST',
        headers: HEADERS,
        body: JSON.stringify({
          url,
          output: {
            type,
            format,
            quality
          }
        })
      }
    )

    if (!res.ok) {
      throw new Error(`Submit ${res.status}`)
    }

    const data = await res.json()

    if (!data.statusUrl) {
      throw new Error('No statusUrl')
    }

    return data
  }

  async function waitDownload(statusUrl) {
    const timeout = Date.now() + 120000

    while (Date.now() < timeout) {
      const res = await fetch(statusUrl, {
        headers: HEADERS
      })

      if (!res.ok) {
        throw new Error(`Poll ${res.status}`)
      }

      const data = await res.json()

      if (data.status === 'completed') {
        return data
      }

      if (
        data.status === 'failed' ||
        data.status === 'error'
      ) {
        throw new Error(`Job ${data.status}`)
      }

      await new Promise(resolve =>
        setTimeout(resolve, 3000)
      )
    }

    throw new Error('Timeout')
  }

  async function ytConvert(url, format = 'mp4', quality) {
    const isAudio = format === 'mp3'

    const type = isAudio
      ? 'audio'
      : 'video'

    const defaultQuality = isAudio
      ? '320'
      : '2160p'

    const selectedQuality =
      quality || defaultQuality

    const [info, job] = await Promise.all([
      getInfo(url),
      createJob(
        url,
        type,
        format,
        selectedQuality
      )
    ])

    const result =
      await waitDownload(job.statusUrl)

    return {
      title: info.title,
      author: info.author,
      thumbnail: info.thumbnail,

      format,

      requestedQuality:
        selectedQuality,

      selectedQuality:
        job.selectedQuality ||
        result.selectedQuality,

      duration:
        result.duration || null,

      download:
        result.downloadUrl,

      qualityChanged:
        job.qualityChanged || false,

      qualityChangeReason:
        job.qualityChangeReason || null
    }
  }

  app.get('/download/ytconvert', async (req, res) => {
    try {
      const {
        url,
        format = 'mp4',
        quality
      } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: 'Falta parametro ?url='
        })
      }

      if (
        !['mp4', 'mp3']
          .includes(format)
      ) {
        return res.json({
          status: false,
          error:
            'Format válido: mp4 | mp3'
        })
      }

      if (
        format === 'mp4' &&
        quality &&
        !VIDEO_QUALITIES.includes(quality)
      ) {
        return res.json({
          status: false,
          error:
            'Calidades MP4: 360p, 480p, 720p, 1080p, 1440p, 2160p'
        })
      }

      if (
        format === 'mp3' &&
        quality &&
        !AUDIO_QUALITIES.includes(quality)
      ) {
        return res.json({
          status: false,
          error:
            'Calidades MP3: 128, 192, 256, 320'
        })
      }

      const result =
        await ytConvert(
          url,
          format,
          quality
        )

      res.json({
        status: true,
        data: result
      })

    } catch (err) {

      res.json({
        status: false,
        error:
          err.message
      })

    }
  })

}