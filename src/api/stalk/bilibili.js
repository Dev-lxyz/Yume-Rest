import dns from 'node:dns/promises'

dns.setDefaultResultOrder('ipv4first')

const WEB = 'https://www.bilibili.tv'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36'

async function getHtml(url) {
  let lastErr
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' },
        signal: AbortSignal.timeout(30000),
      })
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { code: res.status })
      return await res.text()
    } catch (e) {
      lastErr = e
      if (e.code === 404) throw e
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)))
    }
  }
  throw lastErr
}

function initialState(html) {
  const start = html.indexOf('window.__initialState=')
  const end = html.indexOf('</script>', start)
  const src = html.slice(start + 'window.__initialState='.length, end).trim()

  const open = src.indexOf('(function(')
  if (open !== 0) {
    throw Object.assign(new Error('formato window.__initialState cambió'), { code: 502 })
  }
  const afterBraceRaw = src.indexOf('){')
  if (afterBraceRaw < 0) throw Object.assign(new Error('formato IIFE initialState cambió'), { code: 502 })
  const closeParams = afterBraceRaw
  const paramNames = src.slice(open + '(function('.length, closeParams).split(',')
  const afterBrace = afterBraceRaw + 2
  const callClose = src.lastIndexOf(')')
  const args = splitArgs(src.slice(afterBrace, callClose))
  if (!args.length) throw Object.assign(new Error('argumentos initialState no encontrados'), { code: 502 })

  const retAt = src.lastIndexOf('return {', callClose)
  if (retAt < 0 || retAt < afterBrace) throw Object.assign(new Error('return initialState no encontrado'), { code: 502 })
  const bodyStart = src.indexOf('{', retAt)
  let depthB = 0
  let bodyEnd = -1
  for (let i = bodyStart; i < src.length; i++) {
    const ch = src[i]
    if (ch === '"') {
      i++
      while (i < src.length && src[i] !== '"') {
        if (src[i] === '\\') i++
        i++
      }
      continue
    }
    if (ch === '{') depthB++
    else if (ch === '}') {
      depthB--
      if (depthB === 0) {
        bodyEnd = i
        break
      }
    }
  }
  if (bodyEnd < 0) throw Object.assign(new Error('body return initialState sin cierre'), { code: 502 })
  const body = src.slice(bodyStart, bodyEnd + 1)

  const names = new Set(paramNames)
  const valueOf = (tok) => {
    if (!names.has(tok)) return prim(tok)
    const idx = paramNames.indexOf(tok)
    return idx >= 0 && idx < args.length ? prim(args[idx]) : undefined
  }

  return parseLiteral(body, valueOf)
}

function splitArgs(s) {
  const out = []
  let buf = ''
  let depth = 0
  let q = null
  let esc = false
  for (const ch of s) {
    if (q) {
      buf += ch
      if (esc) esc = false
      else if (ch === '\\') esc = true
      else if (ch === q) q = null
      continue
    }
    if (ch === '"' || ch === "'") {
      q = ch
      buf += ch
      continue
    }
    if ('([{'.includes(ch)) depth++
    else if (')]}'.includes(ch)) depth--
    if (ch === ',' && depth === 0) {
      out.push(buf)
      buf = ''
      continue
    }
    buf += ch
  }
  if (buf.trim()) out.push(buf)
  return out
}

function prim(tok) {
  const t = tok.trim()
  if (!t) return null
  if (t === 'true') return true
  if (t === 'false') return false
  if (t === 'null') return null
  if (t === 'void 0' || t === 'undefined') return null
  if (/^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(t)) return Number(t)
  if (t.startsWith('"') || t.startsWith("'")) {
    const inner = t.slice(1, t.lastIndexOf(t[0]) > 0 ? t.length - 1 : t.length)
    const decoded = inner.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    return decoded.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r').replace(/\\(["'\\/])/g, '$1')
  }
  if (/[=()\[\]]|\./.test(t) || /\s/.test(t)) return null
  if (/^[A-Za-z$_][\w$]*$/.test(t)) return t
  return null
}

