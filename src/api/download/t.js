module.exports = function (app) {

  const axios = require('axios')

  const BASE = 'https://spotsaver.net'
  const YTM_API = 'https://music.youtube.com/youtubei/v1/search'
  const YTM_KEY = 'AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30'
  const YTM_VERSION = '1.20260915.14.00'
  const Y2MATE_API = 'https://eta.etacloud.org'
  const Y2MATE_KEY = 'c6a644f406b57d0dd83837c868a7482e'
  const UA = 'Mozilla/5.0 (Linux; Android 13; SM-A536E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 90000,
    headers: {
      'User-Agent': UA,
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
      'Referer': BASE + '/id/',
      'Origin': BASE
    },
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  const y2mateClient = axios.create({
    timeout: 90000,
    headers: {
      'User-Agent': UA,
      'Accept': 'application/json, text/plain, */*',
      'Origin': 'https://y2mate.gs',
      'Referer': 'https://y2mate.gs/'
    },
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  function parseJson(d) {
    if (typeof d === 'string') { try { return JSON.parse(d) } catch (_) { return null } }
    return d
  }

  function pickTrack(t) {
    if (!t) return null
    return {
      id: t.id ?? null,
      title: t.title ?? null,
      artist: t.artist ?? null,
      album: t.album ?? null,
      duration: t.duration ?? null,
      thumbnail: t.thumbnail ?? null,
      previewUrl: t.previewUrl ?? t.preview_url ?? null,
      spotifyUrl: t.id && String(t.id).length === 22 ? 'https://open.spotify.com/track/' + t.id : null
    }
  }

  async function spotsaverSearch(q) {
    if (!q) throw new Error('Query kosong')
    const r = await client.get(BASE + '/api/spotify', { params: { q } })
    const d = parseJson(r.data)
    if (r.status >= 400 || !d?.items) throw new Error('Search gagal: HTTP ' + r.status)
    return { query: q, type: d.type || 'search', count: d.items.length, items: d.items.map(pickTrack) }
  }

  async function spotsaverInfo(url) {
    if (!url) throw new Error('URL kosong')
    const r = await client.get(BASE + '/api/spotify', { params: { url } })
    const d = parseJson(r.data)
    if (r.status >= 400 || !d?.items) throw new Error('Info gagal: HTTP ' + r.status)
    return { type: d.type, url, count: d.items.length, items: d.items.map(pickTrack) }
  }

  async function ytmSearch(query) {
    const body = {
      context: { client: { clientName: 'WEB_REMIX', clientVersion: YTM_VERSION, hl: 'id', gl: 'ID' } },
      query,
      params: 'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D'
    }
    const r = await axios.post(YTM_API + '?key=' + YTM_KEY + '&prettyPrint=false', body, {
      headers: {
        'User-Agent': UA,
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': YTM_KEY,
        'X-YouTube-Client-Name': '67',
        'X-YouTube-Client-Version': YTM_VERSION,
        'Origin': 'https://music.youtube.com',
        'Referer': 'https://music.youtube.com/'
      },
      timeout: 20000,
      validateStatus: s => s < 600,
      transformResponse: [v => v]
    })
    let d = r.data
    if (typeof d === 'string') { try { d = JSON.parse(d) } catch (_) {} }
    const out = []
    const tabs = d?.contents?.tabbedSearchResultsRenderer?.tabs || []
    for (const tab of tabs) {
      const secs = tab?.tabRenderer?.content?.sectionListRenderer?.contents || []
      for (const sec of secs) {
        const shelf = sec.musicShelfRenderer
        if (!shelf) continue
        for (const it of shelf.contents || []) {
          const item = it.musicResponsiveListItemRenderer
          if (!item) continue
          const vid = item?.playlistItemData?.videoId || null
          const flexTexts = (item.flexColumns || []).map(col => {
            const runs = col?.musicResponsiveListItemFlexColumnRenderer?.text?.runs || []
            return runs.map(x => x.text).join('').trim()
          }).filter(Boolean)
          const thumb = item?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails
          const image = Array.isArray(thumb) && thumb.length ? thumb[thumb.length - 1].url : null
          if (vid && flexTexts[0]) {
            out.push({ videoId: vid, title: flexTexts[0], subtitle: flexTexts[1] || null, thumbnail: image })
          }
        }
      }
    }
    return out
  }

  async function y2mateAuth() {
    const r = await y2mateClient.get(Y2MATE_API + '/api/v1/auth', { params: { api_key: Y2MATE_KEY, _: Date.now() } })
    const d = parseJson(r.data)
    if (!d?.key) throw new Error('y2mate auth gagal')
    return d.key
  }

  async function y2mateInit(key) {
    const r = await y2mateClient.get(Y2MATE_API + '/api/v1/init', {
      params: { _: Date.now() },
      headers: { Authorization: 'Bearer ' + key }
    })
    const d = parseJson(r.data)
    if (!d?.convertURL) throw new Error('y2mate init gagal')
    return d
  }

  async function y2mateConvert(url, videoId) {
    const base = url.split('&v=')[0]
    const r = await y2mateClient.get(base, { params: { v: videoId, f: 'mp3', _: Date.now() } })
    const d = parseJson(r.data)
    if (!d) throw new Error('y2mate convert invalid response')
    if (Number(d.error) > 0) throw new Error('y2mate convert error: ' + d.error)
    return d
  }

  async function y2mateProgress(progressUrl) {
    const r = await y2mateClient.get(progressUrl, { params: { _: Date.now() } })
    const d = parseJson(r.data)
    if (!d) throw new Error('y2mate progress invalid response')
    if (Number(d.error) > 0) throw new Error('y2mate progress error: ' + d.error)
    return d
  }

  async function y2mateGetMp3(videoId) {
    const auth = await y2mateAuth()
    const init = await y2mateInit(auth)
    let currentUrl = init.convertURL
    let downloadURL = null
    let progressURL = null

    for (let i = 0; i < 20; i++) {
      const d = await y2mateConvert(currentUrl, videoId)
      if (d.downloadURL) { downloadURL = d.downloadURL; break }
      if (d.progressURL) progressURL = d.progressURL
      if (d.redirectURL) { currentUrl = d.redirectURL; await new Promise(x => setTimeout(x, 1500)); continue }
      break
    }

    if (!downloadURL && progressURL) {
      for (let i = 0; i < 30; i++) {
        await new Promise(x => setTimeout(x, 3000))
        const d = await y2mateProgress(progressURL)
        if (d.downloadURL) { downloadURL = d.downloadURL; break }
        if (d.redirectURL) {
          const rd = await y2mateConvert(d.redirectURL, videoId)
          if (rd.downloadURL) { downloadURL = rd.downloadURL; break }
          if (rd.progressURL) progressURL = rd.progressURL
        }
        if (Number(d.progress) >= 3) break
      }
    }

    if (!downloadURL) throw new Error('y2mate: downloadURL tidak ditemukan')
    return downloadURL + '&v=' + videoId + '&f=mp3&r=y2mate.gs'
  }

  async function getDownloadUrl(queryOrUrl) {
    let searchQuery = queryOrUrl
    let title = null, artist = null, album = null, thumbnail = null

    if (/open\.spotify\.com/i.test(queryOrUrl)) {
      const info = await spotsaverInfo(queryOrUrl.split('?')[0])
      const track = info.items[0]
      if (track) {
        searchQuery = track.title + (track.artist ? ' ' + track.artist : '')
        title = track.title; artist = track.artist; album = track.album; thumbnail = track.thumbnail
      }
    }

    const yt = await ytmSearch(searchQuery)
    if (!yt.length) throw new Error('No results on YouTube Music')
    const top = yt[0]
    const mp3Url = await y2mateGetMp3(top.videoId)

    return {
      query: queryOrUrl,
      matched: { title: title || top.title, artist, album, videoId: top.videoId, thumbnail: thumbnail || top.thumbnail },
      download: mp3Url
    }
  }

  // Busqueda en Spotify
  app.get('/spotify/search', async (req, res) => {
    try {
      const { q } = req.query
      if (!q) return res.json({ status: false, error: 'Falta parametro ?q=' })
      const result = await spotsaverSearch(q)
      res.json({ status: true, data: result })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // Info de track/album/playlist de Spotify
  app.get('/spotify/info', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })
      const result = await spotsaverInfo(url)
      res.json({ status: true, data: result })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // Descarga MP3 via YouTube Music + y2mate (query de texto o URL de Spotify)
  app.get('/s', async (req, res) => {
    try {
      const { url, q } = req.query
      const input = url || q
      if (!input) return res.json({ status: false, error: 'Falta parametro ?url= o ?q=' })
      const result = await getDownloadUrl(input)
      res.json({ status: true, data: result })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}
