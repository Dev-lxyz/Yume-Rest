const crypto = require('crypto')
const axios = require('axios')

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'
const BASE = 'https://chatgpt.com/backend-anon'

// ─── Helpers ─────────────────────────────────────────────────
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
    crypto.randomUUID(),
  ]
}

function solvePow(seed, diff) {
  const cfg = baseCfg()
  for (let i = 0; i < 500000; i++) {
    cfg[3] = i
    const b64 = Buffer.from(JSON.stringify(cfg)).toString('base64')
    const hash = crypto.createHash('sha3-512').update(seed + b64).digest('hex')
    if (hash.slice(0, diff.length) <= diff) return 'gAAAAAB' + b64
  }
  return 'wQ8jGT' + Buffer.from(seed).toString('base64')
}

function parseSse(raw) {
  let answer = ''
  let convId = ''

  for (const line of raw.split('\n')) {
    if (!line.startsWith('data: ')) continue
    const payload = line.slice(6).trim()
    if (payload === '[DONE]') break

    let j
    try { j = JSON.parse(payload) } catch { continue }

    if (j.conversation_id) convId = j.conversation_id

    const msg = j.message
    if (msg?.author?.role === 'assistant') {
      const parts = msg.content?.parts
      if (parts && typeof parts[0] === 'string') answer = parts[0]
    }
  }

  return { answer, convId }
}

// ─── Core ─────────────────────────────────────────────────────
async function chatgpt(prompt) {
  const deviceId = crypto.randomUUID()
  const initP = 'gAAAAAC' + Buffer.from(JSON.stringify(baseCfg())).toString('base64')

  // 1. Chat requirements
  const reqRes = await axios.post(
    `${BASE}/sentinel/chat-requirements`,
    { p: initP },
    {
      headers: {
        'user-agent': UA,
        'content-type': 'application/json',
        'accept': '*/*',
        'oai-device-id': deviceId,
        'oai-language': 'en-US',
        'origin': 'https://chatgpt.com',
        'referer': 'https://chatgpt.com/',
      },
      timeout: 20000,
      validateStatus: () => true,
    }
  )

  if (reqRes.status !== 200)
    throw new Error(`Requirements falló: HTTP ${reqRes.status}`)

  const req = reqRes.data
  if (!req?.proofofwork?.seed)
    throw new Error('No se recibió proofofwork del servidor')

  // 2. Resolver PoW
  const powToken = solvePow(req.proofofwork.seed, req.proofofwork.difficulty)

  // 3. Conversación
  const body = {
    action: 'next',
    messages: [{
      id: crypto.randomUUID(),
      author: { role: 'user' },
      content: { content_type: 'text', parts: [prompt] },
      metadata: {},
    }],
    parent_message_id: crypto.randomUUID(),
    model: 'auto',
    timezone_offset_min: -420,
    history_and_training_disabled: true,
    conversation_mode: { kind: 'primary_assistant' },
    websocket_request_id: crypto.randomUUID(),
  }

  const convRes = await axios.post(
    `${BASE}/conversation`,
    body,
    {
      headers: {
        'user-agent': UA,
        'content-type': 'application/json',
        'accept': 'text/event-stream',
        'oai-device-id': deviceId,
        'oai-language': 'en-US',
        'openai-sentinel-chat-requirements-token': req.token,
        'openai-sentinel-proof-token': powToken,
        'origin': 'https://chatgpt.com',
        'referer': 'https://chatgpt.com/',
      },
      responseType: 'text',
      timeout: 60000,
      validateStatus: () => true,
    }
  )

  if (convRes.status !== 200)
    throw new Error(`Conversation falló: HTTP ${convRes.status}`)

  const parsed = parseSse(convRes.data)
  if (!parsed.answer) throw new Error('Respuesta vacía del servidor')

  return parsed
}

// ─── Endpoint ─────────────────────────────────────────────────
module.exports = function (app) {

  // GET /ai/chatgpt?text=hola
  app.get('/ai/chatgpt', async (req, res) => {
    try {
      const { text } = req.query

      if (!text)
        return res.status(400).json({
          status: false,
          message: 'Falta ?text=',
        })

      const result = await chatgpt(text)

      return res.json({
        status: true,
        model: 'gpt-4o (auto)',
        text,
        response: result.answer,
        conversationId: result.convId || null,
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message,
      })
    }
  })

}