module.exports = function (app) {
  const axios = require('axios')

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'
  }

  // â”€â”€â”€ Cache 5 minutos â”€â”€â”€
  const cache = new Map()
  const CACHE_TTL = 1 * 60 * 1000

  function getCache(key) {
    const item = cache.get(key)
    if (!item) return null
    if (Date.now() > item.exp) { cache.delete(key); return null }
    return item.data
  }

  function setCache(key, data) {
    cache.set(key, { data, exp: Date.now() + CACHE_TTL })
  }

  function formatDuration(durationStr) {
    if (!durationStr) return 'Desconocida'

    const parts = durationStr.split(':')
    const minutes = parseInt(parts[0])
    const seconds = parseInt(parts[1])

    let result = ''

    if (minutes > 0) {
      result += `${minutes} minuto${minutes > 1 ? 's' : ''}`
    }

    if (seconds > 0) {
      if (result) result += ', '
      result += `${seconds} segundo${seconds > 1 ? 's' : ''}`
    }

    return result || '0 segundos'
  }

  app.get('/api/play/applemusic', async (req, res) => {
    try {
      const { q } = req.query

      if (!q) return res.json({ status: false, message: 'ðŸ¡ Falta el parametro ?q=' })

      const cached = getCache(q)
      if (cached) return res.json({ status: true, cached: true, result: cached })

      const search = await axios.get(`${req.protocol}://${req.get("host")}/search/applemusic`, {
        params: { q, limit: 1 },
        headers: HEADERS
      })

      const track = search.data?.results?.[0]
      if (!track) return res.json({ status: false, message: 'No se encontraron resultados para esa busqueda' })

      // Upload cover
      const uploadCover = await axios.get(`${req.protocol}://${req.get("host")}/api/files`, {
        params: { url: track.cover },
        headers: HEADERS
      })

      // Download
      const download = await axios.get(`${req.protocol}://${req.get("host")}/download/aplmate`, {
        params: { url: track.link },
        headers: HEADERS
      })

      const downloadLink = download.data?.result?.download_link
      if (!downloadLink) return res.json({ status: false, message: 'No se pudo obtener el link de descarga' })

      // Upload audio
      const uploadAudio = await axios.get(`${req.protocol}://${req.get("host")}/api/files`, {
        params: { url: downloadLink },
        headers: HEADERS
      })

      const result = {
        title: track.title,
        artist: track.artist,
        album: track.album,
        duration: formatDuration(track.duration),
        genre: track.genre,
        date: track.release_date,
        image: uploadCover.data?.data?.dl || track.cover,
        link: track.link,
        download: uploadAudio.data?.data?.dl || null,
        size: uploadAudio.data?.data?.size || null
      }

      setCache(q, result)

      res.json({ status: true, result })

    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })
}/*

mano acabo de actuliza el endpoint aplmate y el Json lo da diferente osea

ahora el Jon lo devuelva así 
[[12/10, 5:30 p.m.] ᥒᥡ᥊: /fetch https://nexus-light-zhc4.onrender.com/api/files?url=https://cdndl.aplmate.com/mp3?token=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJmaWxlbmFtZSI6IkhvbGEgKGZlYXQuIEp1aG4gJiBEXHUwMGVkbWVsbyBGbG93KSBbUmVtaXhdIC0gRGFsZXgsIExlbm55IFRhdlx1MDBlMXJleiwgQ2hlbmNobyBDb3JsZW9uZSIsImlhdCI6MTc5MTg0Mzg1OSwiZXhwIjoxNzkxODQ3NDU5LCJ1cmwiOiJPR1ZJTDJ0R2FWVTFPRVYxZGtrM1lVWXhibVJSVFhCalUwcFFjV0oyTkc1RFVYRjFTVUpLU1RkdlNYWkxNVEl5UW5CYWQzRklPRloyUzNCMlZ6SkVadz09In0.b0bGaHBi4IGHf0T00QJYdFaUcgXbT1Lp_vb7XKqNmU0
[12/10, 5:30 p.m.] Dev: code_1791844232109.b0bGaHBi4IGHf0T00QJYdFaUcgXbT1Lp_vb7XKqNmU0
{
  "status": true,
  "creator": "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
  "data": {
    "url": "https://cdndl.aplmate.com/mp3?token=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJmaWxlbmFtZSI6IkhvbGEgKGZlYXQuIEp1aG4gJiBEXHUwMGVkbWVsbyBGbG93KSBbUmVtaXhdIC0gRGFsZXgsIExlbm55IFRhdlx1MDBlMXJleiwgQ2hlbmNobyBDb3JsZW9uZSIsImlhdCI6MTc5MTg0Mzg1OSwiZXhwIjoxNzkxODQ3NDU5LCJ1cmwiOiJPR1ZJTDJ0R2FWVTFPRVYxZGtrM1lVWXhibVJSVFhCalUwcFFjV0oyTkc1RFVYRjFTVUpLU1RkdlNYWkxNVEl5UW5CYWQzRklPRloyUzNCMlZ6SkVadz09In0.b0bGaHBi4IGHf0T00QJYdFaUcgXbT1Lp_vb7XKqNmU0",
    "id": "5d2eaf13f3",
    "filename": "5d2eaf13f3.bin",
    "size": 10146922,
    "created": "2026-10-12T22:30:31.975Z",
    "dl": "https://nexus-light-zhc4.onrender.com/files/5d2eaf13f3"
  }
}
[12/10, 5:31 p.m.] ᥒᥡ᥊: /fetch https://nexus-light-zhc4.onrender.com/download/aplmate?url=https://music.apple.com/us/album/hola-feat-juhn-d%C3%ADmelo-flow-remix/1484738139?i=1484738142&uo=4
[12/10, 5:31 p.m.] Dev: code_1791844268303.txt
{
  "status": true,
  "creator": "★︎ ɪ'ᴍ sʜᴀᴅᴏᴡ (シャドウ)",
  "cached": true,
  "data": {
    "source": "https://music.apple.com/us/album/hola-feat-juhn-dímelo-flow-remix/1484738139?i=1484738142",
    "type": "download",
    "scraped_at": "2026-10-12T22:31:08.129Z",
    "title": "Hola (feat. Juhn & Dímelo Flow) [Remix]",
    "artist": "Dalex, Lenny Tavárez, Chencho Corleone",
    "album": "Hola (feat. Juhn & Dímelo Flow) [Remix] - Single",
    "cover": "https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/1c/81/66/1c816653-4185-1997-b724-5c73ca054543/192641390142_Cover.jpg/1200x630bb.jpg",
    "duration": "4:09",
    "apple_id": "1484738142",
    "total_downloads": 2,
    "downloads": [
      {
        "label": "Download MP3",
        "url": "https://cdndl.aplmate.com/mp3?token=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJmaWxlbmFtZSI6IkhvbGEgKGZlYXQuIEp1aG4gJiBEXHUwMGVkbWVsbyBGbG93KSBbUmVtaXhdIC0gRGFsZXgsIExlbm55IFRhdlx1MDBlMXJleiwgQ2hlbmNobyBDb3JsZW9uZSIsImlhdCI6MTc5MTg0NDI2OCwiZXhwIjoxNzkxODQ3ODY4LCJ1cmwiOiJPR1ZJTDJ0R2FWVTFPRVYxZGtrM1lVWXhibVJSVFhCalUwcFFjV0oyTkc1RFVYRjFTVUpLU1RkdlNYWkxNVEl5UW5CYWQzRklPRloyUzNCMlZ6SkVadz09In0.48Yev1ro9xs5xxT6BoqOFpxmb5uwpjvri-Mbc1ek4qk"
      },
      {
        "label": "Download Cover [HD]",
        "url": "https://cdndl.aplmate.com/mp3?token=eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJmaWxlbmFtZSI6IkhvbGEgKGZlYXQuIEp1aG4gJiBEXHUwMGVkbWVsbyBGbG93KSBbUmVtaXhdIC0gRGFsZXgsIExlbm55IFRhdlx1MDBlMXJleiwgQ2hlbmNobyBDb3JsZW9uZSIsImlhdCI6MTc5MTg0NDI2OCwiZXhwIjoxNzkxODQ3ODY4LCJjb3ZlciI6ImNtNW9iVUpPZGtGalEwbDJkMlYyV1ZreVZsUlZZVFpUTDB0eFQwVTFXVGRNYzBkNVVtWTJNbkJMWVVsUE1HVkpVMFI1ZEVoaVEwZEVSV3RUV1VwQ1ZUWnJXa1ZoVTJRd2FFWXdNWE1yVmsxek56Uk9UMmRNYjNsVFdGUklhbVpWYURNd1YycG5VbFpIWVZaUmNVZzBOVWxOUTA1UFZrUlZkME5aVFZkNlFqSTFNMFZvUld0TmVFNXJVREZLY2psVVVsTnhWSG8zVG14a1JUQm9ielZsYlhacVVqUnpTMU5oUXk4NVJXMUJiR1kzVkhSU2RrbGhiVlkxYmt4MU5GZDUifQ.ji3V0lHCP2Ez4H7Kg3sZfL8dTtDts5ndpYSibU0qDNA"
      }
    ]
  }
}

es lo mismo el uniod dl que sirve el
el aplmate devuelve el Json así osea el endpoint de arriba queoro que actuliza esos domas ese emd*/