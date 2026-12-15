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

// ---------- helpers ----------

async function jfetch(url, body) {
  const r = await axios({
    url,
    method: body ? 'POST' : 'GET',
    headers: H,
    data: body ? JSON.stringify(body) : undefined,
    timeout: 30000,
    validateStatus: () => true,
  })
  if (r.status < 200 || r.status >= 300) {
    throw new Error(`${url} → ${r.status}`)
  }
  return r.data
}

async function fetchKey() {
  const html = (
    await axios.get(`${BASE}/youtube-video-downloader/`, {
      headers: H,
      timeout: 30000,
    })
  ).data
  const chunkPath =
    html.match(/src="(\/_next\/static\/chunks\/558-[^"]+\.js)"/)?.[1] ||
    html.match(/src="(\/_next\/static\/chunks\/[^"]*558[^"]*\.js)"/)?.[1]
  if (!chunkPath) throw new Error('chunk 558 not found on page')

  const js = (
    await axios.get(BASE + chunkPath, { headers: H, timeout: 30000 })
  ).data

  const arr = [
    ...(js.match(/function p\(\)\{let e=\[([^\]]+)\]/)?.[1] || '').matchAll(
      /"([^"]*)"/g,
    ),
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
  if (!/^[0-9A-Fa-f]{32}$/.test(keyHex)) {
    throw new Error(`bad key derived: ${keyHex}`)
  }
  return Buffer.from(keyHex, 'hex')
}

function decrypt(b64, key) {
  const buf = Buffer.from(b64, 'base64')
  const d = createDecipheriv('aes-128-cbc', key, buf.subarray(0, 16))
  return JSON.parse(
    Buffer.concat([d.update(buf.subarray(16)), d.final()]).toString(),
  )
}

async function randomCdn() {
  const r = await jfetch('https://media.savetube.vip/api/random-cdn')
  if (!r?.cdn) throw new Error('no cdn')
  return r.cdn
}

async function getInfo(url, key, tries = 8) {
  let last
  for (let i = 0; i < tries; i++) {
    try {
      const cdn = await randomCdn()
      const j = await jfetch(`https://${cdn}/v2/info`, { url })
      if (j?.status && j.data) {
        const data = decrypt(j.data, key)
        data._cdn = cdn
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

async function resolve(data, quality, type) {
  const list =
    (type === 'audio' ? data.audio_formats : data.video_formats) || []
  const pick =
    quality === 'best'
      ? [...list].sort((a, b) => (+b.quality || 0) - (+a.quality || 0))[0]
      : list.find(
          (f) =>
            String(f.quality) === String(quality) ||
            String(f.label || '').includes(String(quality)),
        )
  if (!pick) throw new Error(`quality "${quality}" unavailable`)
  if (pick.url) return { ...pick, downloadUrl: pick.url }

  const cdn = data._cdn || (await randomCdn())
  const j = await jfetch(`https://${cdn}/download`, {
    downloadType: type === 'audio' ? 'audio' : 'video',
    quality: String(pick.quality ?? quality),
    key: data.key,
  })
  const link = j?.data?.downloadUrl
  if (!link) throw new Error(j?.message || 'resolve failed')
  return { ...pick, downloadUrl: link }
}

// ---------- endpoint ----------

module.exports = function (app) {
  app.get('/dl/savetube', async (req, res) => {
    try {
      const {
        url,
        quality = 'best',
        expire = 60,
        plain = '',
      } = req.query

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
      const exp = Math.min(Math.max(parseInt(expire) || 60, 60), 3600)
      const wantQ = String(quality).toLowerCase()

      // 1) derivar key desde el frontend (sobrevive a rotaciones)
      const key = await fetchKey()

      // 2) info (con retry + CDN rotativo)
      const info = await getInfo(youtubeUrl, key)

      // 3) resolver formato de audio
      const fmt = await resolve(
        info,
        wantQ === 'best' ? '128' : wantQ,
        'audio',
      )

      if (!fmt.downloadUrl) {
        throw new Error('SaveTube no devolvió un enlace de descarga')
      }

      // 4) (opcional) re-empaquetar vía nexus-cloud para enlace con expiración
      let finalLink = fmt.downloadUrl
      try {
        const nexus = await axios.get(
          'https://nexus-cloud-3zf2.onrender.com/file',
          {
            params: { url: fmt.downloadUrl, expire: exp },
            timeout: 60000,
          },
        )
        if (nexus.data?.status && nexus.data?.data?.dl) {
          finalLink = nexus.data.data.dl
        }
      } catch {
        // si nexus falla, devolvemos el link directo de savetube
      }

      const payload = {
        status: true,
        data: {
          server: 'savetube',
          title: info.title,
          size: fmt.size || null,
          icon: info.thumbnail || null,
          duration: Number(info.duration) || 0,
          quality: fmt.quality,
          label: fmt.label,
          format: 'audio',
          dl: finalLink,
        },
      }

      if (plain) {
        const lines = [
          payload.data.title,
          `${payload.data.duration}s · ${payload.data.label || payload.data.quality}`,
          payload.data.dl,
        ]
        return res.type('text/plain').send(lines.join('\n'))
      }

      return res.json(payload)
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message || 'SaveTube falló',
      })
    }
  })
}