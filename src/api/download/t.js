module.exports = function (app) {
  const crypto = require('node:crypto')
  const { Readable } = require('node:stream')

  const hostName   = 'vidssave.com'
  const Auth       = '4c9b7d21'
  const apiDomain  = 'api-ak.vidssave.com'
  const apiBase    = 'https://test-api.vidssave.com/vapi/contentsite_api'
  const sseBase    = 'https://test-api.vidssave.com/vapi/sse/contentsite_api'
  const aseKey     = Buffer.from('4c9b7d2e'.repeat(3) + '4c9b7d21', 'utf8')
  const aseIV      = aseKey.subarray(0, 16)

  const UA = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Mobile Safari/537.36'

  function baseHeaders() {
    return {
      'Content-Type': 'application/x-www-form-urlencoded',
      'Origin': 'https://vidssave.com',
      'Referer': 'https://vidssave.com/',
      'User-Agent': UA
    }
  }

  function decrypt(payload) {
    const raw = Buffer.from(payload, 'base64')
    const d = crypto.createDecipheriv('aes-256-cbc', aseKey, aseIV)
    d.setAutoPadding(false)
    const out = Buffer.concat([d.update(raw), d.final()]).toString('utf8')
    return JSON.parse(out.replace(/\0+$/, ''))
  }

  async function callApi(endpoint, data) {
    const body = new URLSearchParams({
      hostname: hostName,
      auth: Auth,
      domain: apiDomain,
      ...data
    }).toString()

    const res = await fetch(`${apiBase}/${endpoint}`, {
      method: 'POST',
      headers: baseHeaders(),
      body
    })
    if (!res.ok) throw new Error(`${endpoint}: HTTP ${res.status}`)

    const text = await res.text()
    if (!text.trim()) throw new Error(`${endpoint}: respuesta vacía`)

    let json
    try { json = JSON.parse(text) } catch { throw new Error(`${endpoint}: respuesta no es JSON`) }

    if (json.status === 1 && typeof json.data === 'string') {
      return { status: 1, data: decrypt(json.data) }
    }
    return json
  }

  function sseUrl(endpoint, params) {
    const qs = new URLSearchParams(params).toString()
    return `${sseBase}/${endpoint}?${qs}`
  }

  async function pollTask(taskId) {
    const url = sseUrl('media/download_query', {
      task_id: taskId,
      download_domain: hostName,
      origin: 'content_site'
    })

    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/event-stream' } })
    if (!res.ok || !res.body) throw new Error(`download_query: HTTP ${res.status}`)

    const reader = Readable.fromWeb(res.body)
    let buffer = ''

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reader.destroy()
        reject(new Error('timeout esperando resultado de descarga (120 segundos)'))
      }, 120000)

      reader.on('data', chunk => {
        buffer += chunk.toString('utf8')
        let idx
        while ((idx = buffer.indexOf('\n\n')) !== -1) {
          const block = buffer.slice(0, idx)
          buffer = buffer.slice(idx + 2)

          const dataLine = block.split('\n').find(l => l.startsWith('data:'))
          if (!dataLine) continue

          let event
          try { event = JSON.parse(dataLine.slice(5).trim()) } catch { continue }

          if (event.status === 'success' && event.download_link) {
            clearTimeout(timer)
            reader.destroy()
            resolve(event)
          } else if (event.status === 'failed') {
            clearTimeout(timer)
            reader.destroy()
            reject(new Error('conversión falló en el servidor vidssave'))
          }
        }
      })

      reader.on('error', err => { clearTimeout(timer); reject(err) })
      reader.on('end', () => { clearTimeout(timer); reject(new Error('conexión SSE cerrada antes de que el resultado estuviera listo')) })
    })
  }

  function pickQuality(resources, wanted) {
    if (!wanted) return null
    const num = s => parseInt(String(s).replace(/[^0-9]/g, ''), 10) || 0
    const target = num(wanted)
    let best = null
    let bestDiff = Infinity
    for (const r of resources) {
      const diff = Math.abs(num(r.quality) - target)
      if (diff < bestDiff) {
        bestDiff = diff
        best = r
      }
    }
    return best
  }

  app.get('/download/vidssave', async (req, res) => {
    const { url, quality } = req.query

    if (!url) {
      return res.json({ status: false, message: '❀ Falta el parámetro ?url=' })
    }

    try {
      const parsed = await callApi('media/parse', { origin: 'source', link: url })
      if (parsed.status !== 1 || !parsed.data) {
        throw new Error(`parse falló: ${JSON.stringify(parsed).slice(0, 200)}`)
      }

      const info     = parsed.data
      const videos   = (info.resources || []).filter(r => r.type === 'video')
      const audios   = (info.resources || []).filter(r => r.type === 'audio')
      const pictures = (info.resources || []).filter(r => r.type === 'picture' || r.type === 'image')

      const summary = {
        source: url,
        id: info.id,
        title: info.title,
        duration: info.duration,
        thumbnail: info.thumbnail,
        counts: { video: videos.length, audio: audios.length, picture: pictures.length }
      }

      const targets = []
      const chosenVideo = quality ? pickQuality(videos, quality) : videos[0]
      const chosenAudio = audios[0]

      if (chosenVideo) targets.push({ kind: 'video', res: chosenVideo })
      if (!chosenVideo && chosenAudio) targets.push({ kind: 'audio', res: chosenAudio })
      if (pictures.length > 0) targets.push(...pictures.map(p => ({ kind: 'picture', res: p })))

      const downloads = []
      for (const t of targets) {
        const entry = {
          kind: t.kind,
          quality: t.res.quality || null,
          format: t.res.format || null,
          size_bytes: t.res.size || null,
          ext: t.res.format
            ? String(t.res.format).toLowerCase()
            : (t.kind === 'picture' ? 'jpg' : 'mp4')
        }

        try {
          const dl = await callApi('media/download', {
            request: t.res.resource_content,
            no_encrypt: 1
          })
          const taskId = dl && dl.data && dl.data.task_id
          if (!taskId) throw new Error('task_id no encontrado')

          const done = await pollTask(taskId)
          entry.download_url = done.download_link
          entry.filesize = done.filesize || entry.size_bytes
        } catch (err) {
          entry.error = err.message
        }

        downloads.push(entry)
      }

      res.json({ status: true, data: { ...summary, downloads } })
    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })
}