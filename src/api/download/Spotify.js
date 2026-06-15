module.exports = function (app) {
  const axios = require('axios')

  const BASE_URL = 'https://spotisaver.net'
  const LANG = 'en'

  let cookieStore = {
    "_s-uid": `v_${Math.random().toString(16).slice(2,16)}.${Math.floor(Math.random()*100000000)}`,
    lang: LANG
  }

  function cookieHeader() {
    return Object.entries(cookieStore)
      .filter(([,v]) => v)
      .map(([k,v]) => `${k}=${v}`)
      .join('; ')
  }

  function saveCookies(headers) {
    const raw = headers['set-cookie'] || []

    for (const item of raw) {
      const part = item.split(';')[0]
      const i = part.indexOf('=')

      if (i > -1)
        cookieStore[part.slice(0,i)] = part.slice(i+1)
    }
  }

  function jsonBase64(data) {
    return Buffer.from(JSON.stringify(data)).toString('base64')
  }

  function parseSpotify(input) {
    const url = new URL(input.trim())
    const parts = url.pathname.split('/').filter(Boolean)

    return {
      type: parts[0] || 'track',
      id: parts[1]
    }
  }

  async function requestJson(url, extraHeaders = {}) {
    const res = await axios.get(url, {
      timeout: 60000,
      headers: {
        "user-agent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Mobile Safari/537.36",
        "accept": "application/json",
        "sec-ch-ua-platform": "\"Android\"",
        "sec-ch-ua": "\"Google Chrome\";v=\"147\", \"Not.A/Brand\";v=\"8\", \"Chromium\";v=\"147\"",
        "sec-ch-ua-mobile": "?1",
        "sec-fetch-site": "same-origin",
        "sec-fetch-mode": "cors",
        "sec-fetch-dest": "empty",
        "accept-language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
        "cookie": cookieHeader(),
        "priority": "u=1, i",
        ...extraHeaders
      }
    })

    saveCookies(res.headers)

    return res.data
  }

  async function spotisaverSpotify(url) {
    const parsed = parseSpotify(url)

    const referer = `${BASE_URL}/en/${parsed.type}/${parsed.id}/`

    const playlistSig = await requestJson(
      `${BASE_URL}/api/get_signature.php?action=get_playlist&ctx=${encodeURIComponent(jsonBase64({
        id: parsed.id,
        type: parsed.type,
        lang: LANG
      }))}`
    )

    const playlist = await requestJson(
      `${BASE_URL}/api/get_playlist.php?id=${encodeURIComponent(parsed.id)}&type=${encodeURIComponent(parsed.type)}&lang=${LANG}`,
      {
        "x-pe": String(playlistSig.exp),
        "x-pt": String(playlistSig.token),
        "referer": referer
      }
    )

    const track = playlist.tracks?.[0]

    const downloadSig = await requestJson(
      `${BASE_URL}/api/get_signature.php?action=download_track&ctx=${encodeURIComponent(jsonBase64({
        lang: LANG,
        id: String(track.id),
        name: String(track.name || ''),
        duration_ms: String(track.duration_ms || '')
      }))}`
    )

    const sig = jsonBase64({
      token: String(downloadSig.token),
      exp: String(downloadSig.exp)
    })

    return {
      title: track.name || null,
      artist: track.artists || null,
      album: track.album || null,
      duration: track.duration_ms || null,
      thumbnail: track.image?.url || null,
      download: `${BASE_URL}/api/download_track.php?sig=${encodeURIComponent(sig)}`,
      raw: playlist
    }
  }

  app.get('/download/spotify/v3', async (req,res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({
          status:false,
          error:'Falta parametro ?url='
        })
      }

      const result = await spotisaverSpotify(url)

      res.json({
        status:true,
        data:result
      })

    } catch(err) {
      res.json({
        status:false,
        error:err.response?.data || err.message
      })
    }
  })

}