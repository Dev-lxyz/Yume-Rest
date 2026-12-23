
import axios from 'axios'
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import httpsProxyPkg from 'https-proxy-agent'
import socksProxyPkg from 'socks-proxy-agent'

const HttpsProxyAgent = httpsProxyPkg.HttpsProxyAgent || httpsProxyPkg
const SocksProxyAgent = socksProxyPkg.SocksProxyAgent || socksProxyPkg

export default function (app) {

  const BASE = 'https://chatai.org'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

  const MODELS = {
    chatgpt: { id: 'openai/gpt-5.6-luna', name: 'ChatGPT' },
    claude: { id: 'anthropic/claude-haiku-5.5', name: 'Claude' },
    gemini: { id: 'google/gemini-2.5-flash-lite', name: 'Gemini' },
    grok: { id: 'deepseek/deepseek-v4.1-flash', name: 'Grok' },
    deepseek: { id: 'deepseek/deepseek-v4.1-flash', name: 'DeepSeek' },
    qwen: { id: 'qwen/qwen3.8-flash', name: 'Qwen' },
    kimi: { id: 'moonshotai/kimi-k2.5', name: 'Kimi' },
    perplexity: { id: 'perplexity/sonar', name: 'Perplexity' },
    glm: { id: 'z-ai/glm-5.3-flash', name: 'GLM' }
  }

  const SLUGS = Object.keys(MODELS)
  const __dirname = path.dirname(fileURLToPath(import.meta.url))

  async function getProxies() {
    const files = [
      path.resolve(__dirname, '../../helpers/http.txt'),
      path.resolve(__dirname, '../../helpers/socks5.txt')
    ]

    const proxies = []

    for (const file of files) {
      try {
        const content = await fs.readFile(file, 'utf8')

        proxies.push(
          ...content
            .split(/\r?\n/)
            .map(v => v.trim())
            .filter(v => v && !v.startsWith('#'))
        )
      } catch {}
    }

    return [...new Set(proxies)]
  }

  function shuffle(array) {
    const result = [...array]

    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[result[i], result[j]] = [result[j], result[i]]
    }

    return result
  }

  function createAgent(proxy) {
    if (/^socks[45]:\/\//i.test(proxy)) {
      return new SocksProxyAgent(proxy)
    }

    if (/^https?:\/\//i.test(proxy)) {
      return new HttpsProxyAgent(proxy)
    }

    throw new Error(`Proxy inválido: ${proxy}`)
  }

  function parseCsrf(html, cookies) {
    const meta = html.match(
      /<meta[^>]+name=["']csrf-token["'][^>]+content=["']([^"']+)["']/i
    )

    if (meta) return meta[1]

    const reverseMeta = html.match(
      /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']csrf-token["']/i
    )

    if (reverseMeta) return reverseMeta[1]

    const xsrf = cookies.match(/XSRF-TOKEN=([^;]+)/i)

    if (xsrf) {
      try {
        return decodeURIComponent(xsrf[1])
      } catch {
        return xsrf[1]
      }
    }

    return null
  }

  function getCookies(headers) {
    const setCookie = headers['set-cookie'] || []

    return setCookie
      .map(cookie => cookie.split(';')[0])
      .join('; ')
  }

  async function getPageData(slug, agent) {
    const page = slug === 'chatgpt'
      ? '/chat'
      : `/${slug}/chat`

    const response = await axios.get(`${BASE}${page}`, {
      httpAgent: agent,
      httpsAgent: agent,
      proxy: false,
      timeout: 30000,
      responseType: 'text',
      headers: {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': BASE
      },
      validateStatus: () => true
    })

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Error cargando página: HTTP ${response.status}`)
    }

    const html = response.data
    const cookie = getCookies(response.headers)
    const csrf = parseCsrf(html, cookie)

    if (!csrf) {
      throw new Error('No se pudo obtener el CSRF token')
    }

    return { csrf, cookie, page }
  }

  async function postChat(pageData, model, prompt, agent) {
    const response = await axios.post(`${BASE}/api/chat`, {
      model: model.id,
      messages: [
        {
          role: 'user',
          content: prompt
        }
      ]
    }, {
      httpAgent: agent,
      httpsAgent: agent,
      proxy: false,
      timeout: 60000,
      responseType: 'text',
      headers: {
        'User-Agent': UA,
        'Accept': 'text/event-stream',
        'Content-Type': 'application/json',
        'Origin': BASE,
        'Referer': `${BASE}${pageData.page}`,
        'X-CSRF-TOKEN': pageData.csrf,
        'X-Requested-With': 'XMLHttpRequest',
        'Cookie': pageData.cookie
      },
      validateStatus: () => true
    })

    if (response.status < 200 || response.status >= 300) {
      throw new Error(`Error de ChatAI: HTTP ${response.status}`)
    }

    const body = typeof response.data === 'string'
      ? response.data
      : JSON.stringify(response.data)

    let answer = ''

    for (const line of body.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue

      const raw = line.slice(5).trim()

      if (!raw || raw === '[DONE]') continue

      try {
        const json = JSON.parse(raw)
        const content = json.choices?.[0]?.delta?.content

        if (typeof content === 'string') {
          answer += content
        }
      } catch {}
    }

    if (!answer) {
      try {
        const json = JSON.parse(body)

        answer =
          json.answer ||
          json.message ||
          json.choices?.[0]?.message?.content ||
          ''
      } catch {}
    }

    if (!answer) {
      throw new Error('ChatAI no devolvió una respuesta válida')
    }

    return answer
  }

  app.get('/ai/chatai', async (req, res) => {
    const start = Date.now()

    try {
      const prompt = req.query.prompt || req.query.text
      let slug = String(req.query.slug || 'gemini').toLowerCase()

      if (!prompt || !String(prompt).trim()) {
        return res.status(400).json({
          status: false,
          code: 400,
          message: 'El parámetro prompt o text es obligatorio'
        })
      }

      if (['random', 'auto', '*'].includes(slug)) {
        slug = SLUGS[Math.floor(Math.random() * SLUGS.length)]
      }

      if (!MODELS[slug]) {
        return res.status(400).json({
          status: false,
          code: 400,
          message: 'Modelo no válido',
          available: SLUGS
        })
      }

      const model = MODELS[slug]
      const proxies = shuffle(await getProxies())

      if (!proxies.length) {
        return res.status(500).json({
          status: false,
          code: 500,
          message: 'No hay proxies disponibles en helpers/http.txt o helpers/socks5.txt'
        })
      }

      let lastError

      for (const proxy of proxies) {
        let agent

        try {
          agent = createAgent(proxy)

          const pageData = await getPageData(slug, agent)

          const answer = await postChat(
            pageData,
            model,
            String(prompt).trim(),
            agent
          )

          return res.json({
            status: true,
            code: 200,
            data: {
              model: model.id,
              slug,
              name: model.name,
              prompt: String(prompt).trim(),
              answer,
              proxy_type: /^socks/i.test(proxy) ? 'SOCKS5' : 'HTTP',
              time_ms: Date.now() - start
            }
          })

        } catch (err) {
          lastError = err
        } finally {
          if (agent && typeof agent.destroy === 'function') {
            agent.destroy()
          }
        }
      }

      return res.status(502).json({
        status: false,
        code: 502,
        message: 'Todos los proxies fallaron',
        error: lastError?.message || 'Error desconocido',
        proxies_tested: proxies.length,
        time_ms: Date.now() - start
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        code: 500,
        message: err.message,
        time_ms: Date.now() - start
      })
    }
  })
}
