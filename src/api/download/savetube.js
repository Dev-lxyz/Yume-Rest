const axios = require('axios')
const { createDecipheriv } = require('node:crypto')

const BASE = 'https://save-tube.com'
const H = {
  'content-type': 'application/json',
  accept: 'application/json, text/plain, */*',
  'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  origin: BASE,
  referer: `${BASE}/youtube-video-downloader/`,
  'user-agent':
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  'sec-ch-ua': '"Chromium";v="141", "Not?A_Brand";v="8"',
  'sec-ch-ua-mobile': '?1',
  'sec-ch-ua-platform': '"Android"',
  'sec-fetch-dest': 'empty',
  'sec-fetch-mode': 'cors',
  'sec-fetch-site': 'cross-site',
}

// ---------- CACHÉ (TTL 60s) ----------
const CACHE_TTL = 60 * 1000
const cache = new Map()

function cget(k) {
  const e = cache.get(k)
  if (!e) return null
  if (Date.now() > e.exp) { cache.delete(k); return null }
  return e.value
}
function cset(k, v) {
  cache.set(k, { value: v, exp: Date.now() + CACHE_TTL })
  if (cache.size > 500) {
    const oldest = cache.keys().next().value
    cache.delete(oldest)
  }
}

// ---------- HTTP (keep-alive) ----------
const http = axios.create({
  timeout: 30000,
  validateStatus: () => true,
  httpAgent: new (require('node:http').Agent)({ keepAlive: true, maxSockets: 64 }),
  httpsAgent: new (require('node:https').Agent)({ keepAlive: true, maxSockets: 64 }),
})

async function jfetch(url, body) {
  const r = await http({
    url,
    method: body ? 'POST' : 'GET',
    headers: H,
    data: body ? JSON.stringify(body) : undefined,
  })
  if (r.status < 200 || r.status >= 300) throw new Error(`${url} → ${r.status}`)
  return r.data
}

// ---------- KEY (cacheada 60s) ----------
async function fetchKey() {
  const cached = cget('key')
  if (cached) return cached

  const html = (await http.get(`${BASE}/youtube-video-downloader/`, { headers: H })).data
  const chunkPath =
    html.match(/src="(\/_next\/static\/chunks\/558-[^"]+\.js)"/)?.[1] ||
    html.match(/src="(\/_next\/static\/chunks\/[^"]*558[^"]*\.js)"/)?.[1]
  if (!chunkPath) throw new Error('chunk 558 not found on page')

  const js = (await http.get(BASE + chunkPath, { headers: H })).data

  const arr = [
    ...(js.match(/function p\(\)\{let e=\[([^\]]+)\]/)?.[1] || '').matchAll(/"([^"]*)"/g),
  ].map((m) => m[1])
  if (arr.length < 10) throw new Error('string table missing')

  const chk = Number(js.match(/if\((\d+)===e\)/)?.[1])
  const expr =
    js.match(/e=(-parseInt\(a\(\d+\)\)[^;]+?)(?:;if\(\d+===e\))/)?.[1] ||
    '-parseInt(a(469))/1*(parseInt(a(451))/2)+-parseInt(a(466))/3*(parseInt(a(455))/4)+-parseInt(a(465))/5*(parseInt(a(474))/6)+-parseInt(a(450))/7+-parseInt(a(468))/8+parseInt(a(454))/9+-parseInt(a(452))/10*(-parseInt(a(471))/11)'
  if (!chk) throw new Error('obfuscation pattern changed')

  const rotated = arr.slice()
  for (let i = 0; i < rotated.length; i++) {
    const a = (n) => rotated[n - 450]
    try {
      if (Function('a', `return ${expr}`)(a) === chk) break
    } catch {}
    rotated.push(rotated.shift())
  }

  const x = (n) => rotated[n - 450]
  const keyHex = `C5D58EF67A${x(456)}${x(464)}12`
  if (!/^[0-9A-Fa-f]{32}$/.test(keyHex)) throw new Error(`bad key derived: ${keyHex}`)

  const buf = Buffer.from(keyHex, 'hex')
  cset('key', buf)
  return buf
}

function decrypt(b64, key) {
  const buf = Buffer.from(b64, 'base64')
  const d = createDecipheriv('aes-128-cbc', key, buf.subarray(0, 16))
  return JSON.parse(Buffer.concat([d.update(buf.subarray(16)), d.final()]).toString())
}

