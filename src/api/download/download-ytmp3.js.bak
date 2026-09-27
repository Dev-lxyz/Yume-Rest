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
  app.get('/download/ytmp3', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query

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