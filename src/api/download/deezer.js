import axios from 'axios'

export default function (app) {

  const BASE_URL = 'https://deezdownloaders.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    headers: { 'User-Agent': UA },
    validateStatus: () => true
  })

  const QUALITIES = ['MP3_128', 'MP3_320', 'FLAC']

  function clean(str) {
    return String(str || '').replace(/['"]/g, '').trim()
  }

  function normalizeInput(input) {
    if (!input) throw new Error('Falta parametro ?url= o ?id=')

    let str = String(input).trim()

    if (/^\d+$/.test(str)) {
      return `https://www.deezer.com/track/${str}`
    }

    if (!/^https?:\/\/(www\.)?deezer\.com\/.+/i.test(str)) {
      throw new Error('URL inválida: debe ser un link de deezer.com o un ID numérico')
    }

    if (str.includes('?')) str = str.split('?')[0]
    return str
  }

  async function getTrackInfo(deezerUrl) {
    const res = await client.get(`${BASE_URL}/api/track.php`, {
      params: { url: deezerUrl },
      headers: { 'User-Agent': UA, Referer: `${BASE_URL}/` }
    })

    if (res.status !== 200) {
      throw new Error(`HTTP Error ${res.status}: no se pudo obtener la info del track`)
    }

    const data = res.data
    if (!data || !data.name) {
      throw new Error('Track no encontrado o link no soportado')
    }

    return {
      name: data.name,
      artist: data.artist,
      album: data.album,
      duration: data.duration,
      releaseDate: data.release_date || null,
      thumbnail: data.thumb || null,
      trackPosition: data.track_position || 1,
      url: data.url || deezerUrl
    }
  }

  async function downloadTrack(deezerUrl, quality = 'MP3_128') {
    const trackInfo = await getTrackInfo(deezerUrl)

    const payload = new URLSearchParams({
      name: clean(trackInfo.name),
      artist: clean(trackInfo.artist),
      url: trackInfo.url,
      token: 'none',
      zip_download: 'false',
      quality
    })

    const res = await client.post(
      `${BASE_URL}/api/downloader.php`,
      payload.toString(),
      {
        headers: {
          'User-Agent': UA,
          'Referer': `${BASE_URL}/track.php`,
          'Origin': BASE_URL,
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest'
        }
      }
    )

    if (res.status !== 200) {
      throw new Error(`Downloader HTTP Error: ${res.status}`)
    }

    const data = res.data
    if (!data || !data.success || !data.dlink) {
      throw new Error(data?.reason || 'No se pudo generar el link de descarga desde deezdownloaders.com')
    }

    return {
      title: trackInfo.name,
      artist: trackInfo.artist,
      album: trackInfo.album,
      duration: trackInfo.duration,
      releaseDate: trackInfo.releaseDate,
      thumbnail: trackInfo.thumbnail,
      quality,
      downloadUrl: data.dlink,
      sourceUrl: trackInfo.url
    }
  }

  app.get('/dl/deezer', async (req, res) => {
    try {
      const { url, id, quality = 'MP3_128' } = req.query

      const input = url || id

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url= (link Deezer) o ?id='
        })
      }

      if (!QUALITIES.includes(quality)) {
        return res.json({
          status: false,
          message: `❀ quality inválida. Usa: ${QUALITIES.join(', ')}`
        })
      }

      const deezerUrl = normalizeInput(input)
      const result = await downloadTrack(deezerUrl, quality)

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