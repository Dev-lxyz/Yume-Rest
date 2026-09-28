/*
 * Deezer Downloader
 * Base  : https://deezdownloaders.com
 * Route : GET /api/play/deezer
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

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

  // 1. Buscar en Deezer
  async function searchDeezer(query, limit = 5) {
    if (!query) throw new Error('Query diperlukan')
    const res = await client.get('https://api.deezer.com/search', {
      params: { q: query, limit }
    })
    if (res.status !== 200) throw new Error(`Deezer API HTTP Error: ${res.status}`)
    const data = res.data
    return (data.data || []).map(t => ({
      id: t.id,
      title: t.title,
      artist: t.artist?.name,
      album: t.album?.title,
      duration: t.duration,
      link: t.link,
      thumbnail: t.album?.cover_big || t.album?.cover
    }))
  }

  // 2. Expandir link deezer.page.link
  async function expandUrl(url) {
    if (!url) throw new Error('URL diperlukan')
    try {
      const res = await client.get(`${BASE_URL}/api/expandUrl.php`, {
        params: { url },
        headers: { 'User-Agent': UA, Referer: `${BASE_URL}/` }
      })
      if (res.status !== 200) return url
      const data = res.data
      return data?.success && data?.url ? data.url : url
    } catch {
      return url
    }
  }

  // 3. Normalizar input (id, link, o título)
  async function normalizeUrl(input) {
    if (!input) throw new Error('URL atau judul lagu Deezer diperlukan')
    let str = String(input).trim()

    // Si es solo un ID numérico
    if (/^\d+$/.test(str)) return `https://www.deezer.com/track/${str}`

    // Link corto
    if (str.includes('deezer.page.link')) str = await expandUrl(str)

    // Link de Deezer
    if (str.includes('deezer.com')) {
      if (str.includes('?')) str = str.split('?')[0]
      return str
    }

    // Búsqueda por título
    const results = await searchDeezer(str, 1)
    if (results.length && results[0].link) return results[0].link
    return str
  }

  // 4. Info del track
  async function getTrackInfo(urlOrId) {
    const url = await normalizeUrl(urlOrId)
    const res = await client.get(`${BASE_URL}/api/track.php`, {
      params: { url },
      headers: { 'User-Agent': UA, Referer: `${BASE_URL}/` }
    })

    if (res.status !== 200) throw new Error(`HTTP Error ${res.status}: Gagal mengambil info track`)
    const data = res.data
    if (!data || !data.name) throw new Error('Track tidak ditemukan atau link tidak didukung')

    return {
      name: data.name,
      artist: data.artist,
      album: data.album,
      duration: data.duration,
      releaseDate: data.release_date || null,
      thumbnail: data.thumb || null,
      trackPosition: data.track_position || 1,
      url: data.url || url
    }
  }

  // 5. Generar link de descarga
  async function downloadTrack(urlOrId, quality = 'MP3_128') {
    const trackInfo = await getTrackInfo(urlOrId)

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

    if (res.status !== 200) throw new Error(`Downloader HTTP Error: ${res.status}`)
    const data = res.data

    if (!data || !data.success || !data.dlink) {
      throw new Error(data?.reason || 'Gagal menghasilkan download link dari deezdownloaders.com')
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

  // ============================
  //  GET /api/play/deezer
  // ============================
  app.get('/api/play/deezer', async (req, res) => {
    try {
      const {
        query,
        url,
        id,
        quality = 'MP3_128',
        search
      } = req.query

      // Modo búsqueda
      if (search === '1' || (query && !url && !id)) {
        if (!query) {
          return res.json({
            status: false,
            message: '❀ Falta parametro ?query='
          })
        }
        const results = await searchDeezer(query, 5)
        return res.json({
          status: true,
          type: 'search',
          query,
          total: results.length,
          data: results
        })
      }

      // Modo descarga
      const input = url || id
      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url= o ?id= o ?query='
        })
      }

      if (!QUALITIES.includes(quality)) {
        return res.json({
          status: false,
          message: `❀ quality inválida. Usa: ${QUALITIES.join(', ')}`
        })
      }

      const result = await downloadTrack(input, quality)

      res.json({
        status: true,
        type: 'download',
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