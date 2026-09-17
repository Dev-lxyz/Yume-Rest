/**
 * endpoint-youtube.js — YouTube downloader endpoint (Express)
 * Basado en el scraper de y2mate.rest usando content-service.opa-shan.workers.dev
 *
 * Uso:
 *   GET /download/youtube?url=<youtube_url>&format=mp4|mp3
 *
 *   format:
 *     - mp4  -> calidad 720 (video)
 *     - mp3  -> audio
 *
 * Respuesta:
 *   {
 *     status: "ready" | "failed" | "error",
 *     code: <http status>,
 *     input: { url, format },
 *     result: { ...datos del worker... }
 *   }
 */

const API = 'https://content-service.opa-shan.workers.dev'

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36'

const HEADERS = {
  'sec-ch-ua-platform': '"Windows"',
  'user-agent': UA,
  'sec-ch-ua': '"Chromium";v="152", "Not?A_Brand";v="24", "Google Chrome";v="152"',
  'content-type': 'application/json',
  'sec-ch-ua-mobile': '?0',
  'accept': '*/*',
  'origin': 'https://www.y2mate.rest',
  'sec-fetch-site': 'cross-site',
  'sec-fetch-mode': 'cors',
  'sec-fetch-dest': 'empty',
  'referer': 'https://www.y2mate.rest/',
  'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
  'priority': 'u=1, i'
}

const POLL_INTERVAL_MS = 2000
const MAX_WAIT_MS = 120000 // 2 min timeout de seguridad

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

function normalizeFormat(format = 'mp4') {
  const f = String(format).toLowerCase()
  if (f === 'mp3' || f === 'audio') return 'mp3'
  if (f === 'mp4' || f === 'video' || f === '720') return '720'
  // Permitir calidades explícitas
  if (/^\d{3,4}$/.test(f)) return f
  return '720'
}

function cleanJobFields(obj) {
  if (!obj || typeof obj !== 'object') return obj
  const { status_url, created_at, updated_at, expires_at, ...rest } = obj
  return rest
}

async function requestDownload(url, format) {
  const requestInput = {
    url,
    format: format === 'mp4' ? '720' : 'mp3'
  }

  // 1. POST inicial -> obtiene job_id
  const post = await fetch(`${API}/api/v1/downloads`, {
    method: 'POST',
    headers: HEADERS,
    body: JSON.stringify(requestInput)
  })

  let postData
  try { postData = await post.json() } catch { postData = {} }

  if (!postData.job_id) {
    return {
      status: postData.status || 'failed',
      code: post.status,
      result: cleanJobFields(postData)
    }
  }

  // 2. Polling hasta ready/failed/error
  const start = Date.now()
  while (true) {
    if (Date.now() - start > MAX_WAIT_MS) {
      return {
        status: 'error',
        code: 504,
        result: { message: 'Timeout esperando el resultado del job', job_id: postData.job_id }
      }
    }

    await sleep(POLL_INTERVAL_MS)

    const get = await fetch(`${API}/api/v1/downloads/${postData.job_id}`, {
      method: 'GET',
      headers: HEADERS
    })

    let result
    try { result = await get.json() } catch { result = {} }

    if (
      result.status === 'ready' ||
      result.status === 'failed' ||
      result.status === 'error'
    ) {
      return {
        status: result.status,
        code: get.status,
        result: cleanJobFields(result)
      }
    }
  }
}

module.exports = function (app) {
  app.get('/download/youtube', async (req, res) => {
    try {
      const { url, format = 'mp4' } = req.query

      if (!url) {
        return res.json({ status: false, error: 'Falta parámetro ?url=' })
      }

      const normalized = normalizeFormat(format)
      const input = { url, format: normalized }

      const { status, code, result } = await requestDownload(url, normalized)

      return res.json({
        status,
        code,
        input,
        result
      })
    } catch (err) {
      return res.json({
        status: 'error',
        code: 500,
        input: { url: req.query.url || null, format: req.query.format || null },
        result: { message: err.message }
      })
    }
  })
}