/*const axios = require('axios')

module.exports = function (app) {

  function convertid(url) {
    const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|embed|watch|shorts)\/|.*[?&]v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
    const match = url.match(regex)
    return match ? match[1] : null
  }

  async function resolveid(input) {
    const direct = convertid(input)
    if (direct) return direct

    const { data } = await axios.get(
      `https://test.flvto.online/search/?q=${encodeURIComponent(input)}`,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 10)',
          origin: 'https://v5.ytmp4.is',
          referer: 'https://v5.ytmp4.is/'
        },
        timeout: 10000
      }
    )

    if (!data.items || !data.items.length)
      throw new Error('No results found')

    return data.items[0].id
  }

  async function ytmp4is(input, format = 'mp4') {
    const youtube_id = await resolveid(input)
    if (!youtube_id) throw new Error('Invalid yt url or query')

    const { data } = await axios.post(
      'https://ht.flvto.online/converter',
      { id: youtube_id, fileType: format },
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Linux; Android 10)',
          'Content-Type': 'application/json',
          origin: 'https://ht.flvto.online',
          referer: `https://ht.flvto.online/button?url=https://www.youtube.com/watch?v=${youtube_id}&fileType=${format}`
        },
        timeout: 15000
      }
    )

    if (format === 'mp3') {
      return {
        title: data.title,
        type: 'mp3',
        filesize: data.filesize,
        duration: data.duration,
        download: data.link
      }
    }

    if (format === 'mp4') {
      if (!Array.isArray(data.formats) || !data.formats.length)
        throw new Error('No formats found')

      const sorted = data.formats.sort((a, b) => b.height - a.height)
      const selected =
        sorted.find(v => v.qualityLabel === '720p') ||
        sorted[0]

      return {
        title: data.title,
        type: 'mp4',
        quality: selected.qualityLabel,
        download: selected.url
      }
    }
  }

  // 🎬 Endpoint
  app.get('/download/ytaudio', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query
      if (!url)
        return res.status(400).json({
          status: false,
          error: 'URL o texto requerido'
        })

      if (!['mp3', 'mp4'].includes(format))
        return res.status(400).json({
          status: false,
          error: 'Formato inválido (mp3/mp4)'
        })

      const result = await ytmp4is(url, format)

      res.json({
        status: true,
        result
      })

    } catch (err) {
      res.status(500).json({
        status: false,
        error: err.message
      })
    }
  })

}*/

module.exports = function (app) {

  const BASE = "https://a.ymcdn.org/api/v1"
  const rand = () => Math.random()

  const BASE_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
    "Referer": "https://id.ytmp3.mobi/",
    "Origin": "https://id.ytmp3.mobi",
    "Accept": "*/*",
    "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
    "Cache-Control": "no-cache",
    "Pragma": "no-cache",
  }

  function extractVideoId(input) {
    const patterns = [
      /(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{11})/,
      /^([A-Za-z0-9_-]{11})$/,
    ]
    for (const p of patterns) {
      const m = input.match(p)
      if (m) return m[1]
    }
    throw new Error("Invalid YouTube URL or video ID: " + input)
  }

  function extractCookie(res, existing = "") {
    const setCookie = res.headers.get("set-cookie")
    if (!setCookie) return existing
    const newCookie = setCookie.split(";")[0]
    if (!existing) return newCookie
    const key = newCookie.split("=")[0]
    const parts = existing.split("; ").filter(p => !p.startsWith(key + "="))
    parts.push(newCookie)
    return parts.join("; ")
  }

  async function init() {
    const res = await fetch(`${BASE}/init?p=y&23=1llum1n471&_=${rand()}`, { headers: BASE_HEADERS })
    const cookie = extractCookie(res)
    const data = await res.json()
    if (data.error !== 0) throw new Error("Init failed: " + JSON.stringify(data))
    return { convertURL: data.convertURL, cookie }
  }

  async function convert(convertURL, videoId, format, cookie) {
    const res = await fetch(`${convertURL}&v=${videoId}&f=${format}&_=${rand()}`, {
      headers: { ...BASE_HEADERS, ...(cookie ? { Cookie: cookie } : {}) },
    })
    const data = await res.json()
    if (data.error !== 0) throw new Error("Convert failed: " + JSON.stringify(data))
    return data
  }

  async function ytmp3(youtubeUrl, format = "mp3") {
    const videoId = extractVideoId(youtubeUrl)
    const { convertURL, cookie } = await init()
    const { title, downloadURL, hash } = await convert(convertURL, videoId, format, cookie)
    return { title, downloadURL, format, videoId, hash }
  }

  app.get('/download/ytaudio', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: "Falta parametro ?url="
        })
      }

      if (!['mp3', 'mp4'].includes(format)) {
        return res.json({
          status: false,
          error: "Format invalido, usa 'mp3' o 'mp4'"
        })
      }

      const result = await ytmp3(url, format)

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        error: err.message
      })
    }
  })

}
