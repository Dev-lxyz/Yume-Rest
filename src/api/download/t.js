/**
 * endpoint-cnvmp3.js — cnvmp3.com downloader endpoint (Express)
 *
 * Uso:
 *   GET /download/cnvmp3?url=<youtube_url>&format=mp3|mp4
 *
 *   format:
 *     - mp3 / audio  -> audio (modo "audio")
 *     - mp4 / video  -> video (modo "auto")
 *
 * Respuesta OK:
 *   {
 *     status: true,
 *     code: 200,
 *     input: { url, format },
 *     result: {
 *       title: "...",
 *       format: "mp3" | "mp4",
 *       download_url: "https://...",
 *       original_url: "https://..."
 *     }
 *   }
 *
 * Respuesta error:
 *   {
 *     status: false,
 *     code: <http status>,
 *     input: { url, format },
 *     error: "..."
 *   }
 */

const BASE_URL = 'https://cnvmp3.com'
const FETCH_URL = `${BASE_URL}/fetch.php`

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Referer': `${BASE_URL}/`,
  'Origin': BASE_URL,
  'Content-Type': 'application/json',
  'Accept': 'application/json'
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

function normalizeFormat(format = 'mp3') {
  const f = String(format).toLowerCase()
  if (f === 'mp4' || f === 'video') return { mode: 'auto', label: 'mp4' }
  return { mode: 'audio', label: 'mp3' }
}

async function cnvmp3(url, format = 'mp3') {
  if (!url) throw new Error('Parameter url diperlukan')

  const { mode: downloadMode, label } = normalizeFormat(format)

  const MAX_RETRIES = 5
  const RETRY_DELAY_MS = 2000

  let retries = 0
  let lastRes = null

  while (retries < MAX_RETRIES) {
    const payload = {
      url,
      downloadMode,
      filenameStyle: 'basic'
    }

    const res = await fetch(FETCH_URL, {
      method: 'POST',
      headers: HEADERS,
      body: JSON.stringify(payload)
    })

    lastRes = await res.json().catch(() => null)

    if (lastRes && lastRes.status === 'rate-limit') {
      retries++
      await sleep(RETRY_DELAY_MS)
      continue
    }

    break
  }

  if (!lastRes) throw new Error('Tidak mendapat respon dari server cnvmp3')
  if (lastRes.error) {
    throw new Error(
      typeof lastRes.error === 'string'
        ? lastRes.error
        : (lastRes.error.code || lastRes.error.message || 'Gagal memproses media')
    )
  }

  if (lastRes.url) {
    return {
      title: lastRes.filename || '',
      format: label,
      download_url: lastRes.url,
      original_url: url
    }
  }

  throw new Error('URL download tidak ditemukan pada respon cnvmp3')
}

module.exports = function (app) {
  app.get('/download/cnvmp3/v2', async (req, res) => {
    const { url, format = 'mp3' } = req.query

    if (!url) {
      return res.json({
        status: false,
        code: 400,
        input: { url: null, format },
        error: 'Falta parámetro ?url='
      })
    }

    const input = { url, format: normalizeFormat(format).label }

    try {
      const result = await cnvmp3(url, format)

      return res.json({
        status: true,
        code: 200,
        input,
        result
      })
    } catch (err) {
      return res.json({
        status: false,
        code: 500,
        input,
        error: err.message
      })
    }
  })
}