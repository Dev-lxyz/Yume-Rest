/*
 * ChatGPT Anonymous Chat
 * Base  : https://chatgpt.com/backend-anon
 * Route : GET /ai/chatgpt
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const axios = require('axios')
  const crypto = require('crypto')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
  const BASE = 'https://chatgpt.com/backend-anon'

  const client = axios.create({
    timeout: 120000,
    validateStatus: () => true,
    maxRedirects: 5,
    headers: {
      'user-agent': UA,
      'origin': 'https://chatgpt.com',
      'referer': 'https://chatgpt.com/'
    }
  })

  // ═══════════════════════════════════════════
  //  SESIONES EN MEMORIA
  //  Cada sessionId guarda: deviceId, conversation_id, parent_message_id
  // ═══════════════════════════════════════════
  const sessions = new Map()
  const SESSION_TTL = 30 * 60 * 1000 // 30 min

  function getSession(id) {
    if (!id) return null
    const item = sessions.get(id)
    if (!item) return null
    if (Date.now() > item.exp) { sessions.delete(id); return null }
    return item
  }

  function setSession(id, data) {
    sessions.set(id, { ...data, exp: Date.now() + SESSION_TTL })
  }

  function newSessionId() {
    return crypto.randomBytes(8).toString('hex')
  }

  // Limpieza automática cada 5 min
  setInterval(() => {
    const now = Date.now()
    for (const [k, v] of sessions.entries()) {
      if (now > v.exp) sessions.delete(k)
    }
  }, 5 * 60 * 1000).unref?.()

  // ═══════════════════════════════════════════
  //  CONFIG BASE
  // ═══════════════════════════════════════════
  function baseCfg() {
    const cores = [8, 12, 16, 24]
    const screens = [3000, 4000, 6000]
    const core = cores[Math.floor(Math.random() * cores.length)]
    const screen = screens[Math.floor(Math.random() * screens.length)]

    return [
      core + screen,
      new Date().toString(),
      4294705152,
      0,
      UA,
      'https://cdn.oaistatic.com/assets/main.js',
      'dpl=abc',
      'en-US',
      'en-US,en',
      0,
      'webdriver-false',
      'location',
      crypto.randomUUID()
    ]
  }

  // ═══════════════════════════════════════════
  //  POW SOLVER (SHA3-512)
  // ═══════════════════════════════════════════
  function solvePow(seed, diff) {
    const cfg = baseCfg()

    for (let i = 0; i < 500000; i++) {
      cfg[3] = i
      const b64 = Buffer.from(JSON.stringify(cfg)).toString('base64')
      const hash = crypto.createHash('sha3-512').update(seed + b64).digest('hex')

      if (hash.slice(0, diff.length) <= diff) {
        return 'gAAAAAB' + b64
      }
    }

    return 'wQ8jGT' + Buffer.from(seed).toString('base64')
  }

  // ═══════════════════════════════════════════
  //  PARSE SSE
  // ═══════════════════════════════════════════
  function parseSse(raw) {
    let answer = ''
    let convId = ''
    const events = []

    const lines = String(raw).split('\n')

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const payload = line.slice(6).trim()
      if (payload === '[DONE]') break

      let j
      try {
        j = JSON.parse(payload)
      } catch {
        continue
      }

      if (j.conversation_id) convId = j.conversation_id

      const msg = j.message
      if (msg && msg.author && msg.author.role === 'assistant') {
        const parts = msg.content && msg.content.parts
        if (parts && typeof parts[0] === 'string') {
          answer = parts[0]
          events.push({
            id: msg.id || null,
            role: 'assistant',
            content: parts[0]
          })
        }
      }
    }

    return { answer, convId, events }
  }

  // ═══════════════════════════════════════════
  //  REQUIREMENTS (se hace por request o se reutiliza)
  // ═══════════════════════════════════════════
  async function getRequirements(deviceId) {
    const initP = 'gAAAAAC' + Buffer.from(JSON.stringify(baseCfg())).toString('base64')

    const reqRes = await client.post(
      `${BASE}/sentinel/chat-requirements`,
      { p: initP },
      {
        headers: {
          'content-type': 'application/json',
          'accept': '*/*',
          'oai-device-id': deviceId,
          'oai-language': 'en-US'
        }
      }
    )

    if (reqRes.status < 200 || reqRes.status >= 300) {
      throw new Error(`Requirements falló (HTTP ${reqRes.status})`)
    }

    const req = typeof reqRes.data === 'string' ? JSON.parse(reqRes.data) : reqRes.data
    const powToken = req.proofofwork
      ? solvePow(req.proofofwork.seed, req.proofofwork.difficulty)
      : null

    return { token: req.token, powToken }
  }

  // ═══════════════════════════════════════════
  //  CHAT PRINCIPAL (con soporte de sesión)
  // ═══════════════════════════════════════════
  async function chatgpt(prompt, sessionId) {
    // Buscar o crear sesión
    let session = getSession(sessionId)
    let isNew = false

    if (!session) {
      session = {
        id: newSessionId(),
        deviceId: crypto.randomUUID(),
        conversationId: null,
        parentMessageId: crypto.randomUUID()
      }
      isNew = true
    }

    // 1. Requirements
    const { token, powToken } = await getRequirements(session.deviceId)

    // 2. Body de la conversación
    const body = {
      action: 'next',
      messages: [
        {
          id: crypto.randomUUID(),
          author: { role: 'user' },
          content: { content_type: 'text', parts: [prompt] },
          metadata: {}
        }
      ],
      parent_message_id: session.parentMessageId,
      model: 'auto',
      timezone_offset_min: -420,
      history_and_training_disabled: true,
      conversation_mode: { kind: 'primary_assistant' },
      websocket_request_id: crypto.randomUUID()
    }

    // Si ya hay conversación, la referenciamos
    if (session.conversationId) {
      body.conversation_id = session.conversationId
    }

    // 3. Enviar mensaje
    const res = await client.post(`${BASE}/conversation`, body, {
      headers: {
        'content-type': 'application/json',
        'accept': 'text/event-stream',
        'oai-device-id': session.deviceId,
        'oai-language': 'en-US',
        'openai-sentinel-chat-requirements-token': token,
        ...(powToken ? { 'openai-sentinel-proof-token': powToken } : {})
      },
      responseType: 'text'
    })

    if (res.status < 200 || res.status >= 300) {
      throw new Error(`Conversation falló (HTTP ${res.status})`)
    }

    const txt = typeof res.data === 'string' ? res.data : String(res.data)
    const parsed = parseSse(txt)

    // 4. Guardar/actualizar sesión
    session.conversationId = parsed.convId || session.conversationId
    session.parentMessageId = parsed.events?.[0]?.id || session.parentMessageId
    setSession(session.id, session)

    return {
      session_id: session.id,
      is_new_session: isNew,
      answer: parsed.answer,
      conversation_id: parsed.convId || session.conversationId,
      events: parsed.events
    }
  }

  // ============================
  //  GET /ai/chatgpt
  // ============================
  app.get('/ai/chatgpt', async (req, res) => {
    try {
      const { prompt, session } = req.query

      if (!prompt) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?prompt= / ai/chatgpt/reset'
        })
      }

      const started = Date.now()
      const result = await chatgpt(prompt, session)

      res.json({
        status: true,
        data: {
          prompt,
          session_id: result.session_id,
          is_new_session: result.is_new_session,
          answer: result.answer,
          conversation_id: result.conversation_id,
          events: result.events
        },
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

  // ============================
  //  GET /ai/chatgpt/reset
  // ============================
  app.get('/ai/chatgpt/reset', (req, res) => {
    const { session } = req.query

    if (!session) {
      return res.json({ status: false, message: '❀ Falta parametro ?session=' })
    }

    const existed = sessions.delete(session)

    res.json({
      status: true,
      deleted: existed,
      message: existed ? 'Sesión eliminada' : 'Sesión no encontrada'
    })
  })

}