/*module.exports = function (app) {
  const axios = require('axios')
  const { CookieJar } = require('tough-cookie')
  const { wrapper } = require('axios-cookiejar-support')

  const BASE = 'https://spotmate.online'
  const PAGE = `${BASE}/en1`
  const UA =
    'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/137 Mobile Safari/537.36'

  const jar = new CookieJar()

  const client = wrapper(
    axios.create({
      jar,
      withCredentials: true,
      timeout: 12000,
      headers: {
        'user-agent': UA,
        accept: 'application/json'
      }
    })
  )

  let XSRF_TOKEN = null
  let LAST_XSRF = 0
  const XSRF_TTL = 1000 * 60 * 10 // 10 minutos

  const getXsrf = async () => {
    const now = Date.now()

    if (XSRF_TOKEN && now - LAST_XSRF < XSRF_TTL) {
      return XSRF_TOKEN
    }

    await client.get(PAGE)

    const cookies = await jar.getCookies(BASE)
    const xsrf = cookies.find(c => c.key === 'XSRF-TOKEN')

    if (!xsrf) throw new Error('XSRF-TOKEN no encontrado')

    XSRF_TOKEN = decodeURIComponent(xsrf.value)
    LAST_XSRF = now

    return XSRF_TOKEN
  }

  const convertSpotify = async url => {
    if (!/open\.spotify\.com/.test(url)) {
      return { status: false, error: 'Link de Spotify inválido' }
    }

    const xsrf = await getXsrf()

    const headers = {
      'content-type': 'application/json',
      'x-xsrf-token': xsrf,
      origin: BASE,
      referer: PAGE
    }

    // ⚡ Requests en paralelo
    const [trackRes, convertRes] = await Promise.all([
      client.post(`${BASE}/getTrackData`, { spotify_url: url }, { headers }),
      client.post(`${BASE}/convert`, { urls: url }, { headers })
    ])

    const t = trackRes.data
    const d = convertRes.data

    return {
      status: true,
      result: {
        id: t.id,
        title: t.name,
        artist: t.artists?.map(a => a.name).join(', ') || '',
        duration: `${Math.floor(t.duration_ms / 60000)}:${String(
          Math.floor((t.duration_ms % 60000) / 1000)
        ).padStart(2, '0')}`,
        explicit: t.explicit,
        thumbnail: t.album?.images?.[0]?.url || null,
        spotify_url: t.external_urls?.spotify,
        download_url: d.url
      }
    }
  }

  // ======================
  // Endpoint
  // ======================
  app.get('/download/spotify/v2', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) {
        return res.status(400).json({
          status: false,
          error: "Falta el parámetro 'url'"
        })
      }

      const data = await convertSpotify(url)
      res.json(data)
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.response?.data || e.message
      })
    }
  })
}*/

module.exports = function (app) {

  const axios = require('axios')

  class SpotifyDL {
    constructor() {
      this.api = {
        meta: 'https://spotify.dlapi.app/api/Gettrack',
        convert: 'https://master.dlapi.app/api/v1/convert',
        task: 'https://master.dlapi.app/api/v1/tasks'
      }
      this.client = axios.create({
        headers: {
          Authorization: 'Bearer pGLXoCsVu0hcstAecIDwlrlbcrUzv0e1cWBJ0yuB',
          'Content-Type': 'application/json',
          'User-Agent': 'Spotmate/1.0'
        },
        timeout: 30000
      })
    }

    valid(url) {
      return /^(https?:\/\/)?(open\.)?spotify\.com\/(track|album|playlist|artist)\/[a-zA-Z0-9]+/.test(url)
    }

    async meta(url) {
      const { data } = await this.client.get(this.api.meta, { params: { spotify_url: url } })
      if (!data) throw new Error('API Data Empty')
      return data
    }

    async convert(url, format = 'mp3') {
      const { data: init } = await this.client.post(this.api.convert, { url, format })
      if (init?.download_url) return init.download_url

      const taskId = init?.task_id || init?.id
      if (!taskId) throw new Error('No Task ID received')

      for (let i = 0; i < 60; i++) {
        await new Promise(r => setTimeout(r, 3000))
        const { data: status } = await this.client.get(`${this.api.task}/${taskId}`)
        if (status?.status === 'finished' || status?.status === 'completed') {
          return status?.result?.download_url || status?.download_url
        }
        if (status?.status === 'failed') throw new Error('Server-side processing failed')
      }

      throw new Error('Task Timeout')
    }

    async download({ url, format = 'mp3' }) {
      if (!this.valid(url)) throw new Error('Invalid Spotify URL')
      const data = await this.meta(url)
      const targetUrl = data?.external_urls?.spotify || url
      const downloadUrl = await this.convert(targetUrl, format)
      return {
        title   : data.name,
        artist  : data.artists?.map(a => a.name).join(', '),
        album   : data.album?.name,
        duration: data.duration_ms,
        cover   : data.album?.images?.[0]?.url,
        dl: downloadUrl
      }
    }
  }

  const spotify = new SpotifyDL()

  app.get('/download/spotify/v2', async (req, res) => {
    try {
      const { url, format } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: 'Falta parametro ?url='
        })
      }

      const result = await spotify.download({ url, format: format || 'mp3' })

      res.json({
        status: true,
        data: result
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}
