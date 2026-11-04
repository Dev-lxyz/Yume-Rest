const { createHash } = require('node:crypto')
const { inflateRawSync } = require('node:zlib')
const vm = require('node:vm')

const base = 'https://embed.dlsrv.online'
const check = 'https://check.dlsrv.online'
const ua =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Mobile Safari/537.36'

const quals = {
  mp4: [720, 1080, 480, 360, 240, 144],
  mp3: [320, 256, 192, 128]
}

const rdStatus = new Set([301, 302, 303, 307, 308])
const retryAble = /HTTP (401|403|429|5\d\d)/

const hdr = {
  'User-Agent': ua,
  'sec-ch-ua': '"Google Chrome";v="155", "Chromium";v="155", "Not(A:Brand";v="24"',
  'sec-ch-ua-mobile': '?1',
  'sec-ch-ua-platform': '"Android"',
  'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7,ms;q=0.6,vi;q=0.5,ru;q=0.4'
}

const navHdr = {
  Accept:
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/jxl,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
  'upgrade-insecure-requests': '1',
  'sec-fetch-site': 'cross-site',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-dest': 'iframe',
  referer: 'https://ssyoutube.me/'
}

const apiHdr = {
  origin: base,
  'sec-fetch-site': 'same-origin',
  'sec-fetch-mode': 'cors',
  'sec-fetch-dest': 'empty'
}

const dlHdr = {
  ...hdr,
  Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
  'sec-fetch-site': 'same-site',
  'sec-fetch-mode': 'navigate',
  'sec-fetch-dest': 'document'
}

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))

function addCookie(jar, res) {
  let set = []
  try {
    if (typeof res?.headers?.getSetCookie === 'function') {
      set = res.headers.getSetCookie()
    }
    if (!set.length) {
      const raw = res?.headers?.get?.('set-cookie')
      if (raw) set = [raw]
    }
  } catch {}
  if (!set.length) return jar
  const map = new Map((jar ? jar.split('; ') : []).map((p) => p.split('=')))
  for (const c of set) {
    const p = c.split(';')[0].trim()
    const i = p.indexOf('=')
    if (i > 0) map.set(p.slice(0, i), p.slice(i + 1))
  }
  return [...map].map(([k, v]) => `${k}=${v}`).join('; ')
}

