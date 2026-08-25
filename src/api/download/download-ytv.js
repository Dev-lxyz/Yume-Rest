/*module.exports = function (app) {

  const axios = require('axios')
  const CONFIG = {
    audio: { ext: ["mp3", "m4a", "wav", "opus", "flac"], q: ["best", "320k", "128k"] },
    video: { ext: ["mp4"], q: ["144p", "240p", "360p", "480p", "720p", "1080p"] }
  }

  const headers = {
    accept: "application/json",
    "content-type": "application/json",
    "user-agent": "Mozilla/5.0 (Android)",
    referer: "https://ytmp3.gg/"
  }

  const poll = async (statusUrl) => {
    try {
      const { data } = await axios.get(statusUrl, { headers })
      if (data.status === "completed") return data
      if (data.status === "failed") throw new Error(data.message || "Conversion failed")

      await new Promise(r => setTimeout(r, 2000))
      return poll(statusUrl)
    } catch (err) {
      throw new Error(`Polling failed: ${err.message}`)
    }
  }

  async function convertYouTube(url, format = "mp3", quality = "128k") {
    try {
      const type = Object.keys(CONFIG).find(k => CONFIG[k].ext.includes(format))
      if (!type) throw new Error(`Unsupported format: ${format}`)

      const allowedQualities = CONFIG[type].q
      if (!allowedQualities.includes(quality)) {
        throw new Error(`Invalid quality for ${type}. Choose: ${allowedQualities.join(", ")}`)
      }

      // Get basic metadata via oEmbed (reliable & fast)
      const { data: meta } = await axios.get("https://www.youtube.com/oembed", {
        params: { url, format: "json" }
      })

      const payload = {
        url,
        os: "android",
        output: {
          type,
          format,
          ...(type === "video" && { quality })
        },
        ...(type === "audio" && { audio: { bitrate: quality } })
      }

      // Try hub → fallback to api subdomain
      let downloadInit
      try {
        downloadInit = await axios.post("https://hub.ytconvert.org/api/download", payload, { headers })
      } catch {
        downloadInit = await axios.post("https://api.ytconvert.org/api/download", payload, { headers })
      }

      const { data: initData } = downloadInit
      if (!initData?.statusUrl) {
        throw new Error("No status URL received from converter")
      }

      const result = await poll(initData.statusUrl)

      return {
        title: meta.title,
        author: meta.author_name,
        duration: meta.duration || result.duration || "Unknown",
        thumbnail: meta.thumbnail_url || null,
        downloadUrl: result.downloadUrl,
        format,
        quality,
        filename: `${meta.title.replace(/[^\w\s-]/gi, '')}.${format}`
      }
    } catch (err) {
      return {
        status: false,
        message: err.message || "Failed to retrieve file"
      }
    }
  }

  async function ytmp3(url) {
    if (!url) return { status: false, message: "YouTube URL is required" }

    const result = await convertYouTube(url, "mp3", "128k")
    if (result.status === false) return result

    return {
      status: true,
      title: result.title,
      channel: result.author,
      duration: result.duration,
      thumbnail: result.thumbnail,
      downloadUrl: result.downloadUrl,
      filename: result.filename,
      quality: "128kbps"
    }
  }

  async function ytmp4(url, quality = "720p") {
    if (!url) return { status: false, message: "YouTube URL is required" }

    const result = await convertYouTube(url, "mp4", quality)
    if (result.status === false) return result

    return {
      status: true,
      data: {
        title: result.title,
        channel: result.author,
        duration: result.duration,
        thumbnail: result.thumbnail,
        dl: result.downloadUrl,
        quality_list: {
          [quality]: {
            resolution: quality,
            size: "Unknown",
            url: result.downloadUrl
          }
        },
        filename: result.filename
      }
    }
  }

  app.get('/download/ytmp3-v2', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: "Falta parametro ?url=" })
      }

      const result = await ytmp3(url)
      res.json(result)

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

  app.get('/download/ytmp4', async (req, res) => {
    try {
      const { url, quality } = req.query

      if (!url) {
        return res.json({ status: false, message: "Falta parametro ?url=" })
      }

      const result = await ytmp4(url, quality || "720p")
      res.json(result)

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}*/

const axios = require('axios')

module.exports = function (app) {

  const EPS = "epsilon.epsiloncloud.org"
  const ORIGIN = "https://convertytmp3.org"

  const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:152.0) Gecko/20100101 Firefox/152.0",
    "Accept": "*/*",
    "Accept-Language": "en-US,en;q=0.9",
    "Origin": ORIGIN,
    "Referer": `${ORIGIN}/`,
  }

  const delay = (ms) => new Promise(r => setTimeout(r, ms))

  function extractId(str) {
    return (/(?:youtu\.be\/|youtube\.com\/(?:embed\/|live\/|shorts\/)|[?&]v=)([a-zA-Z0-9-_]{11})/.exec(str) || [])[1] || null
  }

  async function req(url, extra = {}) {
    const res = await fetch(url, { headers: { ...HEADERS, ...extra } })
    const text = await res.text()
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return JSON.parse(text)
  }

  async function pollProgress(pUrl, dlUrl, prev = -1) {
    const r = await req(`${pUrl}&_=${Date.now()}`)
    if (r.error > 0) throw new Error(`progress: ${r.error}`)
    if (r.progress < 3) {
      await delay(3000)
      return pollProgress(pUrl, dlUrl, r.progress)
    }
    return { title: r.title, downloadURL: dlUrl }
  }

  async function convert(cUrl, vid, fmt, redirected, geo) {
    const r = await req(`${cUrl}&v=${encodeURIComponent(`https://www.youtube.com/watch?v=${vid}`)}&f=${fmt}&_=${Date.now()}`)
    if (r.error > 0) throw new Error(`convert: ${r.error}`)

    if (redirected === 1) {
      if (geo) {
        await delay(6000) // waitProgress equivalent
        return { title: r.title, downloadURL: r.downloadURL }
      }
      return pollProgress(r.progressURL, r.downloadURL)
    }

    if (r.redirect === 1) return convert(r.redirectURL, vid, fmt, 1, geo)
    return pollProgress(r.progressURL, r.downloadURL)
  }

  async function process(vid, fmt) {
    // Auth
    const auth = await req(`https://${EPS}/api/v1/auth?_=${Date.now()}`)
    if (auth.error > 0) throw new Error(`auth: ${auth.error}`)
    const { geo, key } = auth

    // Init
    const init = await req(`https://${EPS}/api/v1/init?_=${Date.now()}`, {
      Authorization: `Bearer ${key}`
    })
    if (init.error > 0) throw new Error(`init: ${init.error}`)

    // Convert + poll
    const result = await convert(init.convertURL, vid, fmt, 0, geo)

    return {
      title: result.title || null,
      downloadURL: `${result.downloadURL}&v=${vid}&f=${fmt}&r=api`,
      format: fmt,
    }
  }

  // GET /download/convertyt?url=...&format=mp3
  app.get('/download/ytmp4', async (req, res) => {
    try {
      const { url, format = 'mp4' } = req.query

      if (!url)
        return res.json({ status: false, message: 'Falta parametro ?url=' })

      if (!['mp3', 'mp4'].includes(format))
        return res.json({ status: false, error: 'Formato inválido, usa mp3 o mp4' })

      const vid = extractId(url)
      if (!vid)
        return res.json({ status: false, message: 'URL de YouTube inválida' })

      const result = await process(vid, format)

      res.json({
        status: true,
        data: {
          title: result.title,
          format: result.format,
          dl: result.downloadURL,
        }
      })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}