const axios = require('axios')

const QUALITIES = ['m4a', '128', '192', '256', '320', '64']

class AppleMusicDownloader {
  constructor() {
    this.baseUrl = 'https://aaplmusicdownloader.com'
    this.headers = {
      authority: 'aaplmusicdownloader.com',
      accept: 'application/json, text/javascript, */*; q=0.01',
      'accept-language': 'ms-MY,ms;q=0.9,en-US;q=0.8,en;q=0.7',
      'sec-ch-ua': '"Not A(Brand";v="8", "Chromium";v="132"',
      'sec-ch-ua-mobile': '?1',
      'sec-ch-ua-platform': '"Android"',
      'sec-fetch-dest': 'empty',
      'sec-fetch-mode': 'cors',
      'sec-fetch-site': 'same-origin',
      'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36',
      'x-requested-with': 'XMLHttpRequest',
    }
  }

  async search(url) {
    const { data } = await axios.get(`${this.baseUrl}/api/applesearch.php`, {
      params: { url },
      headers: { ...this.headers, referer: `${this.baseUrl}/` },
      timeout: 15000,
    })
    return data
  }

  async getSessionCookie() {
    const res = await axios.get(this.baseUrl, {
      headers: { ...this.headers, referer: `${this.baseUrl}/` },
      timeout: 10000,
    })
    const setCookie = res.headers['set-cookie']?.[0]
    if (!setCookie) throw new Error('No se pudo obtener la cookie de sesión')
    return setCookie.split(';')[0]
  }

  async download({ songName, artistName, url, quality = 'm4a', zipDownload = false }) {
    const cookie = await this.getSessionCookie()

    const form = new URLSearchParams({
      song_name: songName,
      artist_name: artistName,
      url,
      token: 'none',
      zip_download: zipDownload.toString(),
      quality,
    })

    const { data } = await axios.post(
      `${this.baseUrl}/api/composer/swd.php`,
      form.toString(),
      {
        headers: {
          ...this.headers,
          'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
          cookie,
          origin: this.baseUrl,
          referer: `${this.baseUrl}/song.php`,
        },
        timeout: 30000,
      }
    )
    return data
  }
}

const amd = new AppleMusicDownloader()

module.exports = function (app) {

  // 🎵 SEARCH + DOWNLOAD
  // GET /download/applemusic?quality=m4a&url=https://music.apple.com/...
  app.get('/download/applemusic/v2', async (req, res) => {
    try {
      const { url, quality = 'all' } = req.query

      if (!url)
        return res.status(400).json({
          status: false,
          message: 'Falta ?url=',
          qualities: QUALITIES,
        })

      // Resolver quality
      let selectedQuality
      if (quality === 'all' || !QUALITIES.includes(quality)) {
        selectedQuality = QUALITIES[Math.floor(Math.random() * QUALITIES.length)]
      } else {
        selectedQuality = quality
      }

      // 1. Buscar metadata
      const search = await amd.search(url)

      if (!search?.name)
        return res.status(404).json({
          status: false,
          message: 'No se encontró la canción — verifica la URL de Apple Music',
        })

      // 2. Descargar con la calidad seleccionada
      const download = await amd.download({
        songName: search.name,
        artistName: search.artist,
        url: search.url || url,
        quality: selectedQuality,
      })

      return res.json({
        status: true,
        qualities: QUALITIES,
        selected_quality: selectedQuality,
        metadata: {
          name: search.name || null,
          artist: search.artist || null,
          album: search.album || null,
          duration: search.duration || null,
          cover: search.artwork || search.cover || null,
          url: search.url || url,
        },
        download,
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}