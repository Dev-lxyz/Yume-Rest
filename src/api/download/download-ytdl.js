/*
 * ytmp3
 * Base  : https://id.ytmp3.mobi/mp3
 * Route : GET /download/ytmp3-mobi
 *
 * Creator: IzzXd
 * Saluran: https://whatsapp.com/channel/0029VbCv97v9Bb5tC5cZFl0K
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const { HttpsProxyAgent } = require('https-proxy-agent')

  const BASE_URL = 'https://id.ytmp3.mobi/mp3/'
  const PROXY_API = 'https://api.ikyyxd.my.id/v2l/proxy-free/ikyy-xsample'
  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36'

  let proxies = []
  let proxyIndex = 0
  let proxyReady = false

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  function extractVideoId(urlOrId) {
    if (!urlOrId) return null
    const str = String(urlOrId).trim()
    if (/^[a-zA-Z0-9_-]{11}$/.test(str)) return str

    const match = str.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|shorts\/|watch\?.+&v=))([\w-]{11})/)
    if (match && match[1]) return match[1]
    return null
  }

  async function fetchProxies() {
    if (proxyReady && proxies.length) return
    const res = await axios.get(PROXY_API, { timeout: 10000 })
    if (Array.isArray(res.data)) {
      proxies = res.data.filter(p => typeof p === 'string' && p.split(':').length === 4)
      proxyReady = true
    }
  }

  function rotateProxy() {
    if (proxies.length) proxyIndex = (proxyIndex + 1) % proxies.length
  }

  function getProxyAgent() {
    if (!proxies.length) return null
    const p = proxies[proxyIndex]
    const parts = p.split(':')
    if (parts.length !== 4) return null
    const agentUrl = `http://${parts[2]}:${parts[3]}@${parts[0]}:${parts[1]}`
    try {
      return new HttpsProxyAgent(agentUrl)
    } catch {
      return null
    }
  }

  async function makeRequest(url, useProxy = false) {
    const config = {
      method: 'get',
      url,
      headers: {
        'User-Agent': USER_AGENT,
        'Referer': BASE_URL,
        'Origin': 'https://id.ytmp3.mobi'
      },
      timeout: 30000,
      validateStatus: s => s < 600,
      transformResponse: [v => v]
    }

    if (useProxy && proxies.length) {
      const agent = getProxyAgent()
      if (agent) {
        config.httpsAgent = agent
        config.httpAgent = agent
      }
    }

    return axios(config)
  }

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  async function initSession(useProxy = false) {
    const initUrl = `https://a.ymcdn.org/api/v1/init?p=y&23=1llum1n471&_=${Math.random()}`
    const res = await makeRequest(initUrl, useProxy)
    const data = safeJson(res.data)
    if (!data || data.error !== 0 || !data.convertURL) {
      throw new Error((data && data.message) || 'Inisialisasi API ytmp3 gagal')
    }
    return data.convertURL
  }

  async function convertVideo(convertUrl, videoId, format = 'mp3', useProxy = false) {
    const targetUrl = `${convertUrl}&v=${encodeURIComponent(videoId)}&f=${encodeURIComponent(format)}&_=${Math.random()}`
    const res = await makeRequest(targetUrl, useProxy)
    const data = safeJson(res.data)
    if (!data) throw new Error('Respon konversi kosong')
    if (data.error && data.error !== 0) {
      throw new Error(data.message || `Error konversi code: ${data.error}`)
    }

    if (data.redirect === 1 && data.redirectURL) {
      return convertVideo(data.redirectURL, videoId, format, useProxy)
    }

    return data
  }

  async function pollProgress(progressUrl, useProxy = false) {
    const maxAttempts = 40
    let lastData = null

    for (let i = 0; i < maxAttempts; i++) {
      await sleep(1500)
      try {
        const res = await makeRequest(progressUrl, useProxy)
        const data = safeJson(res.data)
        lastData = data

        if (data && data.error && data.error !== 0) {
          throw new Error(data.message || `Error progress code: ${data.error}`)
        }

        if (data && typeof data.progress === 'number' && data.progress >= 3) {
          return data
        }
      } catch (err) {
        if (i >= maxAttempts - 1) throw err
      }
    }

    return lastData
  }

  async function ytmp3(videoInput, format = 'mp3', retries = 3) {
    const videoId = extractVideoId(videoInput)
    if (!videoId) throw new Error('URL atau Video ID YouTube tidak valid')

    const selectedFormat = String(format).toLowerCase() === 'mp4' ? 'mp4' : 'mp3'
    let usingProxy = false

    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        const convertUrl = await initSession(usingProxy)
        const convertRes = await convertVideo(convertUrl, videoId, selectedFormat, usingProxy)

        let title = convertRes.title || ''
        let finalProgress = 3

        if (convertRes.progressURL) {
          const progRes = await pollProgress(convertRes.progressURL, usingProxy)
          if (progRes && progRes.title) title = progRes.title
          if (progRes && typeof progRes.progress === 'number') finalProgress = progRes.progress
        }

        const downloadUrl = convertRes.downloadURL || `https://ydl.ymcdn.org/api/v1/download/${convertRes.hash}/${videoId}`

        return {
          videoId,
          title,
          format: selectedFormat,
          download: downloadUrl,
          progress: finalProgress
        }
      } catch (err) {
        if (attempt >= retries) throw err
        try {
          await fetchProxies()
          usingProxy = true
          rotateProxy()
        } catch {}
        await sleep(1000)
      }
    }
  }

  // ============================
  //  GET /download/ytmp3-mobi
  // ============================
  app.get('/download/ytdl', async (req, res) => {
    try {
      const { url, q, format = 'mp3' } = req.query
      const input = url || q

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url= o ?q='
        })
      }

      const fmt = String(format).toLowerCase()
      if (!['mp3', 'mp4'].includes(fmt)) {
        return res.json({
          status: false,
          message: '❀ format debe ser mp3 o mp4'
        })
      }

      const started = Date.now()
      const result = await ytmp3(input, fmt)

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}