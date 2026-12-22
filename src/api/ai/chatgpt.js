import axios from 'axios'
import crypto from 'node:crypto'

export default function (app) {

  const BASE = 'https://chatgpt.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  const SESSION_COOKIE = process.env.CHATGPT_SESSION_TOKEN || ''

  const client = axios.create({
    timeout: 60000,
    validateStatus: () => true,
    headers: {
      'User-Agent': UA,
      'Accept': '*/*',
      'Accept-Language': 'en-US,en;q=0.9',
      'Origin': BASE,
      'Referer': `${BASE}/`,
      'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"'
    }
  })

  async function getAccessToken() {
    const res = await client.get(`${BASE}/api/auth/session`, {
      headers: { Cookie: `__Secure-next-auth.session-token=${SESSION_COOKIE}` }
    })
    const token = res.data?.accessToken
    if (!token) throw new Error('No se pudo obtener accessToken (cookie inválida o expirada)')
    return token
  }

  async function getCsrfToken() {
    const res = await client.get(`${BASE}/api/auth/csrf`, {
      headers: { Cookie: `__Secure-next-auth.session-token=${SESSION_COOKIE}` }
    })
    return res.data?.csrfToken || ''
  }

  async function getSentinelToken(accessToken) {
    const res = await client.post(
      `${BASE}/backend-api/sentinel/chat-requirements`,
      { p: crypto.randomUUID() },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Cookie: `__Secure-next-auth.session-token=${SESSION_COOKIE}`,
          'Content-Type': 'application/json'
        }
      }
    )
    return res.data
  }

  async function sendMessage(prompt, accessToken, sentinel, parentMessageId = 'client-created-root') {
    const messageId = crypto.randomUUID()
    const body = {
      action: 'next',
      messages: [{
        id: messageId,
        author: { role: 'user' },
        content: { content_type: 'text', parts: [prompt] },
        create_time: Date.now() / 1000,
        metadata: {}
      }],
      conversation_id: null,
      parent_message_id: parentMessageId,
      client_prepare_state: 'sent'
    }

    const res = await client.post(`${BASE}/backend-api/conversation`, body, {
      responseType: 'stream',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Cookie: `__Secure-next-auth.session-token=${SESSION_COOKIE}`,
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream',
        ...(sentinel?.token ? { 'openai-sentinel-chat-requirements-token': sentinel.token } : {}),
        ...(sentinel?.proof_token ? { 'openai-sentinel-proof-token': sentinel.proof_token } : {})
      }
    })

    return res.data
  }

  app.get('/ai/chatgpt/chat', async (req, res) => {
    try {
      const { prompt } = req.query
      if (!prompt) {
        return res.status(400).json({ status: false, message: 'Falta ?prompt=' })
      }

      if (!SESSION_COOKIE) {
        return res.status(500).json({
          status: false,
          message: 'Falta CHATGPT_SESSION_TOKEN en env'
        })
      }

      const accessToken = await getAccessToken()
      const sentinel = await getSentinelToken(accessToken)
      const stream = await sendMessage(prompt, accessToken, sentinel)

      let fullText = ''
      let buffer = ''
      let conversationId = null

      await new Promise((resolve, reject) => {
        stream.on('data', chunk => {
          buffer += chunk.toString()
          const lines = buffer.split('\n')
          buffer = lines.pop() || ''

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue
            const raw = line.slice(6).trim()
            if (raw === '[DONE]') continue

            try {
              const json = JSON.parse(raw)
              const msg = json.message
              if (msg?.content?.parts?.[0]) {
                fullText += msg.content.parts[0]
              }
              if (msg?.conversation_id) {
                conversationId = msg.conversation_id
              }
            } catch {}
          }
        })

        stream.on('end', resolve)
        stream.on('error', reject)
      })

      return res.json({
        status: true,
        result: {
          text: fullText,
          conversation_id: conversationId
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