// ---------- INFO (cacheada por URL) ----------
async function getInfo(url, key, tries = 8) {
  const ck = `info:${url}`
  const cached = cget(ck)
  if (cached) return cached

  let last
  for (let i = 0; i < tries; i++) {
    try {
      const cdnRes = await jfetch('https://media.savetube.vip/api/random-cdn')
      const cdn = cdnRes?.cdn
      if (!cdn) throw new Error('no cdn')

      const j = await jfetch(`https://${cdn}/v2/info`, { url })
      if (j?.status && j.data) {
        const data = decrypt(j.data, key)
        data._cdn = cdn
        cset(ck, data)
        return data
      }
      last = j?.message || 'info failed'
    } catch (e) {
      last = e.message || String(e)
    }
    await new Promise((r) => setTimeout(r, 400 + i * 350))
  }
  throw new Error(last || 'info failed')
}

// ---------- RESOLVE (sin enlace CDN, directo de /download) ----------
async function resolve(data, quality, type) {
  const list = (type === 'audio' ? data.audio_formats : data.video_formats) || []

  // SaveTube maneja: audio 92/128/256/320, video 144/240/360/480/720/1080
  const pick =
    quality === 'best'
      ? [...list].sort((a, b) => (+b.quality || 0) - (+a.quality || 0))[0]
      : list.find(
          (f) =>
            String(f.quality) === String(quality) ||
            String(f.label || '').includes(String(quality)),
        )

  if (!pick) throw new Error(`quality "${quality}" unavailable`)

  // Si el formato ya trae URL directa, usarla
  if (pick.url) return { ...pick, downloadUrl: pick.url }

  // Si no, pedir a /download (la respuesta ya trae downloadUrl)
  const cdn = data._cdn
  if (!cdn) throw new Error('cdn missing')

  const j = await jfetch(`https://${cdn}/download`, {
    downloadType: type === 'audio' ? 'audio' : 'video',
    quality: String(pick.quality ?? quality),
    key: data.key,
  })

  const link = j?.data?.downloadUrl
  if (!link) throw new Error(j?.message || 'resolve failed')
  return { ...pick, downloadUrl: link }
}

// ---------- ENDPOINT ----------
module.exports = function (app) {
  app.get('/dl/savetube', async (req, res) => {
    try {
      const { url, quality = 'best', type = 'audio' } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          message: 'Falta el parámetro ?url=',
        })
      }

      const videoId = (() => {
        try {
          const u = new URL(url)
          return u.hostname === 'youtu.be'
            ? u.pathname.slice(1)
            : u.searchParams.get('v') || u.pathname.split('/').pop()
        } catch {
          return null
        }
      })()

      if (!videoId || !/^[\w-]{11}$/.test(videoId)) {
        return res.status(400).json({
          status: false,
          message: 'URL de YouTube inválida',
        })
      }

      const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`
      const wantType = String(type).toLowerCase() === 'video' ? 'video' : 'audio'
      const wantQ = String(quality).toLowerCase()

      // Calidad por defecto según tipo
      const defaultQuality = wantType === 'audio' ? '128' : '360'
      const finalQ = wantQ === 'best' ? defaultQuality : wantQ

      // Caché de respuesta final
      const ckRes = `res:${youtubeUrl}:${wantType}:${finalQ}`
      const cachedRes = cget(ckRes)
      if (cachedRes) return res.json(cachedRes)

      const key = await fetchKey()
      const info = await getInfo(youtubeUrl, key)
      const fmt = await resolve(info, finalQ, wantType)

      if (!fmt.downloadUrl) {
        throw new Error('SaveTube no devolvió un enlace de descarga')
      }

      const payload = {
        status: true,
        data: {
          server: 'savetube',
          title: info.title,
          // size: la API de SaveTube no lo devuelve, se omite o queda null
          size: null,
          icon: info.thumbnail || null,
          duration: Number(info.duration) || 0,
          quality: fmt.quality,
          label: fmt.label,
          format: wantType,
          dl: fmt.downloadUrl,
        },
      }

      cset(ckRes, payload)
      return res.json(payload)
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'SaveTube falló',
      })
    }
  })
}