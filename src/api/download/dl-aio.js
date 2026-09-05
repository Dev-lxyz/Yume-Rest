module.exports = function (app) {

  const axios = require('axios')
  const crypto = require('crypto')

  const API_BASE = 'https://zelora-dl.vercel.app'
  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'

  function formatDuration(secs) {
    const h = Math.floor(secs / 3600)
    const m = Math.floor((secs % 3600) / 60)
    const s = secs % 60
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${m}:${String(s).padStart(2, '0')}`
  }

  function formatSize(bytes) {
    if (!bytes) return null
    const units = ['B', 'KB', 'MB', 'GB']
    let i = 0, b = bytes
    while (b >= 1024 && i < 3) { b /= 1024; i++ }
    return `${b.toFixed(1)} ${units[i]}`
  }

  function selectBestFormat(medias, pref = 'best') {
    if (!medias?.length) return null
    const videos = medias.filter(m => m.type !== 'audio' && m.type !== 'image')
    const audios = medias.filter(m => m.type === 'audio' || m.format === 'mp3')
    if (pref === 'audio') return audios[0] || medias[0]
    if (pref === 'worst') return videos[videos.length - 1] || medias[0]
    const hd = videos.find(m => m.quality?.includes('1080') || m.quality?.includes('720') || m.quality?.toLowerCase()?.includes('hd'))
    return hd || videos[0] || medias[0]
  }

  async function fetchVideoInfo(url) {
    const sessionId = crypto.randomUUID()

    const { data } = await axios.post(`${API_BASE}/api`, { url }, {
      timeout: 60000,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Content-Type': 'application/json',
        'Origin': API_BASE,
        'Referer': `${API_BASE}/`,
        'X-Session-Id': sessionId
      }
    })

    if (!data?.success) throw new Error(data?.error || 'Failed to fetch video info')
    return data
  }

  app.get('/download/aio', async (req, res) => {
    try {
      const { url, format } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: 'Falta parametro ?url=',
          platforms: ['TikTok', 'Instagram', 'Facebook', 'YouTube', 'Twitter/X', 'Threads', 'Spotify', 'Apple Music', 'Pinterest', 'BiliBili']
        })
      }

      const pref = format || 'best'
      const info = await fetchVideoInfo(url)
      const d = info.data

      const medias = d?.medias || []
      if (!medias.length) throw new Error('No downloadable formats found')

      const selected = selectBestFormat(medias, pref)

      // construir proxy URL del CDN de zelora
      const proxyUrl = selected
        ? `${API_BASE}/api/proxy?url=${encodeURIComponent(selected.url)}&filename=${encodeURIComponent((d.title || 'video'))}`
        : null

      res.json({
        status: true,
        data: {
          title    : d.title || null,
          platform : d.platform || null,
          creator  : d.creator || null,
          duration : d.duration ? formatDuration(d.duration) : null,
          thumbnail: d.thumbnail || null,
          selected : selected ? {
            quality : selected.quality || null,
            format  : selected.format || null,
            type    : selected.type || null,
            size    : formatSize(selected.size),
            url     : proxyUrl || selected.url
          } : null,
          all: medias.map(m => ({
            quality : m.quality || null,
            format  : m.format || null,
            type    : m.type || null,
            size    : formatSize(m.size),
            url     : `${API_BASE}/api/proxy?url=${encodeURIComponent(m.url)}`
          }))
        }
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}
