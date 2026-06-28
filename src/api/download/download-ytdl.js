
module.exports = function (app) {
  const axios = require('axios')
  const { createApiKeyMiddleware } = require('./../../lib/apikey.js')
  const cache = new Map()

  class YTDown {
    constructor() {
      this.api = "https://app.ytdown.to/proxy.php";
      this.headers = {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        Accept: "*/*",
        "X-Requested-With": "XMLHttpRequest",
        "User-Agent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Mobile Safari/537.36",
        Referer: "https://app.ytdown.to/id29/",
      };
    }

    async request(url) {
      const { data } = await axios.post(
        this.api,
        new URLSearchParams({ url }).toString(),
        { headers: this.headers, timeout: 20000 }
      );
      return typeof data === "object" ? data : JSON.parse(data);
    }

    async parse(url) {
      const raw = await this.request(url);
      const api = raw?.api || {};
      
      if (api?.status === 'ERROR') {
        throw new Error(api.message || 'Error en el scraper de YTDown');
      }

      const mediaItems = Array.isArray(api.mediaItems) ? api.mediaItems : [];
      const mp4 = [];

      for (const v of mediaItems.filter((x) => x.type === "Video")) {
        mp4.push({
          type: "mp4",
          quality: v.mediaQuality || null,
          resolution: v.mediaRes || null,
          size: v.mediaFileSize || null,
          duration: v.mediaDuration || null,
          ext: v.mediaExtension || "MP4",
          thumbnail: v.mediaThumbnail || null,
          mp4Download: v.mediaPreviewUrl || null,
          worker: v.mediaUrl || null,
        });
      }

      const mp3 = [];
      for (const v of mediaItems.filter((x) => x.type === "Audio" && (
        x.mediaExtension === "MP3" || x.mediaTask === "render"
      ))) {
        mp3.push({
          type: "mp3",
          quality: v.mediaQuality || null,
          size: v.mediaFileSize || null,
          duration: v.mediaDuration || null,
          ext: v.mediaExtension || "MP3",
          thumbnail: v.mediaThumbnail || null,
          mp3Download: v.mediaPreviewUrl || null,
          worker: v.mediaUrl || null,
        });
      }

      return {
        title: api.title || null,
        id: api.id || null,
        videoId: api.id || null,
        description: api.description || null,
        channel: api.userInfo?.name || null,
        channelUsername: api.userInfo?.username || null,
        channelAvatar: api.userInfo?.userAvatar || null,
        duration: mediaItems?.[0]?.mediaDuration || null,
        thumbnail: api.imagePreviewUrl || null,
        views: api.mediaStats?.viewsCount || null,
        uploadBy: api.userInfo?.name || null,
        download: {
          mp4,
          mp3,
        },
      };
    }
  }

  app.get('/download/ytdl/v2', createApiKeyMiddleware(), async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: "Missing parameter 'url'"
        })
      }

      if (!/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(url)) {
        return res.status(400).json({
          status: false,
          message: 'Invalid YouTube URL'
        })
      }

      // Verificamos si ya tenemos guardado este resultado completo en la caché
      if (cache.has(url)) {
        return res.json({
          status: true,
          fromCache: true,
          result: cache.get(url)
        })
      }

      const scraper = new YTDown()
      const result = await scraper.parse(url)

      // Guardamos en caché por 30 minutos para ahorrar peticiones
      cache.set(url, result)
      setTimeout(() => {
        cache.delete(url)
      }, 1000 * 60 * 30)

      res.json({
        status: true,
        result
      })

    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })
}