function parseLiteral(src, valueOf) {
  let i = 0
  function ws() {
    while (i < src.length && /\s/.test(src[i])) i++
  }
  function parseValue() {
    ws()
    const ch = src[i]
    if (ch === '{') return parseObject()
    if (ch === '[') return parseArray()
    if (ch === '"' || ch === "'") return parseString()
    if (src.startsWith('new ', i)) {
      while (i < src.length && src[i] !== ')') i++
      i++
      return null
    }
    const start = i
    while (i < src.length && !/[,}\]]/.test(src[i])) i++
    return valueOf(src.slice(start, i).trim())
  }
  function parseString() {
    const q = src[i++]
    let s = ''
    while (i < src.length) {
      const ch = src[i++]
      if (ch === '\\') {
        const n = src[i++]
        if (n === 'u') {
          s += String.fromCharCode(parseInt(src.slice(i, i + 4), 16))
          i += 4
        } else {
          s += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'r' ? '\r' : n
        }
      } else if (ch === q) return s
      else s += ch
    }
    return s
  }
  function parseKey() {
    ws()
    if (src[i] === '"' || src[i] === "'") return parseString()
    const start = i
    while (i < src.length && /[\w$]/.test(src[i])) i++
    return src.slice(start, i)
  }
  function parseObject() {
    i++
    const obj = {}
    ws()
    if (src[i] === '}') {
      i++
      return obj
    }
    for (;;) {
      const k = parseKey()
      ws()
      if (src[i] === ':') i++
      obj[k] = parseValue()
      ws()
      if (src[i] === ',') {
        i++
        ws()
        if (src[i] === '}') {
          i++
          return obj
        }
        continue
      }
      if (src[i] === '}') {
        i++
        return obj
      }
      throw Object.assign(new Error(`parse initialState falló en ${k}`), { code: 502 })
    }
  }
  function parseArray() {
    i++
    const arr = []
    ws()
    if (src[i] === ']') {
      i++
      return arr
    }
    for (;;) {
      arr.push(parseValue())
      ws()
      if (src[i] === ',') {
        i++
        ws()
        if (src[i] === ']') {
          i++
          return arr
        }
        continue
      }
      if (src[i] === ']') {
        i++
        return arr
      }
      break
    }
    return arr
  }
  return parseValue()
}

function mapUser(s) {
  return {
    mid: s.mid,
    nickname: s.nickname,
    avatar: s.avatar || null,
    sign: s.sign || '',
    fans: s.fans,
    like: s.like,
    following: s.followings,
    is_followed: s.is_followed,
  }
}

function mapVideo(v) {
  return {
    aid: v.aid,
    title: v.title,
    cover: v.cover,
    duration: v.duration,
    views: v.view,
    url: `${WEB}/id/video/${v.aid}`,
  }
}

async function stalk(link) {
  const id = String(link).match(/\d{6,}/)
  if (!id) throw Object.assign(new Error(`mid no encontrado en: ${link}`), { code: 400 })
  const url = `${WEB}/id/space/${id[0]}`
  const html = await getHtml(url)
  const state = initialState(html)
  const space = state && state.space
  if (!space || !space.userInfo) {
    throw Object.assign(new Error(`la página ${url} no contiene space.userInfo (¿usuario no existe?)`), { code: 502 })
  }
  const list = space.list || {}
  return {
    url,
    ...mapUser(space.userInfo),
    total_videos: space.params && space.params.total,
    videos: (list.spaceVideo || []).map(mapVideo),
  }
}

export default function (app) {
  app.get('/stalk/bilibili', async (req, res) => {
    try {
      const { url, mid } = req.query
      const input = url || mid

      if (!input) {
        return res.status(400).json({
          status: false,
          code: 400,
          message: 'Falta de parametros ?url= o ?mid='
        })
      }

      const result = await stalk(input)

      return res.json({
        status: true,
        code: 200,
        result
      })

    } catch (e) {
      const code = e.code || 500
      const status = code >= 400 && code < 600 ? code : 500
      return res.status(status).json({
        status: false,
        code: e.code || 0,
        message: e.message,
        result: null
      })
    }
  })
}