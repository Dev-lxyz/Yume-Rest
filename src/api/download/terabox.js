// src/api/download/terabox.js
const { randomBytes } = require('node:crypto')
const fs = require('node:fs')
const fsp = require('node:fs/promises')
const path = require('node:path')
const { Readable, Transform } = require('node:stream')
const { pipeline } = require('node:stream/promises')

const API_TDL = 'https://api.teraboxdl.site'
const TBX_DM = 'https://dm.terabox.app'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const DM_COMMON = { app_id: '250528', web: '1', channel: 'dubox', clienttype: '0' }
const QUALITY_CHAINS = {
  hd: ['M3U8_AUTO_1080', 'M3U8_AUTO_720', 'M3U8_AUTO_480'],
  sd: ['M3U8_AUTO_480', 'M3U8_AUTO_240'],
}
const ORIGINAL_ALIASES = new Set(['original', 'ori', 'asli', 'file'])
const RES_LABEL = { M3U8_AUTO_1080: '1080p', M3U8_AUTO_720: '720p', M3U8_AUTO_480: '480p', M3U8_AUTO_240: '240p', original: 'original' }
const VIDEO_EXT = /\.(mp4|mkv|avi|mov|flv|wmv|webm|m4v|3gp|ts)$/i
const IMAGE_EXT = /\.(jpe?g|png|gif|webp|bmp|jfif)$/i
const AUDIO_EXT = /\.(mp3|aac|flac|m4a|ogg|opus|wav|wma|amr)$/i
const REQ_TIMEOUT = 25000
const SIGN_TTL = 5 * 60_000
const TMP = path.join(process.cwd(), 'tmp_tbx')
if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true })

const fetchTimed = (url, opts = {}, ms = REQ_TIMEOUT) =>
  fetch(url, { ...opts, signal: opts.signal ?? AbortSignal.timeout(ms) })

