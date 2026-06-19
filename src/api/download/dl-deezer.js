const axios = require('axios')
const crypto = require('crypto')

const FLAC_BASE       = 'https://flacdownloader.com'
const UP1_BASE        = 'https://up1.sr00.workers.dev'
const DOWNLOAD_ACCESS = 'l@p*gute)77=g5clebcp4lz#=x%(*rwg+ku0_)bh=&%6wg!a'
const UA              = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

function getTrackId(url) {
  const m = url.match(/track\/(\d+)/)
  if (!m) throw new Error('URL de Deezer inválida — debe contener /track/<id>')
  return m[1]
}

// ─── Token ───────────────────────────────────────────────────
async function getToken(id, format) {
  const { data, status } = await axios.get(
    `${FLAC_BASE}/flac/download-token`,
    {
      params: { t: id, f: format },
      headers: {
        Accept: '*/*',
        Referer: `${FLAC_BASE}/`,
        'User-Agent': UA,
        'x-download-access': DOWNLOAD_ACCESS,
      },
      timeout: 15000,
      validateStatus: () => true,
    }
  )

  if (status !== 200 || !data?.token)
    throw new Error(`Token request falló (HTTP ${status}): ${JSON.stringify(data).slice(0, 200)}`)

  return data
}

// ─── Descargar track ─────────────────────────────────────────
async function downloadTrack(id, format) {
  const token = await getToken(id, format)

  const res = await axios.get(`${FLAC_BASE}/flac/download`, {
    params: { t: id, f: format, token: token.token, expires: token.expires },
    headers: { Accept: '*/*', Referer: `${FLAC_BASE}/`, 'User-Agent': UA },
    responseType: 'arraybuffer',
    timeout: 60000,
    validateStatus: () => true,
  })

  if (res.status !== 200)
    throw new Error(`Descarga falló (HTTP ${res.status}) — el track puede no estar disponible en formato ${format}`)

  const buffer = Buffer.from(res.data)
  const filename = res.headers['content-disposition']
    ?.match(/filename="?([^"]+)/i)?.[1] || `${id}.${format.toLowerCase()}`

  if (buffer.length < 1000)
    throw new Error('Archivo descargado demasiado pequeño — probablemente sea un error JSON, no audio')

  return { buffer, filename }
}

// ─── Upload a up1 ────────────────────────────────────────────
async function uploadToUp1(buffer, filename, mimetype) {
  const { data: start } = await axios.post(
    `${UP1_BASE}/api/start`,
    { filename, mimetype, size: buffer.length },
    { headers: { 'content-type': 'application/json' }, timeout: 15000 }
  )

  const md5 = crypto.createHash('md5').update(buffer).digest('base64')

  const { data: signed } = await axios.post(
    `${UP1_BASE}/api/upload`,
    {
      md5, part: 1,
      region: start.region,
      size: buffer.length,
      upload_id: start.upload_id,
      uri: start.uri,
      location_url: start.location_url,
    },
    { headers: { 'content-type': 'application/json' }, timeout: 15000 }
  )

  const put = await axios.put(signed.url, buffer, {
    headers: signed.headers,
    timeout: 60000,
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
  })

  const etag = put.headers['etag']
  if (!etag) throw new Error('No se obtuvo ETag del upload a up1')

  const { data: done } = await axios.post(
    `${UP1_BASE}/api/complete`,
    {
      filename, mimetype,
      size: buffer.length,
      region: start.region,
      upload_id: start.upload_id,
      uri: start.uri,
      location_url: start.location_url,
      parts: [{ part_number: 1, etag }],
    },
    { headers: { 'content-type': 'application/json' }, timeout: 15000 }
  )

  if (!done?.url) throw new Error('up1 no devolvió URL final')

  return done.url
}

// ─── Resolver link de up1 ──────────────────────────────────────
async function resolveUp1(up1Url) {
  const { data: html } = await axios.get(up1Url, {
    headers: { 'User-Agent': UA, Referer: `${UP1_BASE}/` },
    timeout: 15000,
  })

  const download = html.match(/window\.location\.href\s*=\s*"([^"]+)"/)?.[1]
  if (!download) throw new Error('No se encontró enlace de descarga en la página de up1')

  const filename = html.match(/confirm\("Do you want to download '([^']+)'/)?.[1] || null

  return { filename, download }
}

// ─── Endpoint ────────────────────────────────────────────────
module.exports = function (app) {

  app.get('/download/deezer', async (req, res) => {
    try {
      const { url, format = 'mp3' } = req.query

      if (!url)
        return res.status(400).json({ status: false, error: 'Falta ?url=' })

      if (!url.includes('deezer.com'))
        return res.status(400).json({ status: false, error: 'URL no soportada — usa una URL de Deezer' })

      const id = getTrackId(url)

      const file = await downloadTrack(id, format)
      const mimetype = format.toUpperCase() === 'FLAC' ? 'audio/flac' : 'audio/mpeg'

      const up1Url = await uploadToUp1(file.buffer, file.filename, mimetype)
      const resolved = await resolveUp1(up1Url)

      return res.json({
        status: true,
        data: {
          filename: file.filename,
          size: file.buffer.length,
          dl: resolved.download,
        },
      })

    } catch (err) {
      // Log completo en consola para debug, mensaje limpio al cliente
      console.error('[deezer download error]', err.message)
      return res.status(500).json({ status: false, error: err.message })
    }
  })

}