
import axios from "axios"

export default function (app) {
  const BASE = "https://www.pornhub.com"
  const WM = `${BASE}/webmasters`

  const client = axios.create({
    timeout: 15000,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
      'Accept': 'application/json, text/html, */*'
    }
  })

  let last = 0

  async function waitRate() {
    const elapsed = Date.now() - last
    if (elapsed < 500) {
      await new Promise(r => setTimeout(r, 500 - elapsed))
    }
    last = Date.now()
  }

  async function getVideo(id, quality) {
    const infoRes = await client.get(`${WM}/video_by_id`, {
      params: { id }
    }).catch(() => ({ data: {} }))

    const videoInfo = infoRes.data.video || {}

    await waitRate()

    const htmlRes = await client.get(`${BASE}/view_video.php`, {
      params: { viewkey: id }
    })

    const fvMatch = htmlRes.data.match(
      /var\s+flashvars_\d+\s*=\s*(\{.*?\})\s*;/s
    )

    if (!fvMatch) {
      throw new Error("No se encontró flashvars, video eliminado o privado")
    }

    const flashvars = JSON.parse(fvMatch[1])
    let downloads = []
    let getMediaUrl = null

    for (const md of flashvars.mediaDefinitions || []) {
      if (md.videoUrl && md.videoUrl.includes("/video/get_media")) {
        getMediaUrl = md.videoUrl
        break
      }
    }

    if (getMediaUrl) {
      try {
        await waitRate()

        const mediaRes = await client.get(
          getMediaUrl.startsWith('http') ? getMediaUrl : BASE + getMediaUrl
        )

        const list = Array.isArray(mediaRes.data)
          ? mediaRes.data
          : [mediaRes.data]

        for (const item of list) {
          if (item.videoUrl && item.format !== "hls") {
            downloads.push({
              quality: String(item.quality || "mp4"),
              url: item.videoUrl,
              format: "mp4"
            })
          }
        }
      } catch (_) {}
    }

    downloads.sort(
      (a, b) => (parseInt(b.quality) || 0) - (parseInt(a.quality) || 0)
    )

    const selected =
      downloads.find(d => d.quality === String(quality)) ||
      downloads.find(d => d.format === "mp4")

    if (!selected) {
      throw new Error("No se encontró un enlace MP4 disponible")
    }

    return {
      videoInfo,
      flashvars,
      selected,
      downloads,
      title: videoInfo.title || flashvars.video_title || id
    }
  }

  app.get('/nsfw/search/pornhub', async (req, res) => {
    try {
      const {
        q,
        query,
        page = 1,
        ordering = "newest",
        period = "alltime",
        thumbsize = "small"
      } = req.query

      const searchQuery = q || query

      if (!searchQuery) {
        return res.json({
          status: false,
          message: "Falta el parámetro ?q="
        })
      }

      await waitRate()

      const { data } = await client.get(`${WM}/search`, {
        params: {
          search: searchQuery,
          page,
          ordering,
          period,
          thumbsize
        }
      })

      res.json({
        status: true,
        total: data.videos?.length || 0,
        data: data.videos || [],
        raw: data
      })
    } catch (e) {
      res.json({
        status: false,
        message: e.message
      })
    }
  })

  app.get('/nsfw/download/pornhub', async (req, res) => {
    try {
      let { id, url, quality = "720" } = req.query

      if (!id && url) {
        const m = url.match(/viewkey=([a-z0-9]+)/i)
        id = m ? m[1] : url
      }

      if (!id) {
        return res.status(400).json({
          status: false,
          message: "Falta el parámetro ?id= o ?url="
        })
      }

      await waitRate()

      const { selected, title } = await getVideo(id, quality)

      const headers = {}

      if (req.headers.range) {
        headers.Range = req.headers.range
      }

      const video = await axios.get(selected.url, {
        responseType: 'stream',
        timeout: 0,
        headers: {
          'User-Agent': client.defaults.headers['User-Agent'],
          ...headers
        },
        maxRedirects: 10,
        validateStatus: status => status >= 200 && status < 400
      })

      res.status(video.status === 206 ? 206 : 200)

      res.set({
        'Content-Type': 'video/mp4',
        'Accept-Ranges': 'bytes',
        'Content-Disposition': `inline; filename="${id}.mp4"`,
        'Cache-Control': 'no-cache'
      })

      if (video.headers['content-length']) {
        res.set('Content-Length', video.headers['content-length'])
      }

      if (video.headers['content-range']) {
        res.set('Content-Range', video.headers['content-range'])
      }

      video.data.on('error', () => {
        if (!res.headersSent) {
          res.status(502).end()
        } else {
          res.destroy()
        }
      })

      req.on('close', () => {
        if (!res.writableEnded) video.data.destroy()
      })

      video.data.pipe(res)

    } catch (e) {
      if (!res.headersSent) {
        res.status(500).json({
          status: false,
          message: e.message
        })
      } else {
        res.destroy()
      }
    }
  })
}
