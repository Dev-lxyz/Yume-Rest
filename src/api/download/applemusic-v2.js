import axios from 'axios'

export default function (app) {
  const BASE = 'https://aaplmusicdownloader.com'
  const UA = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
  const QUALITIES = ['64', '128', '192', '256', '320', 'm4a']

  const client = axios.create({
    timeout: 60000,
    validateStatus: () => true,
    headers: { 'User-Agent': UA }
  })

  function getCookies(res) {
    const jar = {}
    for (const e of (res.headers['set-cookie'] ?? [])) {
      const [pair] = e.split(';')
      const i = pair.indexOf('=')
      if (i !== -1) jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim()
    }
    return jar
  }

  function mergeCookie(oldJar, newJar) {
    return Object.entries({ ...oldJar, ...newJar }).map(([k, v]) => `${k}=${v}`).join('; ')
  }

  function getTicket(html) {
    return String(html).match(/window\.PAGE_TICKET\s*=\s*"([^"]+)"/)?.[1] || ''
  }

  function parseJson(data) {
    if (typeof data === 'string') {
      try { return JSON.parse(data) } catch { return null }
    }
    return data
  }

  app.get('/dl/applemusic/v2', async (req, res) => {
    try {
      const { url, quality = '128' } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el paramtero ?url= (URL de Apple Music)'
        })
      }

      if (!/music\.apple\.com/i.test(url)) {
        return res.status(400).json({
          status: false,
          message: 'URL de Apple Music inválida'
        })
      }

      const q = String(quality).toLowerCase()
      if (!QUALITIES.includes(q)) {
        return res.status(400).json({
          status: false,
          message: `Calidad inválida. Usa: ${QUALITIES.join(', ')}`
        })
      }

      const qSend = q === 'm4a' ? 'original' : q
      const started = Date.now()

      const p = await client.get(BASE + '/en1/')
      let jar = getCookies(p)
      let ticket = getTicket(p.data)

      if (!ticket) {
        return res.status(500).json({
          status: false,
          message: 'No se pudo obtener el PAGE_TICKET inicial'
        })
      }

      let headers = {
        'User-Agent': UA,
        'Accept': '*/*',
        'Referer': BASE + '/en1/',
        'Origin': BASE,
        'Cookie': mergeCookie({}, jar),
        'X-Requested-With': 'XMLHttpRequest',
        'X-Page-Ticket': ticket
      }

      const apiRes = await client.get(BASE + '/api/applesearch.php', {
        params: { url: encodeURI(url) },
        headers
      })

      const e = parseJson(apiRes.data)

      if (!e || !e.name) {
        return res.status(404).json({
          status: false,
          message: 'No se encontró la canción en Apple Music',
          detail: e ? JSON.stringify(e).slice(0, 300) : String(apiRes.data).slice(0, 300)
        })
      }

      const meta = {
        name: e.name,
        artist: e.artist,
        album: e.albumname,
        thumb: e.thumb,
        duration: e.duration,
        duration_s: e.duration_s,
        released: e.released || '',
        link: e.url
      }

      const arr = [e.name, e.albumname, e.artist, e.thumb, e.duration, e.url, e.duration_s, e.released || '']

      const songRes = await client.post(
        BASE + '/song.php',
        new URLSearchParams({ data: encodeURIComponent(JSON.stringify(arr)) }).toString(),
        {
          headers: {
            ...headers,
            'Referer': BASE + '/en1/',
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          responseType: 'text'
        }
      )

      jar = { ...jar, ...getCookies(songRes) }
      const ticket2 = getTicket(songRes.data) || ticket

      headers = {
        'User-Agent': UA,
        'Accept': '*/*',
        'Referer': BASE + '/song.php',
        'Origin': BASE,
        'Cookie': mergeCookie({}, jar),
        'X-Requested-With': 'XMLHttpRequest',
        'X-Page-Ticket': ticket2
      }

      const swdData = new URLSearchParams({
        song_name: meta.name,
        artist_name: meta.artist,
        url: meta.link,
        token: 'none',
        zip_download: 'false',
        quality: qSend
      }).toString()

      const swd = await client.post(BASE + '/api/composer/swd.php', swdData, {
        headers: {
          ...headers,
          'Content-Type': 'application/x-www-form-urlencoded'
        }
      })

      const d = parseJson(swd.data)

      if (!d || d.status !== 'success' || !d.dlink) {
        return res.status(500).json({
          status: false,
          message: 'swd.php no devolvió dlink',
          detail: d ? JSON.stringify(d).slice(0, 300) : String(swd.data).slice(0, 300)
        })
      }

      const id3Data = new URLSearchParams({
        url: d.dlink,
        name: meta.name,
        artist: meta.artist,
        album: meta.album,
        thumb: meta.thumb,
        released: meta.released,
        quality: qSend,
        rank: '1'
      }).toString()

      const id3 = await client.post(BASE + '/api/composer/ffmpeg/saveid3.php', id3Data, {
        headers: {
          ...headers,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        responseType: 'text'
      })

      const fname = String(id3.data || '').trim()

      if (!fname || fname.toLowerCase() === 'null') {
        return res.status(500).json({
          status: false,
          message: 'saveid3.php devolvió vacío',
          detail: String(id3.data || '').slice(0, 300)
        })
      }

      const finalUrl = `${BASE}/api/composer/ffmpeg/saved/${encodeURIComponent(fname)}`

      const personal = await client.get('https://night-light-6wik.onrender.com/api/files', {
        params: { url: finalUrl }
      })

      const personalUrl = personal.data?.data?.dl || finalUrl

      return res.json({
        status: true,
        data: {
          title: meta.name,
          artist: meta.artist,
          album: meta.album,
          thumbnail: meta.thumb,
          duration: meta.duration,
          duration_s: meta.duration_s,
          released: meta.released,
          quality: q,
          dl: d.dlink,
          final: personalUrl,
          filename: fname,
          time_ms: Date.now() - started
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}