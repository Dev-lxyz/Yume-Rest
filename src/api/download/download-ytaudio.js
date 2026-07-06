module.exports = function (app) {

  const ENDPOINT = 'etacloud.org'

  const HEADERS = {
    "User-Agent": "Mozilla/5.0 (Linux; Android 16; Infinix X6837 Build/BP2A.250605.031.A2) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.7778.217 Mobile Safari/537.36",
    "Accept": "*/*",
    "Origin": "https://y2mate.cc",
    "Referer": "https://y2mate.cc/",
    "X-Requested-With": "com.xbrowser.play",
    "Sec-Fetch-Site": "cross-site",
    "Sec-Fetch-Mode": "cors"
  }

  const getTs = () => Date.now()
  const appendParam = (url, params) => url.includes('?') ? `${url}&${params}` : `${url}?${params}`

  async function safeFetch(url, options = {}) {
    options.headers = { ...HEADERS, ...options.headers }
    const res = await fetch(url, options)
    const text = await res.text()
    try {
      return JSON.parse(text)
    } catch {
      throw new Error(`Bloqueado por el servidor. HTTP ${res.status}: ${text.substring(0, 100)}`)
    }
  }

  async function executeConvert(url, videoId, format) {
    const baseUrl = url.includes('&v=') ? url.split('&v=')[0] : url
    const fetchUrl = appendParam(baseUrl, `v=${videoId}&f=${format}&_=${getTs()}`)
    const data = await safeFetch(fetchUrl)
    if (data.error > 0) throw new Error(`Error de conversión. Código: ${data.error}`)
    if (data.redirect === 1) return executeConvert(data.redirectURL, videoId, format)
    return data
  }

  async function ytmp3(youtubeUrl, format = 'mp3') {
    const match = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|live\/|shorts\/)|[?&]v=)([a-zA-Z0-9-_]{11})/.exec(youtubeUrl)
    if (!match) throw new Error('URL de YouTube inválida')

    const videoId = match[1]

    // Auth
    const authData = await safeFetch(`https://eta.${ENDPOINT}/api/v1/auth?_=${getTs()}`)
    if (authData.error > 0) throw new Error('Autorización fallida')

    // Init
    const initData = await safeFetch(`https://eta.${ENDPOINT}/api/v1/init?_=${getTs()}`, {
      headers: { 'Authorization': `Bearer ${authData.key}` }
    })
    if (initData.error > 0) throw new Error('Inicialización fallida')

    // Convert
    const convertData = await executeConvert(initData.convertURL, videoId, format)
    let finalData = convertData

    // Poll progress
    let retries = 0
    while (finalData.progress !== undefined && finalData.progress < 3 && retries < 30) {
      await new Promise(r => setTimeout(r, 3000))
      const progressUrl = appendParam(convertData.progressURL, `_=${getTs()}`)
      finalData = await safeFetch(progressUrl)
      if (finalData.error > 0) throw new Error('Error en el servidor durante la conversión')
      retries++
    }

    if (retries >= 30) throw new Error('Timeout esperando conversión')

    return {
      videoId,
      format,
      title: finalData.title || convertData.title || null,
      downloadURL: finalData.downloadURL || convertData.downloadURL || null,
    }
  }

  // GET /download/ytmp3-eta?url=...&format=mp3
  app.get('/download/ytaudio', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query

      if (!url)
        return res.json({ status: false, error: 'Falta parametro ?url=' })

      if (!['mp3', 'mp4'].includes(format))
        return res.json({ status: false, error: 'Formato inválido, usa mp3 o mp4' })

      const result = await ytmp3(url, format)
      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}