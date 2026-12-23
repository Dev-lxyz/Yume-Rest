import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

export default function (app) {

  const BASE = 'https://chat.motiftech.io'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Mobile Safari/537.36'
  const SESSION_FILE = path.join(process.cwd(), '.motif-session.json')

  const LEVEL_MAP = {
    low: 'small',
    small: 'small',
    medium: 'medium',
    high: 'high'
  }

  const MIME_BY_EXT = {
    '.pdf': 'application/pdf',
    '.txt': 'text/plain', '.md': 'text/plain', '.csv': 'text/plain',
    '.json': 'text/plain', '.xml': 'text/plain', '.html': 'text/plain',
    '.js': 'text/plain', '.mjs': 'text/plain', '.cjs': 'text/plain',
    '.ts': 'text/plain', '.tsx': 'text/plain', '.jsx': 'text/plain',
    '.py': 'text/plain', '.java': 'text/plain', '.c': 'text/plain',
    '.cpp': 'text/plain', '.h': 'text/plain', '.cs': 'text/plain',
    '.go': 'text/plain', '.rs': 'text/plain', '.rb': 'text/plain',
    '.php': 'text/plain', '.sh': 'text/plain', '.sql': 'text/plain',
    '.yaml': 'text/plain', '.yml': 'text/plain', '.toml': 'text/plain',
    '.ini': 'text/plain', '.log': 'text/plain',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.doc': 'application/msword'
  }

  function loadSession() {
    try {
      return JSON.parse(fs.readFileSync(SESSION_FILE, 'utf8'))
    } catch {
      return { cookies: {}, nextAction: null, updatedAt: null }
    }
  }

  function saveSession(session) {
    session.updatedAt = new Date().toISOString()
    try {
      fs.writeFileSync(SESSION_FILE, JSON.stringify(session, null, 2))
    } catch {}
  }

  function cookieHeader(cookies = {}) {
    return Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ')
  }

  function mergeSetCookie(res, cookies = {}) {
    const setCookies = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : (res.headers.get('set-cookie') || '').split(/,(?=\s*[^;]+=)/)

    for (const sc of setCookies) {
      if (!sc) continue
      const [pair] = sc.split(';')
      const eq = pair.indexOf('=')
      if (eq > 0) {
        const name = pair.slice(0, eq).trim()
        const value = pair.slice(eq + 1).trim()
        cookies[name] = value
      }
    }
    return cookies
  }

  async function scrapeActionCandidates(session) {
    const headers = { 'User-Agent': UA, Accept: 'text/html' }
    if (Object.keys(session.cookies || {}).length) {
      headers.Cookie = cookieHeader(session.cookies)
    }

    const pageRes = await fetch(`${BASE}/chat`, { headers })
    session.cookies = mergeSetCookie(pageRes, session.cookies || {})
    const html = await pageRes.text()

    const chunkUrls = [...new Set(
      (html.match(/\/_next\/static\/chunks\/[^"'\s]+\.js/g) || []).map(u => u.startsWith('http') ? u : BASE + u)
    )]

    const priority = chunkUrls.filter(u =>
      u.includes('5890') || u.includes('5813') || u.includes('c16f') ||
      u.includes('main-app') || u.includes('/chat/')
    )
    const toScan = [...priority, ...chunkUrls.filter(u => !priority.includes(u))].slice(0, 10)

    const re = /createServerReference\s*\)?\s*\(\s*["']([a-f0-9]{40,44})["']/g
    const found = new Set()

    for (const url of toScan) {
      try {
        const jsRes = await fetch(url, { headers })
        if (!jsRes.ok) continue
        const js = await jsRes.text()
        let m
        while ((m = re.exec(js)) !== null) found.add(m[1])
      } catch {}
    }

    return [...found]
  }

  async function discoverNextAction(session) {
    if (session.nextAction && session.updatedAt) {
      const age = Date.now() - new Date(session.updatedAt).getTime()
      if (age < 12 * 60 * 60 * 1000) return session.nextAction
    }

    const candidates = await scrapeActionCandidates(session)

    if (!candidates.length) {
      if (session.nextAction) return session.nextAction
      throw new Error('No se encontró next-action (no hay hash en JS)')
    }

    const ordered = []
    if (session.nextAction && candidates.includes(session.nextAction)) ordered.push(session.nextAction)
    for (const h of candidates) if (h.startsWith('401e') && !ordered.includes(h)) ordered.push(h)
    for (const h of candidates) if (!ordered.includes(h)) ordered.push(h)

    const chosen = ordered[0]
    session.nextAction = chosen
    session._candidates = ordered
    saveSession(session)
    return chosen
  }

  function guessMime(filename) {
    const lower = String(filename).toLowerCase()
    const dot = lower.lastIndexOf('.')
    if (dot >= 0 && MIME_BY_EXT[lower.slice(dot)]) return MIME_BY_EXT[lower.slice(dot)]
    return 'text/plain'
  }

  async function uploadFile(buffer, filename, conversationId, session) {
    const mime = guessMime(filename)
    const form = new FormData()
    form.append('file', new Blob([buffer], { type: mime }), filename)
    form.append('conversation_id', conversationId)

    const headers = {
      Referer: `${BASE}/chat`,
      Origin: BASE,
      'User-Agent': UA
    }
    if (Object.keys(session.cookies || {}).length) {
      headers.Cookie = cookieHeader(session.cookies)
    }

    const res = await fetch(`${BASE}/api/file/upload/direct`, {
      method: 'POST',
      headers,
      body: form
    })

    session.cookies = mergeSetCookie(res, session.cookies || {})
    saveSession(session)

    if (!res.ok) {
      const txt = await res.text()
      throw new Error(`Upload falló (${res.status}): ${txt.slice(0, 300)}`)
    }

    const data = await res.json()
    if (!data.file_id) throw new Error('Response upload sin file_id')
    return data
  }

  async function motifChat(query, options = {}) {
    const {
      conversationId = null,
      fileIds = [],
      level = 'small',
      timezone = 'Asia/Jakarta',
      language = 'en'
    } = options

    const session = loadSession()
    const reasoningEffort = LEVEL_MAP[String(level).toLowerCase()] || 'small'

    await discoverNextAction(session)
    let candidates = session._candidates?.length
      ? session._candidates
      : [session.nextAction].filter(Boolean)

    if (!candidates.length) {
      session.nextAction = null
      session.updatedAt = null
      await discoverNextAction(session)
      candidates = session._candidates?.length
        ? session._candidates
        : [session.nextAction].filter(Boolean)
    }

    const initBody = [{
      brainstormingMode: 'auto',
      conversationId,
      documentReference: '$undefined',
      fileIds: fileIds.length ? fileIds : '$undefined',
      language,
      projectId: null,
      query,
      reasoningEffort,
      templateId: null,
      timezone,
      uiLocale: language
    }]

    let payload = null
    let lastError = null

    for (const nextAction of candidates) {
      const initHeaders = {
        Accept: 'text/x-component',
        'Content-Type': 'text/plain;charset=UTF-8',
        'next-action': nextAction,
        'next-router-state-tree': '%5B%22%22%2C%7B%22children%22%3A%5B%22(model)%22%2C%7B%22children%22%3A%5B%22chat%22%2C%7B%22children%22%3A%5B%22__PAGE__%22%2C%7B%7D%2Cnull%2Cnull%2C0%5D%7D%2Cnull%2Cnull%2C0%5D%7D%2Cnull%2Cnull%2C0%5D%7D%2Cnull%2Cnull%2C16%5D',
        Referer: `${BASE}/chat`,
        'User-Agent': UA
      }
      if (Object.keys(session.cookies || {}).length) {
        initHeaders.Cookie = cookieHeader(session.cookies)
      }

      try {
        const initRes = await fetch(`${BASE}/chat`, {
          method: 'POST',
          headers: initHeaders,
          body: JSON.stringify(initBody)
        })

        session.cookies = mergeSetCookie(initRes, session.cookies || {})

        if (!initRes.ok) { lastError = `HTTP ${initRes.status}`; continue }

        const initText = await initRes.text()
        let found = null

        for (const line of initText.split('\n')) {
          const m = line.match(/^\d+:(\{.*\})$/)
          if (!m) continue
          try {
            const obj = JSON.parse(m[1])
            if (obj?.url && obj?.body) { found = obj; break }
          } catch {}
        }

        if (!found) {
          const m2 = initText.match(/1:(\{[\s\S]*?\})(?:\n|$)/)
          if (m2) {
            try {
              const obj = JSON.parse(m2[1])
              if (obj?.url && obj?.body) found = obj
            } catch {}
          }
        }

        if (found?.url && found?.body && String(found.url).includes('/api/v1/enterprise/chat')) {
          payload = found
          session.nextAction = nextAction
          saveSession(session)
          break
        }

        lastError = 'payload inválido / no es chat endpoint'
      } catch (err) {
        lastError = err.message
      }
    }

    if (!payload) {
      session.nextAction = null
      session._candidates = null
      saveSession(session)
      throw new Error(`Init chat falló. Last error: ${lastError}`)
    }

    const streamBody = {}
    for (const [k, v] of Object.entries(payload.body || {})) {
      if (v === '$undefined') continue
      streamBody[k] = v
    }
    if (fileIds.length) streamBody.file_ids = fileIds
    else delete streamBody.file_ids

    const streamHeaders = {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
      Referer: `${BASE}/chat`,
      Origin: BASE,
      'User-Agent': UA
    }
    if (payload.headers?.['x-request-id']) {
      streamHeaders['x-request-id'] = payload.headers['x-request-id']
    }
    if (Object.keys(session.cookies || {}).length) {
      streamHeaders.Cookie = cookieHeader(session.cookies)
    }

    const streamRes = await fetch(payload.url, {
      method: 'POST',
      headers: streamHeaders,
      body: JSON.stringify(streamBody)
    })

    session.cookies = mergeSetCookie(streamRes, session.cookies || {})
    saveSession(session)

    if (!streamRes.ok) {
      const errText = await streamRes.text().catch(() => '')
      throw new Error(`Stream falló: ${streamRes.status} ${errText.slice(0, 200)}`)
    }

    const reader = streamRes.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let fullText = ''
    let finalConversationId = conversationId

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const parts = buffer.split('\n')
      buffer = parts.pop() || ''

      for (const line of parts) {
        if (!line.startsWith('data: ')) continue
        const dataStr = line.slice(6).trim()
        if (!dataStr || dataStr === '[[HUB_STOP_SIGN]]') continue

        try {
          const data = JSON.parse(dataStr)
          if (data.type === 'shared.data.conversation_id') finalConversationId = data.data
          if (data.type === 'chat.text') fullText += data.data
        } catch {}
      }
    }

    return {
      conversationId: finalConversationId,
      text: fullText.trim()
    }
  }

  app.get('/ai/motif', async (req, res) => {
    try {
      const { prompt, text, query, conversationId, level = 'small', language = 'en', timezone = 'Asia/Jakarta' } = req.query
      const input = prompt || text || query

      if (!input) {
        return res.status(400).json({
          status: false,
          message: 'Falta ?prompt= o ?text='
        })
      }

      const started = Date.now()
      const result = await motifChat(input, {
        conversationId: conversationId || null,
        level,
        language,
        timezone
      })

      return res.json({
        status: true,
        data: {
          prompt: input,
          answer: result.text,
          conversationId: result.conversationId,
          level,
          time_ms: Date.now() - started
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

  app.get('/ai/motif/chat-with-file', async (req, res) => {
    try {
      const { prompt, text, query, url, conversationId, level = 'small', language = 'en', timezone = 'Asia/Jakarta' } = req.query
      const input = prompt || text || query

      if (!input) {
        return res.status(400).json({ status: false, message: 'Falta ?prompt=' })
      }
      if (!url) {
        return res.status(400).json({ status: false, message: 'Falta ?url= (URL del archivo)' })
      }

      const started = Date.now()
      const session = loadSession()

      let convId = conversationId || null
      if (!convId) {
        const boot = await motifChat('\u200b', { level: 'small', language, timezone })
        convId = boot.conversationId
      }

      const fileRes = await fetch(url)
      if (!fileRes.ok) {
        return res.status(400).json({ status: false, message: `No se pudo descargar el archivo: HTTP ${fileRes.status}` })
      }

      const buffer = Buffer.from(await fileRes.arrayBuffer())
      const filename = decodeURIComponent(new URL(url).pathname.split('/').pop() || 'file.txt')

      const uploaded = await uploadFile(buffer, filename, convId, session)

      const result = await motifChat(input, {
        conversationId: convId,
        fileIds: [uploaded.file_id],
        level,
        language,
        timezone
      })

      return res.json({
        status: true,
        data: {
          prompt: input,
          answer: result.text,
          conversationId: result.conversationId,
          file: filename,
          fileId: uploaded.file_id,
          level,
          time_ms: Date.now() - started
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}