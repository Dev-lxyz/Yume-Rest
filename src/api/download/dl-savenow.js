module.exports = function (app) {

  const BASE = 'https://p.savenow.to'
  const DEFAULT_APIKEY = 'dfcb6d76f2f6a9894gjkege8a4ab232222'
  const REFERER = 'https://en.loader.to/'
  const FORMATS = ['mp3','m4a','webm','aac','flac','opus','ogg','wav','144','240','360','480','720','1080','1440','4k']

  const HEADERS = {
    'accept': '*/*',
    'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
    'cache-control': 'no-cache',
    'pragma': 'no-cache',
    'Referer': REFERER
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms))

  async function health() {
    try { await fetch(`${BASE}/api/health`, { method: 'HEAD', headers: HEADERS }) } catch {}
  }

  async function requestDownload(sourceUrl, format, apikey, addInfo) {
    const params = new URLSearchParams({ format, url: sourceUrl, apikey })
    if (addInfo) params.set('add_info', '1')
    const res = await fetch(`${BASE}/api/v2/download?${params}`, { headers: HEADERS })
    const data = await res.json()
    if (!data.success) throw new Error(data.error || 'Request rechazado por el servidor')
    return data
  }

  async function checkProgress(id) {
    const res = await fetch(`${BASE}/api/progress?id=${encodeURIComponent(id)}&_=${Date.now()}`, { headers: HEADERS })
    return res.json()
  }

  function isFailure(progress) {
    if (progress.error) return true
    const text = (progress.text || '').toLowerCase()
    return text.includes('fail') || text.includes('error') || text.includes('gagal')
  }

  async function waitForResult(id, intervalMs = 1500, maxAttempts = 60) {
    for (let i = 0; i < maxAttempts; i++) {
      const progress = await checkProgress(id)
      if (progress.download_url) return progress
      if (isFailure(progress)) throw new Error(progress.text || progress.error || 'Proceso fallido')
      await sleep(intervalMs)
    }
    throw new Error('Timeout esperando resultado')
  }

  async function probe(url) {
    try {
      const res = await fetch(url, { method: 'HEAD', headers: { Referer: REFERER } })
      return {
        ok: res.ok,
        status: res.status,
        content_type: res.headers.get('content-type') || null,
        size_bytes: res.headers.get('content-length') ? Number(res.headers.get('content-length')) : null,
        size_mb: res.headers.get('content-length') ? (Number(res.headers.get('content-length')) / 1024 / 1024).toFixed(2) : null
      }
    } catch { return null }
  }

  async function loaderDownload(sourceUrl, format, apikey) {
    if (!FORMATS.includes(format)) throw new Error(`Formato inválido. Usa: ${FORMATS.join(', ')}`)

    await health()

    const initial = await requestDownload(sourceUrl, format, apikey || DEFAULT_APIKEY, true)
    let final = initial
    if (!initial.url && !initial.download_url) {
      final = await waitForResult(initial.id)
    }

    const downloadUrl = final.download_url || final.url || initial.url
    const fileInfo = await probe(downloadUrl)

    return {
      title:        initial.info?.title    || null,
      thumbnail:    initial.info?.image    || null,
      format,
      id:           initial.id,
      download_url: downloadUrl,
      filename:     final.filename         || null,
      expires_in:   final.expires_in       || null,
      file:         fileInfo
    }
  }

  // GET /download/loaderto?url=...&format=mp3
  app.get('/download/loaderto', async (req, res) => {
    try {
      const { url, format = 'mp3', apikey } = req.query

      if (!url)
        return res.json({ status: false, error: 'Falta parametro ?url=' })

      if (!FORMATS.includes(format))
        return res.json({ status: false, error: `Formato inválido. Usa: ${FORMATS.join(', ')}` })

      const result = await loaderDownload(url, format, apikey)
      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // GET /download/loaderto/formats → ver formatos disponibles
  app.get('/download/loaderto/formats', (req, res) => {
    res.json({
      status: true,
      audio:  ['mp3','m4a','webm','aac','flac','opus','ogg','wav'],
      video:  ['144','240','360','480','720','1080','1440','4k']
    })
  })

}