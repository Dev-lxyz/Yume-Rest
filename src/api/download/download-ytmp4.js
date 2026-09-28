/*
 * Y2Mate Downloader
 * Base  : https://eta.etacloud.org
 * Route : GET /download/y2mate
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')

  const API_KEY = 'c6a644f406b57d0dd83837c868a7482e'
  const API_HOST = 'https://eta.etacloud.org'
  const REFERER = 'https://y2mate.gs/'
  const UA = 'Mozilla/5.0 (Linux; Android 13; SM-A536E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36'

  const client = axios.create({
    timeout: 120000,
    headers: {
      'User-Agent': UA,
      'Accept': 'application/json, text/plain, */*',
      'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8',
      'Origin': REFERER.replace(/\/$/, ''),
      'Referer': REFERER
    },
    validateStatus: s => s < 600,
    transformResponse: [v => v]
  })

  function parseYoutubeId(url) {
    if (!url) throw new Error('URL YouTube kosong')
    const re = /(?:youtu\.be\/|youtube\.com\/(?:embed\/|live\/|shorts\/)|[?&]v=)([a-zA-Z0-9_-]{11})/
    const m = String(url).match(re)
    if (!m) throw new Error('URL YouTube tidak valid')
    return m[1]
  }

  function parseJson(data) {
    if (typeof data === 'string') {
      try { return JSON.parse(data) } catch (_) { return null }
    }
    return data
  }

  function hasError(d) {
    if (!d) return true
    return Number(d.error ?? d.err ?? 0) > 0
  }

  async function auth() {
    const r = await client.get(API_HOST + '/api/v1/auth', {
      params: { api_key: API_KEY, _: Date.now() }
    })
    const d = parseJson(r.data)
    if (r.status >= 400 || !d || hasError(d)) throw new Error('Auth gagal')
    return d
  }

  async function init(key) {
    const r = await client.get(API_HOST + '/api/v1/init', {
      params: { _: Date.now() },
      headers: { Authorization: 'Bearer ' + key }
    })
    const d = parseJson(r.data)
    if (r.status >= 400 || !d || hasError(d)) throw new Error('Init gagal')
    return d
  }

  async function callConvert(url, videoId, format) {
    const base = url.split('&v=')[0]
    const r = await client.get(base, {
      params: { v: videoId, f: format, _: Date.now() }
    })
    const d = parseJson(r.data)
    if (r.status >= 400 || !d) throw new Error('Convert gagal: HTTP ' + r.status)
    if (Number(d.error) > 0) throw new Error('Convert error: ' + d.error)
    return d
  }

  async function callProgress(progressUrl) {
    const r = await client.get(progressUrl, { params: { _: Date.now() } })
    const d = parseJson(r.data)
    if (r.status >= 400 || !d) throw new Error('Progress gagal: HTTP ' + r.status)
    if (Number(d.error) > 0) throw new Error('Progress error: ' + d.error)
    return d
  }

  async function getDownloadUrl(youtubeUrl, format = 'mp3', maxWait = 120, onStatus) {
    const videoId = parseYoutubeId(youtubeUrl)
    const fmt = String(format).toLowerCase()
    if (!['mp3', 'mp4'].includes(fmt)) throw new Error('Format harus mp3 atau mp4')

    const status = typeof onStatus === 'function' ? onStatus : () => {}
    const started = Date.now()

    status('auth')
    const authRes = await auth()
    status('init')
    const initRes = await init(authRes.key)

    let currentUrl = initRes.convertURL
    let title = ''
    let downloadURL = ''
    let progressURL = ''
    const startTime = Date.now()
    const timeoutMs = maxWait * 1000

    for (let i = 0; i < 30; i++) {
      if (Date.now() - startTime > timeoutMs) throw new Error('Timeout')

      const res = await callConvert(currentUrl, videoId, fmt)

      if (res.title) title = res.title
      if (res.downloadURL) { downloadURL = res.downloadURL; break }
      if (res.progressURL) progressURL = res.progressURL

      if (res.redirectURL) {
        currentUrl = res.redirectURL
        status('redirect-' + i)
        await new Promise(r => setTimeout(r, 1000))
        continue
      }
      if (res.redirect && res.redirectURL) {
        currentUrl = res.redirectURL
        continue
      }
      break
    }

    if (!downloadURL && progressURL) {
      status('progress-start')
      const pollStart = Date.now()
      while (Date.now() - pollStart < timeoutMs) {
        await new Promise(r => setTimeout(r, 3000))
        const pr = await callProgress(progressURL)
        if (pr.title) title = pr.title
        if (pr.downloadURL) { downloadURL = pr.downloadURL; break }
        if (pr.redirectURL) {
          const rr = await callConvert(pr.redirectURL, videoId, fmt)
          if (rr.title) title = rr.title
          if (rr.downloadURL) { downloadURL = rr.downloadURL; break }
          if (rr.progressURL) progressURL = rr.progressURL
        }
        if (Number(pr.progress) >= 3 && !pr.downloadURL) {
          throw new Error('Konversi selesai tapi downloadURL kosong')
        }
        status('progress-' + (pr.progress || 0))
      }
    }

    if (!downloadURL) throw new Error('Download URL tidak ditemukan setelah redirect & progress')

    return {
      videoId,
      format: fmt,
      title: title || null,
      downloadURL,
      directURL: downloadURL + '&v=' + videoId + '&f=' + fmt + '&r=' + encodeURIComponent('y2mate.gs'),
      time_ms: Date.now() - started
    }
  }

  // ============================
  //  GET /download/y2mate
  // ============================
  app.get('/download/ytmp4', async (req, res) => {
    try {
      const { url, format = 'mp4' } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      const fmt = String(format).toLowerCase()
      if (!['mp3', 'mp4'].includes(fmt)) {
        return res.json({
          status: false,
          message: '❀ format inválido. Usa: mp3, mp4'
        })
      }

      const result = await getDownloadUrl(url, fmt, 120)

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