function getId(input) {
  const s = String(input ?? '').trim()
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s
  const pat = [
    /[?&]v=([A-Za-z0-9_-]{11})/,
    /youtu\.be\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/embed\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/shorts\/([A-Za-z0-9_-]{11})/,
    /youtube\.com\/live\/([A-Za-z0-9_-]{11})/,
    /\/([A-Za-z0-9_-]{11})(?:[?/#]|$)/
  ]
  for (const p of pat) {
    const m = s.match(p)
    if (m) return m[1]
  }
  throw new Error(`No es un link de YouTube válido: ${input}`)
}

function sortQ(fmt, want) {
  const n = Number(want)
  const list = [...new Set([n, ...quals[fmt]])].filter((q) => q > 0 && Number.isFinite(q))
  return list.sort((a, b) => Math.abs(a - n) - Math.abs(b - n) || b - a)
}

function rnd(seed, len) {
  let st = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    st ^= seed.charCodeAt(i)
    st += (st << 1) + (st << 4) + (st << 7) + (st << 8) + (st << 24)
  }
  let v = st >>> 0
  let out = ''
  while (out.length < len) {
    v ^= v << 13
    v ^= v >>> 17
    v ^= v << 5
    out += (v >>> 0).toString(16).padStart(8, '0')
  }
  return out.substring(0, len)
}

function pow(salt, target, max = 20000000) {
  const bits = 4 * target.length
  const full = Math.floor(bits / 8)
  const rest = bits % 8
  const pad = target.length % 2 === 0 ? target : `${target}0`
  const want = new Uint8Array(pad.length / 2)
  for (let i = 0; i < want.length; i++) want[i] = parseInt(pad.substring(2 * i, 2 * i + 2), 16)
  const mask = rest > 0 ? (255 << (8 - rest)) & 255 : 0
  for (let n = 0; n < max; n++) {
    const d = new Uint8Array(createHash('sha256').update(`${salt}${n}`).digest())
    let ok = true
    for (let i = 0; i < full; i++) {
      if (d[i] !== want[i]) {
        ok = false
        break
      }
    }
    if (ok && rest > 0 && (d[full] & mask) !== (want[full] & mask)) ok = false
    if (ok) return n
  }
  return null
}

function Node3(data) {
  this.nodeType = 3
  this.data = data
}
function EvTarget() {}
function El() {}
function Win() {}
function Doc() {}
function Nav() {}
function Nod() {}
function Mime() {}
function MimeArr() {}

function Ev(type, opt) {
  this.type = type
  this.detail = opt && opt.detail
}

El.prototype = Object.create(EvTarget.prototype)
Win.prototype = Object.create(EvTarget.prototype)
Doc.prototype = Object.create(EvTarget.prototype)
Nav.prototype = Object.create(EvTarget.prototype)
El.prototype[Symbol.toStringTag] = 'HTMLDivElement'
Win.prototype[Symbol.toStringTag] = 'Window'
Doc.prototype[Symbol.toStringTag] = 'HTMLDocument'
Nav.prototype[Symbol.toStringTag] = 'Navigator'
Nod.prototype[Symbol.toStringTag] = 'Node'

Object.defineProperties(El.prototype, {
  children: { get() { return this.childNodes.filter((n) => n.nodeType === 1) } },
  lastElementChild: { get() { const c = this.children; return c.length ? c[c.length - 1] : null } },
  textContent: {
    get() { return this.childNodes.map((n) => (n.nodeType === 3 ? n.data : n.textContent)).join('') },
    set(v) { this.childNodes = String(v) === '' ? [] : [new Node3(v)] }
  },
  innerText: {
    get() { return this.textContent },
    set(v) { this.childNodes = [new Node3(String(v))] }
  }
})

Object.assign(El.prototype, {
  appendChild(n) { n.parentNode = this; this.childNodes.push(n); return n },
  removeChild(n) {
    const i = this.childNodes.indexOf(n)
    if (i >= 0) this.childNodes.splice(i, 1)
    n.parentNode = null
    return n
  },
  addEventListener(t, cb) {
    if (!this._ev) this._ev = new Map()
    if (!this._ev.has(t)) this._ev.set(t, [])
    this._ev.get(t).push(cb)
  },
  removeEventListener(t, cb) {
    const l = (this._ev && this._ev.get(t)) || []
    const i = l.indexOf(cb)
    if (i >= 0) l.splice(i, 1)
  },
  dispatchEvent(e) {
    e.target = this
    e.currentTarget = this
    for (const cb of [...((this._ev && this._ev.get(e.type)) || [])]) cb(e)
    return true
  },
  getAttributeNames() { return [] }
})

function el(tag) {
  const e = Object.create(El.prototype)
  e.tagName = String(tag).toUpperCase()
  e.nodeType = 1
  e.childNodes = []
  e.parentNode = null
  e.style = {}
  return e
}

const stackBad = ['node:internal', 'moduleEvaluation', 'loadAndEvaluateModule', 'file:///', '[eval]', '(native:']

function FakeErr(msg) {
  const e = new Error(msg)
  const lines = String(e.stack ?? '').split('\n').filter((l) => !stackBad.some((b) => l.includes(b)))
  const clean = lines.length ? lines.join('\n') : String(e.stack).split('\n')[0]
  delete e.stack
  Object.defineProperty(e, 'stack', { value: clean, configurable: true, writable: true })
  Object.setPrototypeOf(e, FakeErr.prototype)
  return e
}
FakeErr.prototype = Object.create(Error.prototype)
FakeErr.prototype.name = 'Error'

function fakeBrowser() {
  const inbox = []
  const doc = Object.create(Doc.prototype)
  const html = el('html')
  const body = el('body')
  html.appendChild(body)
  Object.defineProperties(doc, {
    body: { value: body, enumerable: true },
    documentElement: { value: html, enumerable: true }
  })
  doc.createElement = el
  doc.createTextNode = (t) => new Node3(t)

  const nav = Object.create(Nav.prototype)
  const mimes = new MimeArr()
  const plugs = new MimeArr()
  Object.defineProperties(Nav.prototype, {
    userAgent: { get: () => ua, configurable: true },
    productSub: { get: () => '20030107', configurable: true },
    mimeTypes: { get: () => mimes, configurable: true },
    plugins: { get: () => plugs, configurable: true },
    language: { get: () => 'id-ID', configurable: true },
    languages: { get: () => ['id-ID', 'en-US'], configurable: true },
    hardwareConcurrency: { get: () => 8, configurable: true }
  })

  const parent = { postMessage: (m) => inbox.push(m) }

  const box = {
    document: doc, navigator: nav, parent, Error: FakeErr,
    HTMLElement: El, Window: Win, Document: Doc, Navigator: Nav,
    EventTarget: EvTarget, CustomEvent: Ev, Node: Nod, MimeType: Mime, MimeTypeArray: MimeArr,
    location: { href: `${base}/v1/full`, origin: base },
    setTimeout, clearTimeout, setInterval, clearInterval,
    console: { log() {}, warn() {}, error() {}, debug() {} },
    postMessage: (m) => inbox.push(m)
  }

  const ctx = vm.createContext(box)
  const g = vm.runInContext('globalThis', ctx)
  Object.setPrototypeOf(g, Win.prototype)
  for (const k of ['window', 'self', 'top']) {
    Object.defineProperty(g, k, { value: g, configurable: true, enumerable: true, writable: true })
  }
  Object.defineProperty(g, Symbol.toStringTag, { value: 'Window', configurable: true })
  doc.defaultView = g
  g.parent = parent
  return { ctx, inbox, win: g }
}

async function runInstr(b64) {
  const src = inflateRawSync(Buffer.from(b64, 'base64')).toString('utf8')
  const { ctx, inbox, win } = fakeBrowser()
  await new Promise((ok, fail) => {
    try {
      new vm.Script(src, { filename: 'instr.js' }).runInContext(ctx)
      if (typeof win.onload === 'function') Promise.resolve(win.onload()).then(ok, fail)
      else setTimeout(ok, 2000)
    } catch (e) { fail(e) }
  })
  const msg = inbox.find((m) => m && m.type === 'cap:instr')
  if (!msg) throw new Error('instrumentation: entorno detectado como bot')
  if (msg.blocked) throw new Error(`instrumentation: blocked (${msg.blockReason || 'bot'})`)
  return msg.result
}

async function findSk(id) {
  const page = await fetch(`${base}/v1/full?videoId=${id}`, {
    method: 'GET',
    headers: { ...hdr, ...navHdr },
    redirect: 'follow'
  })
  if (!page.ok) throw new Error(`página embed: HTTP ${page.status}`)
  const html = await page.text()
  let jar = addCookie('', page)

  const q = [...new Set([...html.matchAll(/\/_next\/static\/chunks\/[A-Za-z0-9_.-]+\.js/g)].map((m) => m[0]))]
  const done = new Set()

  for (let d = 0; d < 3 && q.length; d++) {
    const next = []
    for (const c of q) {
      if (done.has(c)) continue
      done.add(c)
      const r = await fetch(`${base}${c}`, {
        headers: { ...hdr, referer: `${base}/`, 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'no-cors', 'sec-fetch-dest': 'script' }
      })
      if (!r.ok) continue
      const js = await r.text()
      const m = js.match(/check\.dlsrv\.online\/([0-9a-f]{10})\//)
      if (m) return { sk: m[1], jar }
      for (const n of js.matchAll(/static\/chunks\/([A-Za-z0-9_.-]+\.js)/g))
        next.push(`/_next/static/chunks/${n[1]}`)
    }
    q.length = 0
    q.push(...next.filter((c) => !done.has(c)))
  }
  throw new Error('sk no encontrado')
}

async function newSession(id) {
  const t0 = Date.now()
  const { sk, jar } = await findSk(id)

  const chalRes = await fetch(`${check}/${sk}/challenge`, {
    method: 'POST',
    headers: { ...hdr, ...apiHdr, 'sec-fetch-site': 'same-site', Cookie: jar }
  })
  if (!chalRes.ok) throw new Error(`challenge: HTTP ${chalRes.status}`)
  const chal = await chalRes.json()

  const instr = chal.instrumentation ? await runInstr(chal.instrumentation) : null

  const { c, s, d } = chal.challenge
  const sol = []
  for (let i = 1; i <= c; i++) {
    const n = pow(rnd(`${chal.token}${i}`, s), rnd(`${chal.token}${i}d`, d))
    if (n === null) throw new Error(`pow #${i} falló`)
    sol.push(n)
  }

  const redRes = await fetch(`${check}/${sk}/redeem`, {
    method: 'POST',
    headers: { ...hdr, ...apiHdr, 'sec-fetch-site': 'same-site', 'Content-Type': 'application/json', Cookie: jar },
    body: JSON.stringify({ token: chal.token, solutions: sol, instr })
  })
  const red = await redRes.json().catch(() => ({}))
  if (!redRes.ok || !red.success) throw new Error(`redeem: HTTP ${redRes.status} ${JSON.stringify(red)}`)

  const verRes = await fetch(`${base}/api/verify`, {
    method: 'POST',
    headers: { ...hdr, ...apiHdr, 'Content-Type': 'application/json', referer: `${base}/v1/full?videoId=${id}`, Cookie: jar },
    body: JSON.stringify({ capToken: red.token })
  })
  if (!verRes.ok) throw new Error(`verify: HTTP ${verRes.status}`)
  const ver = await verRes.json()
  if (!ver.token) throw new Error(`verify: token ausente ${JSON.stringify(ver)}`)

  const tok = ver.token
  let ck = addCookie(jar, verRes)

  const touchRes = await fetch(`${base}/api/session/touch`, {
    method: 'POST',
    headers: { ...hdr, ...apiHdr, 'Content-Type': 'application/json', authorization: `Bearer ${tok}`, referer: `${base}/v1/full?videoId=${id}`, Cookie: ck },
    body: JSON.stringify({ videoId: id })
  })
  const touch = await touchRes.json().catch(() => ({}))
  if (!touchRes.ok || !touch.ok) throw new Error(`touch: HTTP ${touchRes.status} ${JSON.stringify(touch)}`)

  return { sk, cap: red.token, tok, jar: addCookie(ck, touchRes), ms: Date.now() - t0 }
}

async function getStream(ses, id, fmt, q) {
  const r = await fetch(`${base}/api/download/${fmt === 'mp4' ? 'mp4' : 'mp3'}`, {
    method: 'POST',
    headers: { ...hdr, ...apiHdr, 'Content-Type': 'application/json', authorization: `Bearer ${ses.tok}`, referer: `${base}/v1/full?videoId=${id}`, Cookie: ses.jar },
    body: JSON.stringify({ videoId: id, format: fmt, quality: q })
  })
  if (!r.ok) throw new Error(`api/download/${fmt}: HTTP ${r.status}`)
  const p = await r.json()
  if (!p.url) throw new Error(`api/download/${fmt}: ${JSON.stringify(p)}`)
  if (p.status !== 'tunnel') return null
  return p
}

async function resolve(url) {
  const hop = await fetch(url, { method: 'GET', redirect: 'manual', headers: dlHdr })

  let to = url
  if (rdStatus.has(hop.status)) {
    const loc = hop.headers.get('location')
    if (!loc) throw new Error(`tunnel: redirect ${hop.status} sin location`)
    to = loc
  } else if (!hop.ok) {
    throw new Error(`tunnel: HTTP ${hop.status}`)
  }

  let p = await fetch(to, { method: 'HEAD', redirect: 'follow', headers: dlHdr })
  if (!p.ok || !p.headers.get('content-type')) {
    p = await fetch(to, { method: 'GET', redirect: 'follow', headers: dlHdr })
    if (p.body) {
      try {
        if (typeof p.body.cancel === 'function') await p.body.cancel()
        else if (typeof p.body.destroy === 'function') p.body.destroy()
      } catch {}
    }
  }
  if (!p.ok) throw new Error(`probe stream: HTTP ${p.status}`)

  const ct = p.headers.get('content-type') || 'application/octet-stream'
  if (/^text\/|^application\/(json|xhtml)/i.test(ct)) throw new Error(`no es media: ${ct}`)

  const disp = p.headers.get('content-disposition') || ''
  const len = p.headers.get('content-length')

  return {
    url: p.url || to,
    ct,
    len: len ? Number(len) : null,
    mb: len ? Number((Number(len) / 1048576).toFixed(2)) : null,
    name: (disp.match(/filename="?([^";]+)"?/) || [])[1] || null
  }
}

async function ytdl(link, type = 'audio', preferredQuality = null) {
  const isVid = /^(video|mp4)$/i.test(String(type ?? 'audio'))
  const kind = isVid ? 'video' : 'audio'
  const fmt = isVid ? 'mp4' : 'mp3'
  const fav = preferredQuality ?? (isVid ? 720 : 320)
  const id = getId(link)
  const urut = sortQ(fmt, fav)
  const t0 = Date.now()
  const coba = []
  let ses = null

  for (const q of urut) {
    let err = null
    for (let up = 1; up <= 2; up++) {
      try {
        if (!ses) ses = await newSession(id)
        const st = await getStream(ses, id, fmt, q)
        if (!st) { err = 'proveedor no da tunnel'; break }
        const s = await resolve(st.url)
        return {
          ok: true,
          link,
          videoId: id,
          type: kind,
          minta: { type: kind, quality: fav },
          dapet: { type: kind, quality: q, fallback: q !== fav, ket: q !== fav ? `${fav} no disponible, se usa ${q}` : null },
          stream: {
            url: s.url,
            tunnel: st.url,
            name: s.name || st.filename || null,
            ct: s.ct,
            len: s.len,
            mb: s.mb
          },
          sesi: { status: st.status, sk: ses.sk, cap: ses.cap, tok: ses.tok },
          coba,
          ms: { total: Date.now() - t0, sesi: ses.ms }
        }
      } catch (e) {
        err = e.message
        if (!retryAble.test(err)) break
        ses = null
        await wait(2000 * up)
      }
    }
    coba.push({ fmt, q, ok: false, err })
    ses = isVid ? null : ses
    await wait(1000)
  }

  return {
    ok: false,
    link,
    videoId: id,
    type: kind,
    minta: { type: kind, quality: fav },
    err: `${kind} no disponible en calidad [${urut.join(', ')}]`,
    coba,
    ms: Date.now() - t0
  }
}

/* ============================================================
   ENDPOINTS
   ============================================================ */

const toData = (r) => ({
  title: r.stream.name || null,
  thumbnail: `https://i.ytimg.com/vi/${r.videoId}/maxresdefault.jpg`,
  format: r.dapet.quality,
  size: r.stream.mb != null ? `${r.stream.mb} MB` : null,
  bytes: r.stream.len,
  download_url: r.stream.url,
  videoId: r.videoId,
  type: r.dapet.type,
  fallback: r.dapet.fallback,
  tunnel: r.stream.tunnel,
  content_type: r.stream.ct
})

module.exports = function (app) {
  /* ---- VIDEO (quality obligatorio) ---- */
  app.get('/download/ytmp4-dlsrv', async (req, res) => {
    const { url, quality } = req.query

    if (!url) {
      return res.status(400).json({ status: false, message: 'Falta el parámetro url' })
    }
    if (!/youtu\.?be/.test(url) && !/^[A-Za-z0-9_-]{11}$/.test(url)) {
      return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })
    }
    if (!quality) {
      return res.status(400).json({
        status: false,
        message: 'El parámetro quality es obligatorio para video',
        valid_qualities: quals.mp4
      })
    }
    const q = Number(quality)
    if (!quals.mp4.includes(q)) {
      return res.status(400).json({
        status: false,
        message: `Calidad inválida: "${quality}"`,
        valid_qualities: quals.mp4
      })
    }

    try {
      const r = await ytdl(url, 'video', q)
      if (!r.ok) {
        return res.status(502).json({
          status: false,
          message: r.err,
          attempts: r.coba
        })
      }
      res.json({ status: true, data: toData(r) })
    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })

  /* ---- AUDIO (quality opcional, random si falta) ---- */
  app.get('/download/ytmp3-dlsrv', async (req, res) => {
    const { url, quality } = req.query

    if (!url) {
      return res.status(400).json({ status: false, message: 'Falta el parámetro url' })
    }
    if (!/youtu\.?be/.test(url) && !/^[A-Za-z0-9_-]{11}$/.test(url)) {
      return res.status(400).json({ status: false, message: 'URL de YouTube inválida' })
    }

    let q
    if (quality) {
      q = Number(quality)
      if (!quals.mp3.includes(q)) {
        return res.status(400).json({
          status: false,
          message: `Calidad de audio inválida: "${quality}"`,
          valid_qualities: quals.mp3
        })
      }
    } else {
      q = quals.mp3[Math.floor(Math.random() * quals.mp3.length)]
    }

    try {
      const r = await ytdl(url, 'audio', q)
      if (!r.ok) {
        return res.status(502).json({
          status: false,
          message: r.err,
          attempts: r.coba
        })
      }
      res.json({ status: true, data: toData(r) })
    } catch (e) {
      res.status(500).json({ status: false, message: e.message })
    }
  })
}