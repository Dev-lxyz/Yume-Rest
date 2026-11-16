module.exports = function (app) {
  const BASE_URL        = 'https://www.youtubedownloader.com.in'
  const RESOLVE_ENDPOINT = `${BASE_URL}/api.php?action=resolve`

  const DEFAULT_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Referer': `${BASE_URL}/youtube-video-downloader/`,
    'Origin': BASE_URL,
    'Accept': 'application/json, text/plain, */*'
  }

  async function resolveMode(url, mode = 'video') {
    const fd = new FormData()
    fd.append('url', url)
    fd.append('mode', mode)

    const res = await fetch(RESOLVE_ENDPOINT, {
      method: 'POST',
      headers: DEFAULT_HEADERS,
      body: fd
    })

    if (!res.ok) {
      throw new Error(`Upstream returned HTTP ${res.status}: ${res.statusText}`)
    }

    const json = await res.json()
    if (!json || !json.ok) {
      throw new Error(json?.error || `Failed to resolve ${mode} streams.`)
    }

    return json
  }

  async function scrapeYouTube(url, options = {}) {
    if (!url || typeof url !== 'string') {
      throw new Error('A valid YouTube URL must be supplied.')
    }

    const targetUrl    = url.trim()
    const selectedMode = options.mode || 'all'

    let rawData = []

    if (selectedMode === 'all') {
      const results = await Promise.allSettled([
        resolveMode(targetUrl, 'video'),
        resolveMode(targetUrl, 'mp3')
      ])

      for (const r of results) {
        if (r.status === 'fulfilled') rawData.push(r.value)
      }

      if (rawData.length === 0) {
        const firstError = results.find(r => r.status === 'rejected')?.reason
        throw firstError || new Error('Could not resolve any media streams for this link.')
      }
    } else {
      const data = await resolveMode(targetUrl, selectedMode)
      rawData.push(data)
    }

    const primary = rawData[0]
    const seenIds = new Set()
    const formats = []

    for (const block of rawData) {
      if (Array.isArray(block.files)) {
        for (const file of block.files) {
          const uniqueKey = `${file.type}_${file.id}_${file.quality}_${file.name}`
          if (!seenIds.has(uniqueKey)) {
            seenIds.add(uniqueKey)
            formats.push({
              id: file.id,
              name: file.name,
              type: file.type || file.kind,
              kind: file.kind_label || file.kind,
              tier: file.tier || 'normal',
              quality: file.quality || 'Standard',
              sizeLabel: file.size_label || (file.size ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : 'N/A'),
              downloadUrl: file.download
            })
          }
        }
      }
    }

    return {
      success: true,
      videoId: primary.video_id || '',
      title: primary.title || '',
      thumbnail: primary.thumb || '',
      engine: primary.engine || '',
      cached: Boolean(primary.cached),
      formats
    }
  }

  app.get('/download/yta', async (req, res) => {
    const { url, mode } = req.query

    if (!url) {
      return res.json({ status: false, message: '❀ Falta el parámetro ?url=' })
    }

    const validModes = ['all', 'video', 'mp3', 'shorts']
    const selectedMode = mode && validModes.includes(mode) ? mode : 'all'

    if (mode && !validModes.includes(mode)) {
      return res.json({ status: false, message: `mode debe ser: ${validModes.join(' | ')}` })
    }

    try {
      const data = await scrapeYouTube(url, { mode: selectedMode })

      const videos = data.formats.filter(f => f.type === 'video')
      const audios = data.formats.filter(f => f.type === 'audio')

      res.json({
        status: true,
        data: {
          videoId: data.videoId,
          title: data.title,
          thumbnail: data.thumbnail,
          engine: data.engine,
          cached: data.cached,
          formats: {
            video: videos,
            audio: audios,
            all: data.formats
          }
        }
      })
    } catch (error) {
      res.json({ status: false, error: error.message })
    }
  })
}