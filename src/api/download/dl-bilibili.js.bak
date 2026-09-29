/*
 * Bilibili.tv Stream Scraper
 * Base  : https://www.bilibili.tv
 * Route : GET /download/bilibili
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const QUALITY_MAP = {
    5: '144P', 6: '240P', 16: '360P', 32: '480P',
    64: '720P', 80: '1080P', 112: '1080P HD',
    116: '1080P 60FPS', 120: '4K'
  }
  const ORDER = ['4K', '1080P 60FPS', '1080P HD', '1080P', '720P', '480P', '360P', '240P', '144P']
  const SHORT_DOMAINS = ['bili.im', 'b23.tv', 'b23.wtf', 'b23.tf', 'b23.icu', 'b23.app', 'bili2233.cn', 'bili2233.ch', 'b23bb.tv', 'bstation.app']
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  const REF = 'https://www.bilibili.tv/'

  const client = axios.create({
    timeout: 30000,
    headers: { 'User-Agent': UA },
    validateStatus: s => s < 600
  })

  const fmtSize = b => !b || isNaN(b) ? null : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB'

  const fmtDur = ms => {
    if (!ms) return null
    const t = Math.round(ms / 1000)
    const h = Math.floor(t / 3600)
    const m = Math.floor((t % 3600) / 60)
    const s = t % 60
    return h > 0
      ? [h, m, s].map(v => String(v).padStart(2, '0')).join(':')
      : [m, s].map(v => String(v).padStart(2, '0')).join(':')
  }

  const isHevc = (c = '') => /hev|hvc/i.test(c)

  async function resolveShortUrl(input) {
    let url = String(input).trim()
    if (!url) return input
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url

    let parsed
    try { parsed = new URL(url) } catch { return input }

    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase()
    if (!SHORT_DOMAINS.some(d => host === d || host.endsWith('.' + d))) return input

    try {
      const r = await client.get(url, {
        maxRedirects: 0,
        timeout: 5000,
        headers: { 'User-Agent': UA, Accept: 'text/html' }
      })
      if (r.headers.location) return new URL(r.headers.location, url).href
    } catch (e) {
      if (e.response?.headers?.location) return new URL(e.response.headers.location, url).href
    }

    try {
      const r2 = await client.get(url, {
        maxRedirects: 8,
        timeout: 8000,
        headers: { 'User-Agent': UA }
      })
      const final = r2.request?.res?.responseUrl || r2.request?._redirectable?._currentUrl
      if (final && final !== url) return final
    } catch (_) {}

    return input
  }

  function parseBilibiliTvUrl(input) {
    if (!input) throw new Error('URL / ID vacío')
    let s = String(input).trim()
    if (/^\d+$/.test(s)) return { raw_id: s }
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s

    let url
    try { url = new URL(s) } catch { throw new Error('URL no válida') }

    const p = url.pathname
    const play = p.match(/\/play\/(\d+)(?:\/(\d+))?/i)
    if (play) return { type: 'ogv', season_id: play[1], ep_id: play[2] || null }

    const vid = p.match(/\/(?:id|en|vi|th|ms|zh)?\/video\/(\d+)/i) || p.match(/\/video\/(\d+)/i)
    if (vid) return { type: 'ugc', aid: vid[1] }

    const any = p.match(/\/(\d{10,})/)
    if (any) return { raw_id: any[1] }

    throw new Error('Formato no reconocido. Usa: /video/AID, /play/SEASON/EP, short link, o ID raw')
  }

  async function getBilibiliTvStreams(input, options = {}) {
    const { qn = 120, cookie = '', locale = 'id_ID' } = options
    const resolved = await resolveShortUrl(input)
    const parsed = parseBilibiliTvUrl(resolved)

    const params = { s_locale: locale, platform: 'web', qn, type: 0, device: 'wap', tf: 0 }

    if (parsed.type === 'ogv') {
      if (!parsed.ep_id) throw new Error('ep_id requerido para URL /play/ (usa /play/SEASON/EP)')
      params.ep_id = parsed.ep_id
    } else {
      params.aid = parsed.aid || parsed.raw_id
    }

    const headers = { 'User-Agent': UA, Referer: REF, Origin: 'https://www.bilibili.tv' }
    if (cookie) headers.Cookie = cookie

    const call = p => client.get('https://api.bilibili.tv/intl/gateway/web/playurl', { params: p, headers })
      .then(r => r.data)

    let data
    try {
      data = await call(params)
    } catch (e) {
      throw new Error('Error al request API: ' + e.message)
    }

    if (data.code !== 0 && parsed.raw_id && params.aid) {
      params.ep_id = parsed.raw_id
      delete params.aid
      data = await call(params)
    }

    if (data.code !== 0) {
      const msg = data.message || String(data.code)
      if (data.code === 10004001) throw new Error('Geo-restricted / no disponible en tu región')
      if ([10004004, 10004005, 10023006].includes(data.code)) throw new Error('Requiere login / premium: ' + msg)
      throw new Error('API Error: ' + msg)
    }

    const playurl = data.data?.playurl
    if (!playurl) throw new Error('Sin datos de playurl')

    const allVids = (playurl.video || []).map(v => {
      const r = v.video_resource || v
      return {
        quality_text: QUALITY_MAP[r.quality] || String(r.quality),
        codecs: r.codecs || '',
        size: r.size,
        url: r.url || null
      }
    })

    const vg = {}
    const lockedSet = new Set()
    for (const v of allVids) {
      const k = v.quality_text
      if (v.url && (!vg[k] || (isHevc(v.codecs) && !isHevc(vg[k].codecs)))) vg[k] = v
      else if (!v.url) lockedSet.add(k)
    }

    const videos = Object.fromEntries(
      ORDER.filter(q => vg[q]).map(q => [q, {
        url: vg[q].url,
        size: fmtSize(vg[q].size),
        codec: isHevc(vg[q].codecs) ? 'hevc' : 'avc'
      }])
    )
    const locked_qualities = ORDER.filter(q => lockedSet.has(q) && !vg[q])

    let bestAudio = null
    for (const a of (playurl.audio_resource || playurl.audio || [])) {
      const r = a.audio_resource || a
      if (!r.url) continue
      if (!bestAudio || (r.bandwidth || 0) > (bestAudio.bandwidth || 0)) {
        bestAudio = { url: r.url, size: fmtSize(r.size), bandwidth: r.bandwidth || 0, codecs: r.codecs || 'mp4a' }
      }
    }

    const cookieValid = cookie
      ? Object.keys(videos).some(q => ORDER.indexOf(q) < ORDER.indexOf('720P')) || locked_qualities.length === 0
      : null

    return {
      success: true,
      title: playurl.title || playurl.ep_title || data.data?.title || null,
      duration: fmtDur(playurl.duration),
      cookie_status: cookie ? (cookieValid ? 'valid' : 'invalid/expired') : 'none',
      ...(resolved !== input && { resolved_url: resolved }),
      videos,
      ...(locked_qualities.length && { locked_qualities }),
      audio: bestAudio ? { url: bestAudio.url, size: bestAudio.size, codec: bestAudio.codecs } : null,
      headers: { Referer: REF }
    }
  }

  // ============================
  //  GET /download/bilibili
  // ============================
  app.get('/download/bilibili', async (req, res) => {
    try {
      const { url, id, qn, cookie, locale } = req.query
      const input = url || id

      if (!input) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url= o ?id='
        })
      }

      const started = Date.now()

      const result = await getBilibiliTvStreams(input, {
        qn: parseInt(qn) || 120,
        cookie: cookie || '',
        locale: locale || 'id_ID'
      })

      res.json({
        status: true,
        data: result,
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