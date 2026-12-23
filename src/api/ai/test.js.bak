import axios from 'axios'
import { gotScraping } from 'got-scraping'
import { Impit } from 'impit'
import crypto from 'node:crypto'

export default function (app) {

  const BASE = 'https://chatai.org'
  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

  const MODELS = {
    chatgpt:    { id: 'openai/gpt-5.6-luna', name: 'ChatGPT' },
    claude:     { id: 'anthropic/claude-haiku-5.5', name: 'Claude' },
    gemini:     { id: 'google/gemini-2.5-flash-lite', name: 'Gemini' },
    grok:       { id: 'deepseek/deepseek-v4.1-flash', name: 'Grok' },
    deepseek:   { id: 'deepseek/deepseek-v4.1-flash', name: 'DeepSeek' },
    qwen:       { id: 'qwen/qwen3.8-flash', name: 'Qwen' },
    kimi:       { id: 'moonshotai/kimi-k2.5', name: 'Kimi' },
    perplexity: { id: 'perplexity/sonar', name: 'Perplexity' },
    glm:        { id: 'z-ai/glm-5.3-flash', name: 'GLM' }
  }

  const SLUGS = Object.keys(MODELS)

  const gotClient = gotScraping.extend({
    http2: true,
    useHeaderGenerator: false,
    headers: {
      'User-Agent': UA,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
      'Sec-Fetch-Dest': 'document',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-Site': 'none'
    },
    timeout: { request: 30000 },
    retry: { limit: 2, statusCodes: [403, 429, 500, 502, 503] }
  })

  const impitClient = new Impit({ browser: 'chrome', http3: false })

  const client = axios.create({
    timeout: 60000,
    validateStatus: () => true
  })

  const CACHE_TTL = 5 * 60 * 1000
  const cache = new Map()
  const cget = k => { const e = cache.get(k); if (!e || Date.now() > e.exp) { cache.delete(k); return null } return e.value }
  const cset = (k, v) => { cache.set(k, { value: v, exp: Date.now() + CACHE_TTL }); if (cache.size > 50) cache.delete(cache.keys().next().value) }

  function pickRandomSlug() {
    return SLUGS[Math.floor(Math.random() * SLUGS.length)]
  }

  function parseCsrf(html, jar) {
    const meta = html.match(/name="csrf-token" content="([^"]+)"/)?.[1] || ''
    if (meta) return meta
    try {
      const raw = decodeURIComponent(jar['XSRF-TOKEN'] ?? '')
      return JSON.parse(Buffer.from(raw.split('.')[0], 'base64').toString('utf8'))?.mac ?? raw
    } catch {
      return ''
    }
  }

  async function fetchPageWithGot(page) {
    const res = await gotClient.get(BASE + page)
    const setCookies = typeof res.headers['set-cookie'] === 'string'
      ? [res.headers['set-cookie']]
      : (res.headers['set-cookie'] || [])

    const jar = {}
    for (const e of setCookies) {
      const [pair] = String(e).split(';')
      const i = pair.indexOf('=')
      if (i !== -1) jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim()
    }

    return {
      status: res.statusCode,
      html: res.body,
      jar,
      cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ')
    }
  }

  async function fetchPageWithImpit(page) {
    const res = await impitClient.fetch(BASE + page, {
      headers: {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    })
    const html = await res.text()
    const setCookies = typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : (res.headers.get('set-cookie') || '').split(/,(?=\s*[^;]+=)/)

    const jar = {}
    for (const e of setCookies) {
      const [pair] = String(e).split(';')
      const i = pair.indexOf('=')
      if (i !== -1) jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim()
    }

    return {
      status: res.status,
      html,
      jar,
      cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; ')
    }
  }

  async function getPageData(slug) {
    const page = slug === 'chatgpt' ? '/chat' : `/${slug}/chat`
    const ck = `page:${slug}`
    const cached = cget(ck)
    if (cached) return { ...cached, page }

    let result = null

    try {
      result = await fetchPageWithGot(page)
    } catch {}

    if (!result || result.status >= 400) {
      try {
        result = await fetchPageWithImpit(page)
      } catch {}
    }

    if (!result || result.status >= 400) {
      throw new Error(`No se pudo obtener la página ${page} (HTTP ${result?.status || '?'})`)
    }

    const csrf = parseCsrf(result.html, result.jar)
    if (!csrf) throw new Error('No se pudo obtener CSRF token')

    const data = {
      page,
      csrf,
      cookie: result.cookie,
      status: result.status
    }

    cset(ck, data)
    return data
  }

  async function postChat(pageData, mdl, input) {
    const headers = {
      'Content-Type': 'application/json',
      'Accept': '*/*',
      'Origin': BASE,
      'Referer': BASE + pageData.page,
      'X-CSRF-TOKEN': pageData.csrf,
      'X-Requested-With': 'XMLHttpRequest',
      'Cookie': pageData.cookie,
      'User-Agent': UA,
      'sec-ch-ua': '"Chromium";v="140", "Not?A_Brand";v="8"',
      'sec-ch-ua-mobile': '?1',
      'sec-ch-ua-platform': '"Android"',
      'Sec-Fetch-Dest': 'empty',
      'Sec-Fetch-Mode': 'cors',
      'Sec-Fetch-Site': 'same-origin'
    }

    const r = await client.post(
      `${BASE}/api/chat`,
      {
        model: mdl.id,
        messages: [{ role: 'user', content: input }]
      },
      {
        headers,
        responseType: 'text',
        timeout: 60000
      }
    )

    if (r.status < 200 || r.status >= 300) {
      return { ok: false, status: r.status, body: String(r.data || '') }
    }

    const rawText = String(r.data || '')
    const content = rawText
      .split('\n')
      .filter(l => l.startsWith('data: '))
      .map(l => {
        try { return JSON.parse(l.slice(6)).choices?.[0]?.delta?.content || '' }
        catch { return '' }
      })
      .join('')

    return { ok: true, content: content.trim(), raw: rawText }
  }

  app.get('/ai/chatai', async (req, res) => {
    try {
      const { prompt, text, slug = 'gemini' } = req.query
      const input = prompt || text

      if (!input) {
        return res.status(400).json({
          status: false,
          message: 'Falta ?prompt= o ?text='
        })
      }

      let chosenSlug = String(slug).toLowerCase()
      let mdl

      if (chosenSlug === 'random' || chosenSlug === 'auto' || chosenSlug === '*') {
        chosenSlug = pickRandomSlug()
        mdl = MODELS[chosenSlug]
      } else {
        mdl = MODELS[chosenSlug]
        if (!mdl) {
          return res.status(400).json({
            status: false,
            message: `Modelo inválido. Usa: ${SLUGS.join(', ')} o 'random'`
          })
        }
      }

      const started = Date.now()

      let pageData = await getPageData(chosenSlug)
      let result = await postChat(pageData, mdl, input)

      if (!result.ok && result.status === 419) {
        cache.delete(`page:${chosenSlug}`)
        pageData = await getPageData(chosenSlug)
        result = await postChat(pageData, mdl, input)
      }

      if (!result.ok) {
        return res.status(result.status >= 400 && result.status < 600 ? result.status : 500).json({
          status: false,
          message: `HTTP ${result.status}`,
          detail: result.body.slice(0, 300)
        })
      }

      if (!result.content) {
        return res.status(500).json({
          status: false,
          message: 'Respuesta vacía de ChatAI',
          detail: result.raw.slice(0, 300)
        })
      }

      return res.json({
        status: true,
        data: {
          model: mdl.id,
          slug: chosenSlug,
          name: mdl.name,
          prompt: input,
          answer: result.content,
          time_ms: Date.now() - started
        }
      })

    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message,
        detail: err.response?.data ? String(err.response.data).slice(0, 300) : null,
        http_status: err.response?.status || null
      })
    }
  })

}