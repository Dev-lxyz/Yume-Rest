/*
 * 9xBuddy AIO Downloader
 * Base  : https://9xbuddy.site
 * Route : GET /download/9xbuddy
 *
 * Author : Vamz Spectre
 * Source : https://whatsapp.com/channel/0029Vb8n36OGE56uvRAq4y3y
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const dns = require('dns')

  try {
    dns.setDefaultResultOrder('ipv4first')
  } catch {}

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

  class Cipher {
    ord(e) {
      const t = `${e}`
      const n = t.charCodeAt(0)
      if (n >= 55296 && n <= 56319) {
        if (t.length === 1) return n
        const r = t.charCodeAt(1)
        return (n - 55296) * 1024 + (r - 56320) + 65536
      }
      return n
    }

    encode64(e) {
      if (/([^\u0000-\u00ff])/.test(e)) throw Error("Can't base64 encode non-ASCII characters.")
      const t = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
      let n = 0, r, i, a, o = []
      while (n < e.length) {
        r = e.charCodeAt(n)
        a = n % 3
        switch (a) {
          case 0: o.push(t.charAt(r >> 2)); break
          case 1: o.push(t.charAt(((i & 3) << 4) | (r >> 4))); break
          case 2: o.push(t.charAt(((i & 15) << 2) | (r >> 6))); o.push(t.charAt(r & 63)); break
        }
        i = r
        n++
      }
      if (a === 0) {
        o.push(t.charAt((i & 3) << 4))
        o.push('==')
      } else if (a === 1) {
        o.push(t.charAt((i & 15) << 2))
        o.push('=')
      }
      return o.join('')
    }

    decode64(e) {
      if (!e) return ''
      e = e.replace(/\s/g, '')
      if (!/^[a-z0-9\+\/\s]+\={0,2}$/i.test(e) || e.length % 4 > 0) return ''
      let t = 0, n, r, i, a = []
      e = e.replace(/=/g, '')
      while (t < e.length) {
        n = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.indexOf(e.charAt(t))
        i = t % 4
        switch (i) {
          case 1: a.push(String.fromCharCode((r << 2) | (n >> 4))); break
          case 2: a.push(String.fromCharCode(((r & 15) << 4) | (n >> 2))); break
          case 3: a.push(String.fromCharCode(((r & 3) << 6) | n)); break
        }
        r = n
        t++
      }
      return a.join('')
    }

    encrypt(e, t) {
      let n = ''
      for (let r = 0; r < e.length; r++) {
        const i = e.substr(r, 1)
        const a = t.substr((r % t.length) - 1, 1)
        const sum = Math.floor(this.ord(i) + this.ord(a))
        n += String.fromCharCode(sum)
      }
      return this.encode64(n)
    }

    decrypt(e, t) {
      let n = ''
      const decoded = this.decode64(e)
      if (!decoded) return null
      for (let r = 0; r < decoded.length; r++) {
        const i = decoded.substr(r, 1)
        const a = t.substr((r % t.length) - 1, 1)
        const diff = Math.floor(this.ord(i) - this.ord(a))
        n += String.fromCharCode(diff)
      }
      return n
    }

    hex2bin(e) {
      let t = [], n = 0
      while (n < e.length) {
        const r = parseInt(e.substr(n, 2), 16)
        if (isNaN(r)) return null
        t.push(r)
        n += 2
      }
      return String.fromCharCode(...t)
    }
  }

  const cipher = new Cipher()

  function generateAuthToken(html, windowInit, hostname = '9xbuddy.site') {
    const cssMatch = /\/build\/(?:assets\/)?main\.([^"]+?)\.css/g.exec(html)
    const cssHash = cssMatch ? cssMatch[1] : ''
    const i = cssHash.split('').reverse().join('')
    const a = (windowInit.ua || '').split('').reverse().join('').substr(0, 10)
    const o = [90, 84, 94, 100, 81, 81, 74, 89, 100, 70, 83, 83, 84, 76, 100, 89, 84, 83, 100, 82, 78, 100, 74, 89, 70, 82, 100, 94, 87, 87, 84, 88]
      .map(e => String.fromCharCode(e - 5))
      .reverse()
      .join('')
    const s = windowInit.appVersion || '12.18.8'
    const c = `xbuddy123sudo-${s}`
    const l = hostname + i + a + o + c + s
    const authToken = cipher.encrypt(l, i)
    return { authToken, cssHash }
  }

  function decodeFormatUrl(encodedHex, token, cssHash, hostname = '9xbuddy.site') {
    const bin = cipher.hex2bin(encodedHex)
    if (!bin) return encodedHex
    const o = bin.split('').reverse().join('')
    const prefix = [69, 84, 65, 77, 95, 89, 82, 82, 79, 83]
      .map(e => String.fromCharCode(e))
      .join('')
      .split('')
      .reverse()
      .join('')
    const s = `${prefix}${hostname.length}${cssHash}${token}`
    const decrypted = cipher.decrypt(o, s)
    return decrypted || encodedHex
  }

  async function resolveDownloadUrl(apiBase, authToken, accessToken, downloadPath) {
    const match = /\/download\/([^\/]+)\/([^\/\?]+)/.exec(downloadPath)
    if (!match) return downloadPath

    const uid = match[1]
    const urlParam = match[2]

    try {
      const dlRes = await fetch(`${apiBase}/download`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Requested-With': 'xmlhttprequest',
          'x-auth-token': authToken,
          'x-requested-domain': '9xbuddy.site',
          'x-access-token': accessToken,
          'User-Agent': UA,
          'Origin': 'https://9xbuddy.site',
          'Referer': 'https://9xbuddy.site/'
        },
        body: JSON.stringify({ uid, url: urlParam, mode: 'inspect' })
      })

      const dlData = await dlRes.json().catch(() => ({}))
      if (dlData.url) return dlData.url

      const streamFallback = dlData.video_edit?.formats?.url
      const activeUid = dlData.uid || uid

      for (let i = 0; i < 4; i++) {
        await new Promise(r => setTimeout(r, 800))
        const progRes = await fetch(`${apiBase}/progress`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=UTF-8',
            'X-Requested-With': 'xmlhttprequest',
            'x-auth-token': authToken,
            'x-requested-domain': '9xbuddy.site',
            'x-access-token': accessToken,
            'User-Agent': UA,
            'Origin': 'https://9xbuddy.site',
            'Referer': 'https://9xbuddy.site/'
          },
          body: JSON.stringify({ uid: activeUid })
        })
        const progData = await progRes.json().catch(() => ({}))
        if (progData.response?.url) {
          return progData.response.url
        }
      }

      if (streamFallback) {
        return streamFallback.startsWith('//') ? `https:${streamFallback}` : streamFallback
      }
    } catch {}

    return `https://9xbuddy.site${downloadPath}`
  }

  async function scrapeAIO(targetUrl) {
    const cleanUrl = targetUrl.trim()

    const pageRes = await fetch('https://9xbuddy.site/id', {
      headers: {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    })

    if (!pageRes.ok) throw new Error(`HTTP Error ${pageRes.status}`)
    const html = await pageRes.text()

    const start = html.indexOf('window.__INIT__ = ')
    if (start === -1) throw new Error('Error de inicialización del parser.')
    const end = html.indexOf('</script>', start)
    let jsonStr = html.slice(start + 'window.__INIT__ = '.length, end).trim()
    if (jsonStr.endsWith(';')) jsonStr = jsonStr.slice(0, -1)
    const windowInit = JSON.parse(jsonStr)

    const { authToken, cssHash } = generateAuthToken(html, windowInit, '9xbuddy.site')
    const apiBase = windowInit.apiBase || 'https://ab.9xbud.com'

    const tokenRes = await fetch(`${apiBase}/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Requested-With': 'xmlhttprequest',
        'x-auth-token': authToken,
        'x-requested-domain': '9xbuddy.site',
        'User-Agent': UA,
        'Origin': 'https://9xbuddy.site',
        'Referer': 'https://9xbuddy.site/'
      },
      body: JSON.stringify({})
    })

    const tokenData = await tokenRes.json().catch(() => ({}))
    if (!tokenData.status || !tokenData.access_token) {
      throw new Error('No se pudo obtener el token de autenticación.')
    }

    const accessToken = tokenData.access_token

    const encodedUrl = encodeURIComponent(cleanUrl)
    const sig = cipher.encrypt(encodedUrl, `${authToken}jv7g2_DAMNN_DUDE`)

    const extractRes = await fetch(`${apiBase}/extract`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Requested-With': 'xmlhttprequest',
        'x-auth-token': authToken,
        'x-requested-domain': '9xbuddy.site',
        'x-access-token': accessToken,
        'User-Agent': UA,
        'Origin': 'https://9xbuddy.site',
        'Referer': 'https://9xbuddy.site/'
      },
      body: JSON.stringify({ url: encodedUrl, _sig: sig })
    })

    const extractData = await extractRes.json().catch(() => ({}))
    if (!extractData || extractData.status === false || !extractData.response) {
      throw new Error(extractData?.message || 'No se pudo extraer el media.')
    }

    const resp = extractData.response
    const rawFormats = Array.isArray(resp.formats) ? resp.formats : []
    const token = resp.token || accessToken

    const formats = []
    for (const fmt of rawFormats) {
      if (!fmt.url) continue
      let decodedUrl = decodeFormatUrl(fmt.url, token, cssHash)
      if (!decodedUrl) continue

      if (
        decodedUrl.includes('offmp3.com') ||
        decodedUrl.includes('savegif.com') ||
        decodedUrl.includes('criteo.com') ||
        decodedUrl.includes('secure.soundcloud.com')
      ) {
        continue
      }

      if (decodedUrl.startsWith('//')) {
        decodedUrl = `https:${decodedUrl}`
      }

      formats.push({
        quality: String(fmt.quality || 'Default').trim(),
        type: fmt.type || 'video',
        ext: String(fmt.ext || 'mp4').toLowerCase(),
        size: fmt.size && fmt.size !== '-' ? fmt.size : undefined,
        url: decodedUrl
      })
    }

    const bestFormat = formats.find(f => f.quality.includes('720p')) || formats.find(f => f.type === 'video') || formats[0]

    if (bestFormat && bestFormat.url.startsWith('/download/')) {
      bestFormat.url = await resolveDownloadUrl(apiBase, authToken, accessToken, bestFormat.url)
    }

    for (const fmt of formats) {
      if (fmt.url.startsWith('/download/') && fmt !== bestFormat) {
        fmt.url = `https://9xbuddy.site${fmt.url}`
      }
    }

    let thumbnail = resp.thumbnail
    if (thumbnail && thumbnail.startsWith('//')) thumbnail = `https:${thumbnail}`
    const mediaUrl = bestFormat?.url

    return {
      title: resp.title || 'Media',
      duration: resp.duration || (resp.duration_raw ? `${resp.duration_raw}s` : undefined),
      uploader: resp.uploader && resp.uploader !== 'Unknown' ? resp.uploader : undefined,
      thumbnail,
      media: mediaUrl,
      type: resp.type || 'video',
      formats
    }
  }

  // ============================
  //  GET /download/9xbuddy
  // ============================
  app.get('/yt', async (req, res) => {
    try {
      const { url, filter } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      const started = Date.now()
      const result = await scrapeAIO(url)

      // Filtro opcional por tipo
      let formats = result.formats
      if (filter === 'audio') {
        formats = formats.filter(f => f.type === 'audio' || ['mp3', 'm4a', 'opus', 'webm'].includes(f.ext))
      } else if (filter === 'video') {
        formats = formats.filter(f => f.type === 'video' || f.ext === 'mp4')
      }

      res.json({
        status: true,
        data: {
          ...result,
          formats
        },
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