module.exports = function (app) {
  const SITE  = 'https://yt-to-mp3.net'
  const API   = 'https://epsilon.epsiloncloud.org'
  const UA    = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:159.0) Gecko/20100101 Firefox/159.0'
  const SLEEP = ms => new Promise(r => setTimeout(r, ms))

  function hdr(extra = {}) {
    return {
      'User-Agent': UA,
      Accept: '*/*',
      'Accept-Language': 'en-GB,en;q=0.9',
      Origin: SITE,
      Referer: SITE + '/',
      ...extra
    }
  }

  async function get(url, { headers = hdr(), json = true, timeout = 60000 } = {}) {
    const res = await fetch(url, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeout)
    })
    const body = json
      ? await res.json().catch(() => null)
      : await res.text()
    return { status: res.status, body }
  }

  function decodeKey(key) {
    return Buffer.from(key.split('').reverse().join(''), 'base64').toString('utf8')
  }

  async function scrapeHome() {
    const { status, body } = await get(SITE, { json: false })
    if (status !== 200) throw new Error(`Homepage HTTP ${status}`)

    const encoded = body.match(/decodeKey\(['"]([^'"]+)['"]\)/)?.[1]
    const jsPath  = body.match(/<script[^>]+src="([^"]+\.js)"/)?.[1]

    if (!encoded) throw new Error('API key tidak ditemukan')
    if (!jsPath)  throw new Error('JS bundle tidak ditemukan')

    return {
      apiKey: decodeKey(encoded),
      jsPath: new URL(jsPath, SITE).href
    }
  }

  async function scrapeEndpoints(jsPath) {
    const { status, body } = await get(jsPath, { json: false })
    if (status !== 200) throw new Error(`JS bundle HTTP ${status}`)

    const atobs = [...body.matchAll(/atob\(["']([A-Za-z0-9+/=]+)["']\)/g)]
      .map(m => { try { return Buffer.from(m[1], 'base64').toString('utf8') } catch { return '' } })

    const endpoint = atobs.find(v => /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(v))
    return { endpoint }
  }

  async function authInit(apiKey) {
    const auth = await get(`${API}/api/v1/auth?api_key=${encodeURIComponent(apiKey)}&_=${Date.now()}`)
    const a = auth.body
    if (auth.status !== 200 || !a || Number(a.err) !== 0 || !a.key) {
      throw new Error(`Auth gagal: ${JSON.stringify(a)}`)
    }

    const init = await get(`${API}/api/v1/init?_=${Date.now()}`, {
      headers: hdr({ Authorization: `Bearer ${a.key}` })
    })
    const i = init.body
    if (init.status !== 200 || !i || Number(i.error) !== 0 || !i.convertURL) {
      throw new Error(`Init gagal: ${JSON.stringify(i)}`)
    }

    return i.convertURL
  }

  async function convert(convertURL, id, format) {
    let url = `${convertURL}&v=${id}&f=${format}&_=${Date.now()}`

    for (let n = 0; n < 5; n++) {
      const { status, body } = await get(url)
      if (status === 429) throw new Error('HTTP 429: Rate limited')
      if (status !== 200 || !body || Number(body.error) !== 0) {
        throw new Error(`Convert gagal: ${JSON.stringify(body)}`)
      }
      if (body.redirect && body.redirectURL) {
        url = `${body.redirectURL}&v=${id}&f=${format}&_=${Date.now()}`
        continue
      }
      return body
    }
    throw new Error('Convert terlalu banyak redirect')
  }

  async function pollProgress(progressURL) {
    for (let n = 0; n < 100; n++) {
      const { status, body } = await get(`${progressURL}&_=${Date.now()}`)
      if (status === 429) throw new Error('HTTP 429: Rate limited')
      if (status !== 200 || !body || Number(body.error) !== 0) {
        throw new Error(`Progress gagal: ${JSON.stringify(body)}`)
      }
      const progress = Number(body.progress) || 0
      if (progress >= 3) return body.title || ''
      await SLEEP(3000)
    }
    throw new Error('Progress timeout (5 menit)')
  }

  function videoId(url) {
    const match = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|live\/|shorts\/)|[?&]v=)([A-Za-z0-9_-]{11})/.exec(url)
    if (match) return match[1]
    if (/^[A-Za-z0-9_-]{11}$/.test(url)) return url
    throw new Error('Link YouTube tidak dikenali')
  }

  async function ytmp3(link, format = 'mp3') {
    if (!/^(mp3|mp4)$/.test(format)) throw new Error('Format harus mp3 atau mp4')

    const id   = videoId(link)
    const home = await scrapeHome()
    await scrapeEndpoints(home.jsPath)

    const convertURL = await authInit(home.apiKey)
    const result     = await convert(convertURL, id, format)

    let title = result.title || ''
    if (result.progressURL) {
      title = await pollProgress(result.progressURL) || title
    }

    if (!result.downloadURL) throw new Error('downloadURL tidak ditemukan')

    return {
      title,
      id,
      format,
      download: result.downloadURL
    }
  }

  app.get('/download/yta', async (req, res) => {
    const { url } = req.query
    if (!url) return res.json({ status: false, message: '❀ Falta el parámetro ?url=' })

    try {
      const data = await ytmp3(url, 'mp3')
      res.json({ status: true, data })
    } catch (error) {
      res.json({ status: false, error: error.message })
    }
  })

  app.get('/download/yt', async (req, res) => {
    const { url } = req.query
    if (!url) return res.json({ status: false, message: '❀ Falta el parámetro ?url=' })

    try {
      const data = await ytmp3(url, 'mp4')
      res.json({ status: true, data })
    } catch (error) {
      res.json({ status: false, error: error.message })
    }
  })
}