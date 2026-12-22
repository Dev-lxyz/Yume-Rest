import WebSocket from 'ws'
import crypto from 'node:crypto'

export default function (app) {

  const BASE = 'https://copilot.microsoft.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

  const COPILOT_COOKIE = process.env.COPILOT_COOKIE || ''
  const COPILOT_ACCESS_TOKEN = process.env.COPILOT_ACCESS_TOKEN || ''

  async function createConversation() {
    const res = await fetch(`${BASE}/c/api/conversations`, {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        'Content-Type': 'application/json',
        'Origin': BASE,
        'Referer': `${BASE}/`,
        ...(COPILOT_COOKIE ? { Cookie: COPILOT_COOKIE } : {}),
        ...(COPILOT_ACCESS_TOKEN ? { Authorization: `Bearer ${COPILOT_ACCESS_TOKEN}` } : {})
      },
      body: JSON.stringify({})
    })

    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Create conversation HTTP ${res.status}: ${text.slice(0, 300)}`)
    }

    const json = await res.json()
    if (!json.id) throw new Error('No conversation id returned')
    return json.id
  }

  function chatViaWebSocket(conversationId, prompt, accessToken) {
    return new Promise((resolve, reject) => {
      const clientSessionId = crypto.randomUUID()
      const wsUrl = `wss://copilot.microsoft.com/c/api/chat?api-version=2&clientSessionId=${clientSessionId}${accessToken ? `&accessToken=${encodeURIComponent(accessToken)}` : ''}`

      const ws = new WebSocket(wsUrl, {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:131.0) Gecko/20100101 Firefox/131.0',
    'Origin': 'https://copilot.microsoft.com',
    'Referer': 'https://copilot.microsoft.com/',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'websocket',
    'Sec-Fetch-Site': 'same-origin',
    ...(COPILOT_COOKIE ? { Cookie: COPILOT_COOKIE } : {})
  }
})

      let fullText = ''
      let done = false

      const timeout = setTimeout(() => {
        if (!done) {
          done = true
          try { ws.close() } catch {}
          reject(new Error('WebSocket timeout (60s)'))
        }
      }, 60000)

      ws.on('open', () => {
        const setOptions = {
          event: 'setOptions',
          conversationId,
          options: {
            tone: 'Balanced',
            testOptions: {}
          }
        }
        ws.send(JSON.stringify(setOptions))

        const consents = {
          event: 'consents',
          conversationId,
          consents: []
        }
        ws.send(JSON.stringify(consents))

        const send = {
          event: 'send',
          conversationId,
          content: [{ type: 'text', text: prompt }]
        }
        ws.send(JSON.stringify(send))
      })

      ws.on('message', (data) => {
        try {
          const msg = JSON.parse(data.toString())
          const event = msg.event || msg.type

          if (event === 'appendText' && msg.text) {
            fullText += msg.text
          }

          if (event === 'done' || event === 'messageDone') {
            done = true
            clearTimeout(timeout)
            try { ws.close() } catch {}
            resolve(fullText)
          }

          if (event === 'error') {
            done = true
            clearTimeout(timeout)
            try { ws.close() } catch {}
            reject(new Error(msg.message || 'Copilot WS error'))
          }
        } catch {}
      })

      ws.on('error', (err) => {
        if (done) return
        done = true
        clearTimeout(timeout)
        reject(err)
      })

      ws.on('close', () => {
        if (done) return
        done = true
        clearTimeout(timeout)
        if (fullText) resolve(fullText)
        else reject(new Error('WebSocket closed without response'))
      })
    })
  }

  app.get('/ai/copilot', async (req, res) => {
    try {
      const { prompt } = req.query
      if (!prompt) {
        return res.status(400).json({ status: false, message: 'Falta ?prompt=' })
      }

      const started = Date.now()

      const conversationId = await createConversation()
      const text = await chatViaWebSocket(conversationId, prompt, COPILOT_ACCESS_TOKEN)

      return res.json({
        status: true,
        result: {
          text,
          conversation_id: conversationId
        },
        time_ms: Date.now() - started
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message
      })
    }
  })

}