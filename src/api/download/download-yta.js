module.exports = function (app) {
  const hdrs = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36",
    "Accept": "application/json, text/plain, */*",
    "Referer": "https://yt2mp3.gs/",
    "Origin": "https://yt2mp3.gs"
  }

  function extractVideoId(url = "") {
    const match = url.match(
      /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
    )

    return match ? match[1] : null
  }

  async function ytmp3(videoId, format = "mp3") {
    const ts = () => Date.now()

    const authRes = await fetch(
      `https://epsilon.epsiloncloud.org/api/v1/auth?_=${ts()}`,
      {
        headers: hdrs
      }
    )

    const { key } = await authRes.json()
    const initRes = await fetch(
      `https://epsilon.epsiloncloud.org/api/v1/init?_=${ts()}`,
      {
        headers: {
          ...hdrs,
          Authorization: `Bearer ${key}`
        }
      }
    )

    const { convertURL } = await initRes.json()

    let result
    let url = `${convertURL}&v=${videoId}&f=${format}&_=${ts()}`

    while (true) {
      const res = await fetch(url, {
        headers: hdrs
      })

      result = await res.json()

      if (!result.redirect) break

      url = result.redirectURL
    }

    return {
      title: result.title,
      download: result.downloadURL
    }
  }

  app.get("/download/ytmp3", async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: "Falta parametro ?url="
        })
      }

      const videoId = extractVideoId(url)

      if (!videoId) {
        return res.status(400).json({
          status: false,
          message: "URL de YouTube inválida"
        })
      }

      const result = await ytmp3(videoId)

      return res.json({
        status: true,
        data: {
          title: result.title,
          videoId,
          dl: result.download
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