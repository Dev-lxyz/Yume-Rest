const axios = require("axios")
const cheerio = require("cheerio")
const { CookieJar } = require("tough-cookie")
const { wrapper } = require("axios-cookiejar-support")

module.exports = function (app) {

  const BASE = "https://spowload.cc"

  const jar = new CookieJar()

  const api = wrapper(axios.create({
    jar,
    withCredentials: true,
    maxRedirects: 5,
    validateStatus: () => true,
    headers: {
      "User-Agent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36",
      "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7"
    }
  }))

  function pickCsrf(html) {
    const $ = cheerio.load(html)
    return $('meta[name="csrf-token"]').attr("content") || null
  }

  function pickTrackData(html) {
    const match = html.match(/let\s+urldata\s*=\s*"((?:\\.|[^"\\])*)"/)
    if (!match) return null
    const decoded = JSON.parse(`"${match[1]}"`)
    return JSON.parse(decoded)
  }

  function pickImage(data) {
    return data?.album?.images?.[0]?.url ||
      data?.images?.[0]?.url ||
      data?.tracks?.items?.[0]?.track?.album?.images?.[0]?.url ||
      data?.tracks?.[0]?.album?.images?.[0]?.url ||
      null
  }

  function pickArtists(data) {
    const artists = data?.artists || data?.track?.artists || []
    return artists.map(a => a.name).filter(Boolean).join(", ")
  }

  async function sleep(ms) {
    return new Promise(r => setTimeout(r, ms))
  }

  async function pollTask(taskId) {
    for (let i = 0; i < 10; i++) {

      const res = await api.get(`${BASE}/tasks/${taskId}`, {
        headers: {
          Accept: "application/json",
          Referer: `${BASE}/en2`
        }
      })

      const data = res.data?.data
      const result =
        data?.result?.download_url ||
        data?.download_url ||
        data?.url

      if (result) return result

      if (data?.status === "failed") {
        throw new Error("Conversion failed")
      }

      await sleep(2000)
    }

    throw new Error("Task timeout")
  }

  app.get("/download/spotify/v3", async (req, res) => {

    try {

      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: "Falta ?url="
        })
      }

      // 1. GET home
      const home = await api.get(`${BASE}/en2`, {
        headers: { Referer: BASE }
      })

      const token = pickCsrf(home.data)

      if (!token) {
        return res.status(500).json({
          status: false,
          message: "CSRF token no encontrado"
        })
      }

      // 2. analyze
      const form = new URLSearchParams()
      form.set("_token", token)
      form.set("trackUrl", url)

      const analyzed = await api.post(
        `${BASE}/analyze`,
        form.toString(),
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Origin: BASE,
            Referer: `${BASE}/en2`
          }
        }
      )

      const html = typeof analyzed.data === "string" ? analyzed.data : ""
      const trackData = pickTrackData(html)

      if (!trackData) {
        return res.status(404).json({
          status: false,
          message: "No se pudo analizar track"
        })
      }

      const spotifyUrl = trackData.external_urls?.spotify || url
      const cover = pickImage(trackData)

      // 3. convert
      const converted = await api.post(
        `${BASE}/convert`,
        {
          urls: spotifyUrl,
          cover
        },
        {
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-TOKEN": token,
            Referer: `${BASE}/spotify/${trackData.type || "track"}-${trackData.id}`
          }
        }
      )

      let download = null

      if (converted.data?.url) {
        download = converted.data.url
      } else if (converted.data?.task_id || converted.data?.taskId) {
        download = await pollTask(converted.data.task_id || converted.data.taskId)
      } else if (converted.data?.data?.url) {
        download = converted.data.data.url
      }

      if (!download) {
        return res.status(500).json({
          status: false,
          message: "No se pudo obtener descarga"
        })
      }

      return res.json({
        status: true,
        result: {
          url: download,
          title: trackData.name || null,
          artist: pickArtists(trackData),
          cover,
          spotify: spotifyUrl
        }
      })

    } catch (e) {

      return res.status(500).json({
        status: false,
        message: e.message
      })

    }

  })

}