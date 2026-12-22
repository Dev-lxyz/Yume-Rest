import WebSocket from 'ws'
import { randomUUID } from 'crypto'

export default function (app) {

  const BASE = 'https://copilot.microsoft.com'
  const WS_URL = 'wss://copilot.microsoft.com/c/api/chat?api-version=2'

  const models = {
    default: 'chat',
    'think-deeper': 'reasoning',
    'gpt-5': 'smart'
  }

  const HEADERS = {
    origin: BASE,
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36',
    accept: 'application/json'
  }

  async function askCopilot(text, model) {
    const sessionId = randomUUID()

    const conv = await fetch(`${BASE}/c/api/start`, {
      method: 'POST',
      headers: {
        ...HEADERS,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        timeZone: 'America/Lima',
        startNewConversation: true,
        teenSupportEnabled: true,
        correctPersonalizationSetting: true,
        performUserMerge: true,
        deferredDataUseCapable: true
      })
    })

    const responseText = await conv.text()

    if (!conv.ok) {
      throw new Error(
        `Error creando conversación: HTTP ${conv.status} - ${responseText}`
      )
    }

    let conversation

    try {
      conversation = JSON.parse(responseText)
    } catch {
      throw new Error(
        `Respuesta inválida de Copilot: ${responseText}`
      )
    }

    const conversationId = conversation.currentConversationId

    if (!conversationId) {
      throw new Error(
        `Copilot no devolvió currentConversationId. Respuesta: ${responseText}`
      )
    }

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(
        `${WS_URL}&clientSessionId=${sessionId}`,
        { headers: HEADERS }
      )

      let result = ''
      let finished = false
      let timer

      const finish = (error, value) => {
        if (finished) return

        finished = true
        clearTimeout(timer)

        if (ws.readyState === WebSocket.OPEN ||
            ws.readyState === WebSocket.CONNECTING) {
          ws.close()
        }

        if (error) reject(error)
        else resolve(value)
      }

      timer = setTimeout(() => {
        finish(new Error('Tiempo de espera agotado de Copilot'))
      }, 90000)

      ws.on('open', () => {
        ws.send(JSON.stringify({
          event: 'setOptions',
          supportedFeatures: [
            'partial-generated-images',
            'side-by-side-comparison'
          ],
          supportedCards: [
            'weather',
            'local',
            'image',
            'sports',
            'video',
            'finance',
            'recipe',
            'navigation',
            'consent'
          ],
          ads: null
        }))

        ws.send(JSON.stringify({
          event: 'send',
          conversationId,
          content: [
            {
              type: 'text',
              text
            }
          ],
          mode: models[model],
          context: {}
        }))
      })

      ws.on('message', message => {
        try {
          const raw = message.toString()

          for (const line of raw.split(/\r?\n/).filter(Boolean)) {
            let data

            try {
              data = JSON.parse(line)
            } catch {
              continue
            }

            if (data.event === 'appendText') {
              result += data.text || ''
            }

            if (data.event === 'done') {
              finish(null, result.trim())
              return
            }

            if (data.event === 'error') {
              finish(new Error(
                data.message || data.text || JSON.stringify(data)
              ))
              return
            }
          }
        } catch (error) {
          finish(error)
        }
      })

      ws.on('error', error => {
        finish(new Error(`Error WebSocket: ${error.message}`))
      })

      ws.on('close', (code, reason) => {
        if (!finished) {
          if (result.trim()) {
            finish(null, result.trim())
          } else {
            finish(new Error(
              `Copilot cerró la conexión. Código: ${code}. Motivo: ${reason.toString() || 'Sin motivo'}`
            ))
          }
        }
      })
    })
  }

  app.get('/ai/copilot', async (req, res) => {
    try {
      const { text, model } = req.query

      if (!text || !model) {
        return res.json({
          status: false,
          message: 'Falta text o model',
          example: '/ai/copilot?text=hola&model=gpt-5',
          models: Object.keys(models)
        })
      }

      if (!models[model]) {
        return res.json({
          status: false,
          error: 'Modelo no válido',
          model,
          models: Object.keys(models)
        })
      }

      const result = await askCopilot(text, model)

      return res.json({
        status: true,
        model,
        result
      })

    } catch (error) {
      console.error('[COPILOT ERROR]', error)

      return res.status(500).json({
        status: false,
        message: error.message
      })
    }
  })

}