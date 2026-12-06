const axios = require('axios')

module.exports = function (app) {
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  const HEADERS = {
    'User-Agent': UA,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    Origin: 'https://www.bilibili.tv',
    Referer: 'https://www.bilibili.tv/'
  }

  function extractAid(input) {
    if (typeof input !== 'string') return ''
    const m = input.match(/\/video\/(\d+)/i) || input.match(/[?&]aid=(\d+)/i)
    if (m) return m[1]
    return /^\d+$/.test(input.trim()) ? input.trim() : ''
  }

  function normalizeUrl(u) {
    if (typeof u !== 'string') return ''
    let c = u.trim()
    if (!c) return ''
    c = c.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&')
    if (c.startsWith('//')) c = 'https:' + c
    return c
  }

  function isMp4(u) {
    if (!u || typeof u !== 'string') return false
    const c = normalizeUrl(u)
    if (!/^https?:\/\//i.test(c)) return false
    const l = c.toLowerCase()
    if (l.includes('.m4s') || l.includes('.m3u8') || l.includes('.mpd')) return false
    if (l.includes('/video/') && l.includes('bilibili.tv')) return false
    let p = ''
    try { p = new URL(c).pathname.toLowerCase() } catch { p = l.split('?')[0] }
    return p.endsWith('.mp4')
  }

  function scoreMp4(u) {
    const l = u.toLowerCase()
    let s = 1
    if (/\.mp4($|[?#])/i.test(u)) s += 5
    if (/1080|720|480|360/i.test(l)) s += 2
    if (l.includes('bstarstatic') || l.includes('bilivideo') || l.includes('biliintl') || l.includes('akamaized') || l.includes('cloudfront')) s += 3
    if (l.includes('watermark') || l.includes('preview_clip')) s -= 2
    return s
  }

  function collectMp4(node, out, depth = 0) {
    if (!node || depth > 10 || out.size > 150) return
    if (typeof node === 'string') {
      const n = normalizeUrl(node)
      if (isMp4(n)) out.add(n)
      return
    }
    if (Array.isArray(node)) { for (const it of node) collectMp4(it, out, depth + 1); return }
    if (typeof node === 'object') {
      for (const k of Object.keys(node)) {
        const kl = k.toLowerCase()
        if (['audio', 'audios', 'dash', 'subtitle', 'subtitles'].includes(kl)) continue
        if (['url', 'play_url', 'playurl', 'video_url', 'download_url', 'backup_url', 'backupurl', 'durl'].includes(kl) && typeof node[k] === 'string') {
          const n = normalizeUrl(node[k])
          if (isMp4(n)) out.add(n)
        }
        collectMp4(node[k], out, depth + 1)
      }
    }
  }

  function pickBest(set) {
    let best = '', bestScore = -999
    for (const u of set) {
      if (!isMp4(u)) continue
      const s = scoreMp4(u)
      if (s > bestScore) { bestScore = s; best = u }
    }
    return best
  }

  function extractFromHtml(html) {
    const out = new Set()
    const patterns = [
      /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i,
      /window\.__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/i,
      /window\.__PLAYINFO__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/i,
      /window\.__NUXT__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/i
    ]
    for (const p of patterns) {
      const m = html.match(p)
      if (m && m[1]) {
        try { collectMp4(JSON.parse(m[1].trim()), out) } catch {}
      }
    }
    if (out.size) return pickBest(out)

    const norm = html.replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&')
    const matches = norm.match(/https?:\/\/[^\s"'<>\\)]+\.mp4(?:[?#][^\s"'<>\\)]*)?/gi) || []
    for (const m of matches) {
      const c = normalizeUrl(m.replace(/[,;\]}]+$/, ''))
      if (isMp4(c)) out.add(c)
    }
    return pickBest(out)
  }

  async function getPlayUrl(aid, pageUrl) {
    const configs = [
      { s_locale: 'id_ID', platform: 'web', aid, qn: '120', type: '0', device: 'wap', fourk: '1', fnval: '1', fnver: '0' },
      { s_locale: 'id_ID', platform: 'web', aid, qn: '80', type: '0', device: 'wap', fourk: '1', fnval: '1', fnver: '0' },
      { s_locale: 'id_ID', platform: 'web', aid, qn: '64', type: '0', device: 'wap', fourk: '0', fnval: '1', fnver: '0' },
      { s_locale: 'id_ID', platform: 'web', aid, qn: '32', type: '0' },
      { s_locale: 'id_ID', platform: 'h5', aid, qn: '64', type: '0', fnval: '1' }
    ]
    const out = new Set()
    for (const params of configs) {
      try {
        const url = params.platform === 'h5'
          ? 'https://api.bilibili.tv/intl/gateway/m/playurl'
          : 'https://api.bilibili.tv/intl/gateway/web/playurl'
        const r = await axios.get(url, {
          params,
          headers: { ...HEADERS, Accept: 'application/json, text/plain, */*', Referer: pageUrl },
          timeout: 15000,
          validateStatus: () => true
        })
        if (r.status >= 200 && r.status < 300 && r.data) {
          collectMp4(r.data, out)
          const best = pickBest(out)
          if (best) return best
        }
      } catch {}
    }
    return pickBest(out)
  }

  async function scrape(url) {
    const r = await axios.get(url, {
      headers: HEADERS,
      timeout: 20000,
      validateStatus: () => true
    })

    if (r.status < 200 || r.status >= 400 || typeof r.data !== 'string') {
      throw new Error(`bilibili.tv respondió HTTP ${r.status}`)
    }

    const html = r.data
    const titleMatch = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)
    const coverMatch = html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)

    const title = titleMatch ? titleMatch[1].replace(/\s*\|\s*bilibili$/i, '').trim() : null
    const cover = coverMatch ? normalizeUrl(coverMatch[1]) : null

    const aid = extractAid(url)

    let downloadUrl = extractFromHtml(html)
    if (!downloadUrl && aid) downloadUrl = await getPlayUrl(aid, url)
    if (!isMp4(downloadUrl)) downloadUrl = ''

    if (!downloadUrl) {
      throw new Error('No se encontró URL .mp4 directa del video')
    }

    return {
      title,
      thumbnail: cover,
      aid: aid || null,
      downloadUrl,
      format: 'mp4'
    }
  }

  // ⬇️ /dl/bilibili?url=...&expire=60
  app.get('/dl/bilibili', async (req, res) => {
    try {
      const { url, expire = 60 } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      const aid = extractAid(url)
      if (!aid) {
        return res.status(400).json({
          status: false,
          message: 'URL de BiliBili inválida'
        })
      }

      const data = await scrape(url)

      const BASE = `${req.protocol}://${req.get('host')}`

      const file = await axios.get(`https://nexus-cloud-3zf2.onrender.com/file`, {
        params: {
          url: data.downloadUrl,
          expire
        },
        timeout: 60000
      })

      if (!file.data?.status || !file.data?.data?.dl) {
        throw new Error('No se pudo generar el enlace personalizado')
      }

      return res.json({
        status: true,
        data: {
          title: data.title,
          thumbnail: data.thumbnail,
          aid: data.aid,
          format: data.format,
          dl: file.data.data.dl
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo descargar el video'
      })
    }
  })

  // ℹ️ /dl/bilibili/info?url=...
  app.get('/dl/bilibili/info', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url='
        })
      }

      const r = await axios.get(url, {
        headers: HEADERS,
        timeout: 20000,
        validateStatus: () => true
      })

      if (r.status < 200 || r.status >= 400 || typeof r.data !== 'string') {
        throw new Error(`bilibili.tv respondió HTTP ${r.status}`)
      }

      const html = r.data
      const titleMatch = html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i)
      const coverMatch = html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)

      return res.json({
        status: true,
        data: {
          title: titleMatch ? titleMatch[1].replace(/\s*\|\s*bilibili$/i, '').trim() : null,
          thumbnail: coverMatch ? normalizeUrl(coverMatch[1]) : null,
          aid: extractAid(url) || null
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'No se pudo obtener info'
      })
    }
  })
}