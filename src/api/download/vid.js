// src/api/download/vidssave.js
const crypto = require('node:crypto')
const { Impit } = require('impit')

const API_ORIGIN = 'https://api.vidssave.com'
const API_PREFIX = '/api/contentsite_api'
const STREAM_PREFIX = '/sse/contentsite_api'
const AUTH_CODE = '4c9b7d21'
const STREAM_AUTH = '20250901majwlqo'
const HOST_DOMAIN = 'api-ak.vidssave.com'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36'
const CIPHER_KEYS = ['4c9b7d2e'.repeat(3) + '4c9b7d21', 'rz18efAXUbdiaO7k']

const HEADERS = {
  'User-Agent': UA,
  'Accept': 'application/json, text/plain, */*',
  'Accept-Language': 'en-US,en;q=0.9',
  'Origin': 'https://vidssave.com',
  'Referer': 'https://vidssave.com/',
  'Content-Type': 'application/x-www-form-urlencoded',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'same-site',
}

const impit = new Impit({ browser: 'chrome' })

function unpackData(raw) {
  if (raw && typeof raw === 'object') return raw
  if (typeof raw !== 'string') return raw
  const t = raw.trim()
  if (!t) return raw
  if (t.startsWith('{') || t.startsWith('[')) {
    try { return JSON.parse(t) } catch {}
  }
  for (const secret of CIPHER_KEYS) {
    try {
      const key = Buffer.from(secret, 'utf8')
      const iv = Buffer.from(secret.slice(0, 16), 'utf8')
      const d = crypto.createDecipheriv('aes-256-cbc', key, iv)
      d.setAutoPadding(false)
      const buf = Buffer.concat([d.update(Buffer.from(t, 'base64')), d.final()])
      const text = buf.toString('utf8').replace(/\0+$/, '').trim()
      const i = text.search(/[\{\[]/)
      const clean = i >= 0 ? text.slice(i) : text
      if (clean.startsWith('{') || clean.startsWith('[')) return JSON.parse(clean)
    } catch {}
  }
  return raw
}

async function postForm(routePath, fields) {
  const r = await impit.fetch(`${API_ORIGIN}${API_PREFIX}${routePath}`, {
    method: 'POST',
    headers: HEADERS,
    body: new URLSearchParams(fields).toString(),
  })
  if (!r.ok) {
    const t = await r.text().catch(() => '')
    const e = new Error(`HTTP ${r.status}${t ? ': ' + t.slice(0, 200) : ''}`)
    e.status = r.status
    throw e
  }
  const raw = await r.text()
  try { return JSON.parse(raw) } catch { return unpackData(raw) }
}

async function inspectMedia(mediaUrl) {
  const body = await postForm('/media/parse', {
    hostname: 'vidssave.com',
    auth: AUTH_CODE,
    domain: HOST_DOMAIN,
    origin: 'source',
    link: mediaUrl,
  })
  const decoded = unpackData(body?.data ?? body)

  if (body && typeof body === 'object' && body.status !== undefined && body.status !== 1 && !decoded?.resources) {
    throw new Error(body.msg || body.status_code || 'No se pudo obtener el detalle')
  }

  const list = Array.isArray(decoded?.resources)
    ? decoded.resources
    : Array.isArray(decoded?.formats) ? decoded.formats : []

  const resources = list.map((item, idx) => {
    const fmt = item.format || item.ext || ''
    const type = item.type || (['mp3', 'm4a', 'wav', 'aac', 'ogg'].includes(String(fmt).toLowerCase()) ? 'audio' : 'video')
    return {
      resource_id: item.resource_id ?? item.id ?? idx + 1,
      quality: item.quality || item.label || item.resolution || '',
      format: fmt,
      type,
      size: item.size || 0,
      download_url: item.download_url || item.url || null,
      resource_content: item.resource_content || item.request || null,
    }
  })

  return {
    id: decoded?.id || null,
    title: decoded?.title || '',
    thumbnail: decoded?.thumbnail || '',
    duration: decoded?.duration || 0,
    resources,
  }
}

async function readSse(taskId) {
  const u = new URL(`${API_ORIGIN}${STREAM_PREFIX}/media/download_query`)
  u.search = new URLSearchParams({
    auth: STREAM_AUTH, domain: HOST_DOMAIN,
    task_id: taskId, download_domain: 'vidssave.com', origin: 'content_site',
  }).toString()

  const r = await impit.fetch(u, {
    headers: {
      'User-Agent': UA,
      'Accept': 'text/event-stream',
      'Referer': 'https://vidssave.com/',
    },
  })
  if (!r.ok) return null
  const text = await r.text()
  for (const line of text.split(/\r?\n/)) {
    const l = line.trim()
    if (!l.startsWith('data:')) continue
    try {
      const p = JSON.parse(l.slice(5).trim())
      const c = p?.download_link || p?.url || p?.data?.download_link
      if (c) return c
    } catch {}
  }
  return null
}

async function resolveResource(res, opts = {}) {
  if (res.download_url) return { download_link: res.download_url, direct_url: res.download_url }
  if (!res.resource_content) return { download_link: null, direct_url: null }

  const fields = {
    hostname: 'vidssave.com', auth: AUTH_CODE, domain: HOST_DOMAIN,
    request: res.resource_content, no_encrypt: '1',
  }
  if (opts.outputFormat) fields.output = opts.outputFormat

  let rj
  try { rj = await postForm('/media/download', fields) }
  catch { return { download_link: null, direct_url: null } }

  const task = unpackData(rj?.data ?? rj)
  let link = task?.download_link || task?.url || null
  if (!link && task?.task_id) link = await readSse(task.task_id)
  if (!link) return { download_link: null, direct_url: null }

  let direct = link
  try {
    const probe = await impit.fetch(link, {
      headers: { 'User-Agent': UA, 'Referer': 'https://vidssave.com/' },
      redirect: 'manual',
    })
    const loc = probe.headers.get('location')
    if (loc) direct = loc
  } catch {}
  return { download_link: link, direct_url: direct }
}

async function processMedia(url, opts = {}) {
  const info = await inspectMedia(url)
  if (!info.resources.length) throw new Error('Sin formatos disponibles')

  let targets = info.resources
  if (opts.mode === 'quality' && opts.quality) {
    const w = String(opts.quality).trim().toLowerCase()
    const wNoP = w.replace(/p$/i, '')
    const matched = info.resources.filter(it => {
      const q = String(it.quality || '').toLowerCase()
      const qNoP = q.replace(/p$/i, '')
      const f = String(it.format || '').toLowerCase()
      return q === w || qNoP === wNoP || f === w
    })
    if (!matched.length) throw new Error(`Calidad "${opts.quality}" no encontrada`)
    targets = matched
  }

  const resolved = await Promise.all(targets.map(async it => {
    const l = await resolveResource(it, opts)
    return {
      resource_id: it.resource_id,
      quality: it.quality,
      format: it.format,
      type: it.type,
      size: it.size,
      download_link: l.download_link,
      direct_url: l.direct_url,
    }
  }))

  return {
    url, mode: opts.mode || 'all',
    id: info.id, title: info.title,
    thumbnail: info.thumbnail, duration: info.duration,
    video: resolved.filter(r => r.type === 'video'),
    audio: resolved.filter(r => r.type === 'audio'),
  }
}

module.exports = function (app) {

  app.get('/vidssave', async (req, res) => {
    try {
      const { url, quality } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      let valid = false
      try { const u = new URL(url); valid = u.protocol === 'http:' || u.protocol === 'https:' } catch {}
      if (!valid) return res.status(400).json({ status: false, message: 'URL inválida' })

      const opts = quality
        ? { mode: 'quality', quality: String(quality) }
        : { mode: 'all' }

      const data = await processMedia(url, opts)
      return res.json({ status: true, data })
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })

  app.get('/vidssave/quality', async (req, res) => {
    try {
      const { url, q } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })
      if (!q) return res.status(400).json({ status: false, message: 'Falta ?q=' })

      const data = await processMedia(url, { mode: 'quality', quality: String(q) })
      return res.json({ status: true, data })
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })
}