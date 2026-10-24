/**
 * vidssave.js — Scraper vidssave.com (AES-decrypted API) para Express
 * Requiere: axios, crypto-js  →  npm i axios crypto-js
 *
 * Endpoints:
 *   GET /download/vsa?url=...   → solo audio
 *   GET /download/vsv?url=...   → solo video (MP4)
 */

const axios = require('axios')
const CryptoJS = require('crypto-js')

const API_BASE = 'https://api.vidssave.com'
const HOST = 'id.vidssave.com'
const DOMAIN = 'api-ak.vidssave.com'
const AUTH = '4c9b7d21'

const HEADERS = {
  'Content-Type': 'application/x-www-form-urlencoded',
  Origin: `https://${HOST}`,
  Referer: `https://${HOST}/`,
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
}

/* --------------- AES --------------- */
const AES_STR = '4c9b7d2e'.repeat(3).concat('4c9b7d21')
const AES_KEY = CryptoJS.enc.Utf8.parse(AES_STR)
const AES_IV = CryptoJS.enc.Utf8.parse(AES_STR.substring(0, 16))

function decryptData(str) {
  const dec = CryptoJS.AES.decrypt(str, AES_KEY, {
    iv: AES_IV,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.ZeroPadding
  })
  return JSON.parse(dec.toString(CryptoJS.enc.Utf8).replace(/\0+$/, ''))
}

/* --------------- API --------------- */
async function postApi(path, extraBody = {}) {
  const payload = new URLSearchParams({
    hostname: HOST,
    auth: AUTH,
    domain: DOMAIN,
    ...extraBody
  })
  const { data } = await axios.post(
    `${API_BASE}/api/contentsite_api/media/${path}`,
    payload.toString(),
    { headers: HEADERS, timeout: 30000 }
  )
  if (data.status !== 1) {
    const msg = data.message || data.msg || JSON.stringify(data).slice(0, 300)
    throw new Error(`vidssave: ${msg}`)
  }
  return decryptData(data.data)
}

const parseUrl = (url) =>
  postApi('parse', { origin: 'source', link: url })

async function resolveDlLink(resourceContent) {
  if (!resourceContent) return null

  const { task_id } = await postApi('download', { request: resourceContent })

  const sseUrl =
    `${API_BASE}/sse/contentsite_api/media/download_query` +
    `?auth=20250901majwlqo&domain=${DOMAIN}` +
    `&task_id=${encodeURIComponent(task_id)}` +
    `&download_domain=vidssave.com&origin=content_site`

  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 2000))
    try {
      const sseRes = await axios.get(sseUrl, {
        headers: { ...HEADERS, Accept: 'text/event-stream' },
        responseType: 'text',
        timeout: 10000
      })
      for (const line of sseRes.data.split('\n')) {
        if (line.startsWith('data:')) {
          try {
            const payload = JSON.parse(line.slice(5).trim())
            if (payload.download_link) return payload.download_link
          } catch {}
        }
      }
    } catch {}
  }
  return null
}

/* --------------- helpers --------------- */
const metaOf = (info, url) => ({
  title: info?.title ?? null,
  author: info?.author ?? null,
  thumbnail: info?.thumbnail ?? null,
  duration: info?.duration ?? null,
  source: url
})

const fmtSize = (n) =>
  typeof n === 'number' ? `${(n / 1024 / 1024).toFixed(2)} MB` : null

async function buildResults(resources) {
  const resolved = await Promise.all(
    resources.map(async (r) => {
      const link = await resolveDlLink(r.resource_content).catch(() => null)
      if (!link) return null
      return {
        quality: r.quality ?? null,
        ext: (r.format || '').toLowerCase() || null,
        size: fmtSize(r.size),
        url: link
      }
    })
  )
  return resolved.filter(Boolean)
}

/* --------------- endpoints --------------- */
module.exports = function (app) {
  app.get('/download/vsa', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) {
        return res
          .status(400)
          .json({ status: false, message: 'Falta el parámetro url' })
      }

      const info = await parseUrl(url)
      const audios = (info.resources || []).filter((r) => r.type === 'audio')

      if (!audios.length) {
        return res
          .status(404)
          .json({ status: false, message: 'No se encontró audio descargable' })
      }

      const audio = await buildResults(audios)

      res.json({ status: true, result: { ...metaOf(info, url), audio } })
    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.response?.data || e.message
      })
    }
  })

  app.get('/download/vsv', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) {
        return res
          .status(400)
          .json({ status: false, message: 'Falta el parámetro url' })
      }

      const info = await parseUrl(url)
      const videos = (info.resources || []).filter(
        (r) => r.type === 'video' && (r.format || '').toUpperCase() === 'MP4'
      )

      if (!videos.length) {
        return res
          .status(404)
          .json({ status: false, message: 'No se encontró video descargable' })
      }

      const video = await buildResults(videos)

      res.json({ status: true, result: { ...metaOf(info, url), video } })
    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.response?.data || e.message
      })
    }
  })
}

/* exponer para usarlo como fallback desde otro archivo */
module.exports.parseUrl = parseUrl
module.exports.resolveDlLink = resolveDlLink
module.exports.decryptData = decryptData