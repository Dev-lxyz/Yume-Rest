const axios = require('axios')

const EPS = 'epsilon.epsiloncloud.org'
const ORIGIN = 'https://convertytmp3.org'

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:152.0) Gecko/20100101 Firefox/152.0',
  'Accept': '*/*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Origin': ORIGIN,
  'Referer': `${ORIGIN}/`,
}

const delay = ms => new Promise(r => setTimeout(r, ms))

function extractId(str) {
  return (/(?:youtu\.be\/|youtube\.com\/(?:embed\/|live\/|shorts\/)|[?&]v=)([a-zA-Z0-9-_]{11})/.exec(str) || [])[1] || null
}

// ─── Helpers ─────────────────────────────────────────────────
async function req(url, extra = {}) {
  const { data, status } = await axios.get(url, {
    headers: { ...HEADERS, ...extra },
    timeout: 20000,
  })
  if (status !== 200) throw new Error(`HTTP ${status} ${url}`)
  return typeof data === 'string' ? JSON.parse(data) : data
}

// ─── Core ─────────────────────────────────────────────────────
async function getDownloadUrl(vid, fmt) {
  let key, geo

  // 1. Auth
  const authRes = await req(`https://${EPS}/api/v1/auth?_=${Date.now()}`)
  if (authRes.error > 0) throw new Error(`auth: ${authRes.error}`)
  geo = authRes.geo
  key = authRes.key

  // 2. Init
  const initRes = await req(`https://${EPS}/api/v1/init?_=${Date.now()}`, {
    Authorization: `Bearer ${key}`,
  })
  if (initRes.error > 0) throw new Error(`init: ${initRes.error}`)

  // 3. Convert
  const result = await convert(initRes.convertURL, vid, fmt, 0, geo)
  return result
}

async function convert(cUrl, vid, fmt, redirected, geo) {
  const r = await req(`${cUrl}&v=${vid}&f=${fmt}&_=${Date.now()}`)
  if (r.error > 0) throw new Error(`convert: ${r.error}`)

  if (redirected === 1) {
    return geo
      ? waitProgress(r.progressURL, r.downloadURL, vid, fmt, r.title)
      : buildResult(r.downloadURL, vid, fmt)
  }

  if (r.redirect === 1) return convert(r.redirectURL, vid, fmt, 1, geo)

  return pollProgress(r.progressURL, r.downloadURL, vid, fmt)
}

async function pollProgress(pUrl, dlUrl, vid, fmt, prev = -1) {
  const r = await req(`${pUrl}&_=${Date.now()}`)
  if (r.error > 0) throw new Error(`progress: ${r.error}`)

  if (r.progress < 3) {
    await delay(3000)
    return pollProgress(pUrl, dlUrl, vid, fmt, r.progress)
  }

  return buildResult(dlUrl, vid, fmt, r.title)
}

async function waitProgress(pUrl, dlUrl, vid, fmt, title) {
  await delay(6000)
  return buildResult(dlUrl, vid, fmt, title)
}

function buildResult(dlUrl, vid, fmt, title = null) {
  return {
    title,
    format: fmt,
    download: `${dlUrl}&v=${vid}&f=${fmt}&r=cli`,
  }
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /download/ytmp?url=https://youtu.be/xxx&format=mp3
  app.get('/download/ytmp', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query

      if (!url)
        return res.status(400).json({ status: false, message: 'Falta ?url=' })

      if (!['mp3', 'mp4'].includes(format))
        return res.status(400).json({ status: false, message: 'Format válido: mp3 | mp4' })

      const vid = extractId(url)
      if (!vid)
        return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })

      const result = await getDownloadUrl(vid, format)

      return res.json({
        status: true,
        videoId: vid,
        title: result.title,
        format: result.format,
        download: result.download,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}