function extractSurl(url) {
  const u = String(url || '').trim()
  if (!u) throw new Error('URL vacía')
  const m = u.match(/[?&]surl=([A-Za-z0-9_-]+)/) || u.match(/\/s\/([A-Za-z0-9_-]+)/)
  if (m) return m[1]
  throw new Error('No se pudo extraer surl (usa /s/xxx o ?surl=xxx)')
}
const bareSurl = s => s.surl.replace(/^1/, '')
const normalizeShareUrl = s => `https://1024terabox.com/s/${s.startsWith('1') ? s : `1${s}`}`
const logid = () => Date.now().toString(16).toUpperCase() + randomBytes(8).toString('hex').toUpperCase()
const cookieHeader = s => s.cookie ? { Cookie: s.cookie } : {}
const dmQuery = extra => new URLSearchParams({ ...DM_COMMON, ...extra, 'dp-logid': logid() }).toString()
const toRef = (file, defName) => typeof file === 'object' && file ? file : { fsid: String(file), name: defName(String(file)) }
const extOf = n => (String(n || '').match(/\.([a-z0-9]+)$/i) || [, 'bin'])[1].toLowerCase()
const WIN_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i
function sanitize(name, max = 120) {
  let s = String(name ?? '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().replace(/[. ]+$/, '')
  if (!s) s = 'file'
  if (WIN_RESERVED.test(s)) s = `_${s}`
  if (s.length > max) {
    const ext = path.extname(s).slice(0, 16)
    s = s.slice(0, max - ext.length) + ext
  }
  return s
}

async function apiTest(body) {
  const r = await fetchTimed(`${API_TDL}/api/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw new Error(`api/test HTTP ${r.status}`)
  const j = await r.json()
  if (j.status && j.status !== 'success') throw new Error(`api/test: ${j.message || j.status}`)
  const data = j.data || {}
  if (data.errno && data.errno !== 0) throw new Error(`terabox errno ${data.errno}: ${data.show_msg || data.errmsg || '(sin mensaje)'}`)
  return data
}

async function getShareInfo(url) {
  const surl = extractSurl(url)
  const shareUrl = normalizeShareUrl(surl)
  const data = await apiTest({ url: shareUrl })
  return {
    surl, url: shareUrl, originalUrl: String(url || '').trim(),
    shareId: String(data.share_id || ''), uk: String(data.uk || ''),
    sign: data.sign || '', cookie: data._active_cookie || '',
    title: data.title || 'Terabox share', dir: data.dir || '',
    totalSize: data.total_size_bytes || 0,
  }
}

function normalizeItem(f, parentDir) {
  const name = f.server_filename || f.filename || ''
  const p = f.path || (parentDir ? `${parentDir.replace(/\/$/, '')}/${name}` : `/${name}`)
  const it = {
    fsid: String(f.fs_id ?? f.fsid ?? ''), name,
    isdir: String(f.isdir ?? '0') === '1' || f.isdir === true,
    path: p, parentDir: (p.match(/^(.*)\/[^/]+$/) || [, ''])[1] || '',
    size: Number(f.size || 0), md5: f.md5 || '', category: Number(f.category || 0),
    thumbnail: (f.thumbs && (f.thumbs.url1 || f.thumbs.url3 || f.thumbs.url2)) || null,
    directLink: f.direct_link || f.dlink || null,
  }
  it.isVideo = !it.isdir && (it.category === 3 || VIDEO_EXT.test(it.name))
  it.isImage = !it.isdir && IMAGE_EXT.test(it.name)
  it.isAudio = !it.isdir && AUDIO_EXT.test(it.name)
  return it
}

async function listDir(share, { dir = '', page = 1 } = {}) {
  const body = { url: share.url }
  if (dir) body.dir = dir
  if (page > 1) body.page = page
  const data = await apiTest(body)
  return {
    items: (data.list || []).map(f => normalizeItem(f, dir || data.dir || '')),
    page: data.page || 1, hasMore: !!data.has_more,
    nextPage: data.next_page, totalSize: data.total_size_bytes || 0,
    folderZip: data.folder_download_url || null, title: data.title || share.title,
  }
}

async function getTree(share, maxDepth = 10) {
  const items = []
  const queue = [{ dir: '', depth: 0 }]
  const seen = new Set()
  for (let qi = 0; qi < queue.length; qi++) {
    const { dir, depth } = queue[qi]
    if (seen.has(dir)) continue
    seen.add(dir)
    let page = 1
    while (page <= 50) {
      const res = await listDir(share, { dir, page })
      for (const it of res.items) {
        items.push(it)
        if (it.isdir && depth + 1 < maxDepth) queue.push({ dir: it.path, depth: depth + 1 })
      }
      if (!res.hasMore) break
      page = res.nextPage > page ? res.nextPage : page + 1
    }
  }
  items.sort((a, b) => a.path.localeCompare(b.path))
  return {
    folders: items.filter(i => i.isdir).length,
    files: items.filter(i => !i.isdir).length,
    items, totalSize: items.reduce((s, i) => s + (i.isdir ? 0 : i.size), 0),
  }
}

async function getJsToken(share) {
  const r = await fetchTimed(`${TBX_DM}/sharing/link?surl=${bareSurl(share)}&clearCache=1`, {
    headers: { ...cookieHeader(share), 'User-Agent': UA, Accept: 'text/html' },
  })
  if (!r.ok) throw new Error(`share dm HTTP ${r.status}`)
  const text = await r.text()
  const m = text.match(/fn%28%22([0-9A-Fa-f]{100,})%22/)
  if (!m) throw new Error('jsToken no encontrado')
  return m[1]
}

async function getFreshSign(share, jsToken) {
  const qs = dmQuery({ jsToken, shorturl: normalizeShareUrl(share.surl).split('/s/')[1], dl: '1', root: '1' })
  const r = await fetchTimed(`${TBX_DM}/api/shorturlinfo?${qs}`, {
    headers: { ...cookieHeader(share), 'User-Agent': UA, Accept: 'application/json' },
  })
  if (!r.ok) throw new Error(`shorturlinfo HTTP ${r.status}`)
  const j = await r.json()
  if (j.errno !== 0) throw new Error(`shorturlinfo errno ${j.errno}`)
  return { sign: j.sign, timestamp: j.timestamp, shareid: j.shareid, uk: j.uk }
}

async function ensureAuth(share, force = false) {
  if (!force && share._auth && Date.now() - share._auth.ts < SIGN_TTL) return share._auth
  const jsToken = await getJsToken(share)
  const s = await getFreshSign(share, jsToken)
  share._auth = { jsToken, ...s, ts: Date.now() }
  return share._auth
}

async function fetchM3u8(share, fsid, type) {
  const auth = await ensureAuth(share)
  const qs = dmQuery({
    jsToken: auth.jsToken,
    shareid: auth.shareid || share.shareId,
    uk: auth.uk || share.uk,
    type, fid: fsid,
    sign: auth.sign || share.sign,
    timestamp: auth.timestamp || Math.floor(Date.now() / 1000),
  })
  const url = `${TBX_DM}/share/streaming?${qs}`
  try {
    const r = await fetchTimed(url, {
      headers: { ...cookieHeader(share), 'User-Agent': UA, Referer: `${TBX_DM}/sharing/link?surl=${bareSurl(share)}` },
    })
    if (r.ok) {
      const text = await r.text()
      if (text.startsWith('#EXTM3U')) return { text, url }
    }
  } catch {}
  return null
}

function parseM3u8(text, baseUrl) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  return {
    urls: lines.filter(l => !l.startsWith('#')).map(l => new URL(l, baseUrl).href),
    isMaster: lines.some(l => l.startsWith('#EXT-X-STREAM-INF')),
    encrypted: lines.some(l => l.startsWith('#EXT-X-KEY') && !/METHOD=NONE/i.test(l)),
  }
}

async function pMap(items, limit, fn) {
  const results = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker))
  return results
}

async function downloadToFile(url, dest, { headers = {}, idleTimeoutMs = 60000 } = {}) {
  await fsp.mkdir(path.dirname(dest), { recursive: true })
  const tmp = `${dest}.part`
  const ac = new AbortController()
  let idle
  const bump = () => { clearTimeout(idle); idle = setTimeout(() => ac.abort(), idleTimeoutMs) }
  bump()

  try {
    const r = await fetchTimed(url, { headers: { 'User-Agent': UA, ...headers }, signal: ac.signal })
    if (!r.ok || !r.body) throw new Error(`HTTP ${r.status}`)
    let written = 0
    const counter = new Transform({
      transform(chunk, _enc, cb) { written += chunk.length; bump(); cb(null, chunk) },
    })
    await pipeline(Readable.fromWeb(r.body), counter, fs.createWriteStream(tmp))
    if (!written) throw new Error('body vacío')
    await fsp.rename(tmp, dest)
    return written
  } finally {
    clearTimeout(idle)
  }
}

async function downloadVideo(share, file, { quality = 'original', out = null, concurrent = 6 } = {}) {
  const ref = toRef(file, id => `video_${id}`)
  const fname = ref.name || `video_${ref.fsid}`
  const mode = String(quality).toLowerCase()
  const dest = path.join(TMP, sanitize(out || fname))

  if (ORIGINAL_ALIASES.has(mode) && ref.directLink) {
    try {
      const bytes = await downloadToFile(ref.directLink, dest, { headers: { Referer: `${TBX_DM}/` } })
      return { path: dest, filename: path.basename(dest), bytes, format: extOf(fname), quality: 'original', source: 'direct' }
    } catch {
      return downloadVideo(share, file, { quality: 'hd', out, concurrent })
    }
  }

  const chain = QUALITY_CHAINS[mode] || QUALITY_CHAINS.hd
  let playlist = null, usedType = null
  for (const q of chain) {
    playlist = await fetchM3u8(share, ref.fsid, q)
    if (playlist) { usedType = q; break }
  }
  if (!playlist) throw new Error(`streaming no disponible fsid ${ref.fsid}`)

  const { urls, isMaster, encrypted } = parseM3u8(playlist.text, playlist.url)
  if (!urls.length) throw new Error('m3u8 sin segmentos')
  if (isMaster || encrypted) throw new Error('playlist master/cifrada no soportada')

  const base = sanitize(out || fname).replace(/\.[a-z0-9]+$/i, '')
  const segDir = path.join(TMP, `.${base}.${usedType}.parts`)
  await fsp.mkdir(segDir, { recursive: true })
  const segPaths = urls.map((_, i) => path.join(segDir, `${String(i).padStart(6, '0')}.ts`))

  await pMap(urls, concurrent, async (url, i) => {
    const exists = await fsp.access(segPaths[i]).then(() => true, () => false)
    if (!exists) await downloadToFile(url, segPaths[i], { headers: { Referer: `${TBX_DM}/` }, idleTimeoutMs: 30000 })
  })

  const tsPath = path.join(TMP, `${base}.ts`)
  const outStream = fs.createWriteStream(tsPath)
  for (const f of segPaths) await pipeline(fs.createReadStream(f), outStream, { end: false })
  outStream.end()
  await new Promise(res => outStream.once('finish', res))
  await fsp.rm(segDir, { recursive: true, force: true })

  return {
    path: tsPath, filename: path.basename(tsPath),
    bytes: (await fsp.stat(tsPath)).size, format: 'ts',
    quality: RES_LABEL[usedType] || usedType, streamType: usedType,
    segments: urls.length,
  }
}

async function downloadAny(share, file, { quality = 'original' } = {}) {
  const ref = toRef(file, id => `file_${id}`)
  const fname = ref.name || `file_${ref.fsid}`
  const dest = path.join(TMP, sanitize(fname))

  if (ref.isVideo) return downloadVideo(share, file, { quality })

  if (ref.directLink) {
    const bytes = await downloadToFile(ref.directLink, dest, { headers: { Referer: `${TBX_DM}/` } })
    return { path: dest, filename: path.basename(dest), bytes, format: extOf(fname), quality: 'original', source: 'direct' }
  }
  throw new Error('directLink no disponible para este archivo')
}

module.exports = function (app) {
  app.get('/dl/terabox', async (req, res) => {
    try {
      const { url, fsid, quality = 'hd' } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const share = await getShareInfo(url)

      // MODO 1: listado (sin fsid)
      if (!fsid) {
        const tree = await getTree(share, 10)
        return res.json({
          status: true,
          data: {
            server: 'terabox',
            surl: share.surl,
            title: share.title,
            totalSize: share.totalSize,
            folders: tree.folders,
            files: tree.files,
            items: tree.items.map(i => ({
              fsid: i.fsid, name: i.name, path: i.path,
              isdir: i.isdir, size: i.size,
              type: i.isVideo ? 'video' : i.isImage ? 'image' : i.isAudio ? 'audio' : i.isdir ? 'folder' : 'file',
              thumbnail: i.thumbnail,
              directLink: i.directLink,
            })),
          },
        })
      }

      // MODO 2: descarga (con fsid)
      const tree = await getTree(share, 10)
      const file = tree.items.find(i => i.fsid === String(fsid))
      if (!file) return res.status(404).json({ status: false, message: 'fsid no encontrado' })
      if (file.isdir) return res.status(400).json({ status: false, message: 'fsid es carpeta, no archivo' })

      const out = await downloadAny(share, file, { quality: String(quality).toLowerCase() })

      return res.json({
        status: true,
        data: {
          server: 'terabox',
          name: file.name,
          fsid: file.fsid,
          type: file.isVideo ? 'video' : file.isImage ? 'image' : file.isAudio ? 'audio' : 'file',
          size: out.bytes,
          format: out.format,
          quality: out.quality || 'original',
          streamType: out.streamType || null,
          file: out.filename,
          dl: `file://${out.path}`,
        },
      })
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })
}