
const axios = require('axios')
const { wrapper } = require('axios-cookiejar-support')
const { CookieJar } = require('tough-cookie')

// ─── Cliente axios con cookies ───
const axiosClient = wrapper(axios.create({ jar: new CookieJar() }))

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36'

// ─── impit: intenta require → import → null ───
let impit = null
let impitChecked = false

async function initImpit() {
  if (impitChecked) return impit
  impitChecked = true

  // 1. try require (CommonJS) — como hace youtube-impit.js
  try {
    const { Impit } = require('impit')
    impit = new Impit({ browser: 'chrome' })
    console.log('[SPOTMATE] impit cargado vía require')
    return impit
  } catch (e1) {
    console.log('[SPOTMATE] require("impit") falló:', e1.message)
  }

  // 2. try import dinámico (ESM)
  try {
    const mod = await import('impit')
    const Impit = mod.Impit || (mod.default && mod.default.Impit)
    if (Impit) {
      impit = new Impit({ browser: 'chrome' })
      console.log('[SPOTMATE] impit cargado vía import()')
      return impit
    }
  } catch (e2) {
    console.log('[SPOTMATE] import("impit") falló:', e2.message)
  }

  console.log('[SPOTMATE] impit no disponible → usando axios')
  return null
}

// ─── Helpers HTTP ───
async function httpGet(url) {
  const imp = await initImpit()
  if (imp) {
    const r = await imp.fetch(url)
    return await r.text()
  }
  const r = await axiosClient.get(url)
  return r.data
}

async function httpPostJSON(url, body, headers) {
  const imp = await initImpit()
  if (imp) {
    const r = await imp.fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })
    const text = await r.text()
    let data
    try { data = JSON.parse(text) } catch { data = text }
    return { ok: r.ok, status: r.status, data }
  }
  const r = await axiosClient.post(url, body, {
    headers,
    validateStatus: () => true,
  })
  return { ok: r.status >= 200 && r.status < 300, status: r.status, data: r.data }
}

// ─── Endpoint ───
module.exports = function (app) {
  app.get('/dl/sp', async (req, res) => {
    const { url } = req.query
    if (!url) return res.status(400).json({ status: false, error: 'Falta ?url=' })

    try {
      // 1. GET → CSRF + cookies
      const html = await httpGet('https://spotmate.online/en1')
      const match = html.match(/<meta name="csrf-token" content="([^"]+)"/)
      if (!match) throw new Error('No se pudo extraer CSRF token')
      const csrf = match[1]

      // 2. POST → token + cookies
      const r = await httpPostJSON(
        'https://spotmate.online/getTrackData',
        { spotify_url: url },
        {
          'Content-Type': 'application/json',
          'X-CSRF-TOKEN': csrf,
          'User-Agent': UA,
          'Accept': 'application/json, text/plain, */*',
          'Origin': 'https://spotmate.online',
          'Referer': 'https://spotmate.online/en1',
        }
      )

      if (!r.ok) {
        return res.status(r.status).json({
          status: false,
          error: 'No se pudo procesar la URL.',
          details: r.data,
        })
      }

      res.json({ status: true, data: r.data })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: 'No se pudo procesar la URL.',
        details: e.message,
      })
    }
  })
}