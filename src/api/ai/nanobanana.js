/*
   Create: t.me/AwasPhpJir
   RestApis: api.ikyyxd.my.id
   Note: Edit Image AI con Bypass de Limite de Creditos usando Proxy
*/

const axios = require('axios')
const FormData = require('form-data')

const IkyyProxy = 'https://api.ikyyxd.my.id/v2l/proxy-free/ikyy-xsample'

const CONFIG = {
  baseUrl: 'https://api-v2.imgupscaler.ai',
  referer: 'https://magiceraser.org/',
  origin: 'https://magiceraser.org',
  userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'
}

// ─── cache de proxies en memoria, se refresca cada 10 min ───
let PROXY_LIST = []
let proxyListExp = 0
const PROXY_TTL = 10 * 60 * 1000

async function fetchProxies() {
  if (PROXY_LIST.length && Date.now() < proxyListExp) return PROXY_LIST

  const res = await axios.get(IkyyProxy, { timeout: 10000 })

  if (!Array.isArray(res.data) || res.data.length === 0) {
    throw new Error('El servicio de proxies devolvio datos vacios o invalidos')
  }

  PROXY_LIST = res.data.map(p => {
    const parts = p.split(':')
    if (parts.length !== 4) return null

    const [host, port, username, password] = parts
    return {
      protocol: 'http',
      host,
      port: parseInt(port),
      auth: { username, password }
    }
  }).filter(Boolean)

  proxyListExp = Date.now() + PROXY_TTL
  return PROXY_LIST
}

function generateRandomSerial() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = Math.random() * 16 | 0
    const v = c === 'x' ? r : (r & 0x3 | 0x8)
    return v.toString(16)
  })
}

function getCleanHeaders(formHeaders = {}) {
  return {
    'User-Agent': CONFIG.userAgent,
    'Origin': CONFIG.origin,
    'Referer': CONFIG.referer,
    'Product-Code': 'magiceraser',
    'Product-Serial': generateRandomSerial(),
    'Router-Key': 'photo_editor_me_v6',
    'Sec-Ch-Ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
    'Sec-Ch-Ua-Mobile': '?1',
    'Sec-Ch-Ua-Platform': '"Android"',
    ...formHeaders
  }
}

function getAxiosInstance(proxy) {
  return axios.create({
    baseURL: CONFIG.baseUrl,
    timeout: 30000,
    validateStatus: () => true,
    proxy
  })
}

async function checkRouterStatus(apiClient) {
  try {
    await apiClient.get('/api/pai/common/system-parameters', {
      params: { full_key: 'router_free.photo_editor_me_v6' },
      headers: getCleanHeaders()
    })
    return true
  } catch (err) {
    return false
  }
}

async function createJobFromUrl(apiClient, imageUrl, prompt) {
  const form = new FormData()
  form.append('model_name', 'magiceraser_v6')
  form.append('prompt', prompt)
  form.append('original_image_url', imageUrl)
  form.append('aspect_ratio', 'default')
  form.append('output_format', 'jpg')
  form.append('mode', 'editor')
  form.append('megapixels', '1')

  const res = await apiClient.post('/api/runtime/jobs/create-job', form, {
    headers: getCleanHeaders(form.getHeaders())
  })

  if (res.status !== 200 || !res.data?.code) {
    throw new Error(res.data?.message?.en || `Server Error (Code: ${res.status})`)
  }

  if (res.data.code !== 100000) {
    if (res.data.message?.en?.toLowerCase().includes('insufficient')) {
      throw new Error('INSUFFICIENT_CREDITS')
    }
    throw new Error(res.data.message?.en || `API Error (Code: ${res.data.code})`)
  }

  return res.data.result.job_id
}

async function pollJobStatus(apiClient, jobId, maxAttempts = 40, interval = 3000) {
  for (let i = 1; i <= maxAttempts; i++) {
    const res = await apiClient.get(`/api/runtime/jobs/get-job/${jobId}`, {
      headers: getCleanHeaders()
    })

    const status = res.data?.result?.status

    if (status === 1) return res.data.result.output_url
    if (status === -1) throw new Error('El proceso de IA fallo en el servidor')

    await new Promise(r => setTimeout(r, interval))
  }
  throw new Error('Timeout esperando el resultado de la IA')
}

async function editImage(imageUrl, prompt) {
  const proxies = await fetchProxies()
  const maxTotalAttempts = proxies.length * 2

  let lastError = null

  for (let attempt = 1; attempt <= maxTotalAttempts; attempt++) {
    const proxy = proxies[(attempt - 1) % proxies.length]

    try {
      const apiClient = getAxiosInstance(proxy)

      await checkRouterStatus(apiClient)
      const jobId = await createJobFromUrl(apiClient, imageUrl, prompt)
      const resultUrl = await pollJobStatus(apiClient, jobId)

      return {
        job_id: jobId,
        original_url: imageUrl,
        prompt,
        result_url: resultUrl,
        processed_at: new Date().toISOString(),
        attempts
      }

    } catch (error) {
      lastError = error
      // cualquier error (creditos, limite, prohibido, etc) rota al siguiente proxy
    }
  }

  throw new Error(`No se pudo procesar tras ${maxTotalAttempts} intentos. Ultimo error: ${lastError?.message}`)
}

module.exports = function (app) {

  // GET /ai/editimg2?image=https://...&prompt=...
  app.get('/ai/nanobanana', async (req, res) => {
    try {
      const { image, prompt } = req.query

      if (!image || !prompt) {
        return res.json({ status: false, message: '🍡 Faltan parametros ?image= y ?prompt=' })
      }

      const data = await editImage(image, prompt)

      res.json({ status: true, data })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })
}
