const axios = require('axios')

class YTDown {
  constructor() {
    this.api = 'https://app.ytdown.to/proxy.php'
    this.headers = {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'Accept': '*/*',
      'X-Requested-With': 'XMLHttpRequest',
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36',
      'Referer': 'https://app.ytdown.to/id29/',
    }
  }

  async request(url) {
    const { data } = await axios.post(
      this.api,
      new URLSearchParams({ url }).toString(),
      { headers: this.headers, timeout: 30000 }
    )
    return typeof data === 'object' ? data : JSON.parse(data)
  }

  async parse(url) {
    const raw = await this.request(url)
    const api = raw?.api || {}
    const mediaItems = Array.isArray(api.mediaItems) ? api.mediaItems : []

    const mp4 = mediaItems
      .filter(x => x.type === 'Video')
      .map(v => ({
        type: 'mp4',
        quality: v.mediaQuality || null,
        resolution: v.mediaRes || null,
        size: v.mediaFileSize || null,
        duration: v.mediaDuration || null,
        ext: v.mediaExtension || 'MP4',
        thumbnail: v.mediaThumbnail || null,
        download: v.mediaPreviewUrl || null,
        worker: v.mediaUrl || null,
      }))

    const mp3 = mediaItems
      .filter(x => x.type === 'Audio' && (x.mediaExtension === 'MP3' || x.mediaTask === 'render'))
      .map(v => ({
        type: 'mp3',
        quality: v.mediaQuality || null,
        size: v.mediaFileSize || null,
        duration: v.mediaDuration || null,
        ext: v.mediaExtension || 'MP3',
        thumbnail: v.mediaThumbnail || null,
        download: v.mediaPreviewUrl || null,
        worker: v.mediaUrl || null,
      }))

    return {
      title: api.title || null,
      id: api.id || null,
      description: api.description || null,
      channel: api.userInfo?.name || null,
      channelUsername: api.userInfo?.username || null,
      channelAvatar: api.userInfo?.userAvatar || null,
      duration: mediaItems?.[0]?.mediaDuration || null,
      thumbnail: api.imagePreviewUrl || null,
      views: api.mediaStats?.viewsCount || null,
      download: { mp4, mp3 },
    }
  }
}

const ytdown = new YTDown()

module.exports = function (app) {

  // GET /download/ytdown?url=https://youtu.be/xxx
  app.get('/download/ytdown', async (req, res) => {
    try {
      const { url } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const result = await ytdown.parse(url)

      return res.json({ status: true, result })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}