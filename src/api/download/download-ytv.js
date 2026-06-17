module.exports = function (app) {

  const hdrs = {
    'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36',
    'Accept': 'application/json, text/plain, */*',
    'Referer': 'https://yt2mp3.gs/',
    'Origin': 'https://yt2mp3.gs',
  }

  function extractId(input) {
    const m = String(input || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([a-zA-Z0-9_-]{11})/)
    if (m) return m[1]
    if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input
    return null
  }

  async function ytmp3(videoId, format = 'mp4') {
    const ts = () => Date.now()

    const authRes = await fetch(`https://epsilon.epsiloncloud.org/api/v1/auth?_=${ts()}`, { headers: { ...hdrs } })
    const authText = await authRes.text()
    const { key } = JSON.parse(authText)

    const initRes = await fetch(`https://epsilon.epsiloncloud.org/api/v1/init?_=${ts()}`, {
      headers: { ...hdrs, Authorization: `Bearer ${key}` }
    })
    const initText = await initRes.text()
    const { convertURL } = JSON.parse(initText)

    let result
    let url = `${convertURL}&v=${videoId}&f=${format}&_=${ts()}`
    let hops = 0

    while (true) {
      if (hops++ > 30) throw new Error('Demasiados redirects en el polling')

      const res = await fetch(url, { headers: { ...hdrs } })
      const text = await res.text()
      result = JSON.parse(text)
      if (!result.redirect) break
      url = result.redirectURL
    }

    return { result_url: result.downloadURL, title: result.title }
  }

  app.get('/download/ytmp4', async (req, res) => {
    try {
      const { url, id, format } = req.query

      const videoId = id || extractId(url)

      if (!videoId) {
        return res.json({
          status: false,
          error: "Falta parametro ?url= o ?id= (id de video de YouTube valido)"
        })
      }

      const result = await ytmp3(videoId, format || 'mp4')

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
