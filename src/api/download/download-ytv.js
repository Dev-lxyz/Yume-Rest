module.exports = function (app) {
  const axios = require('axios')

  const BASE = 'https://nevercap.ai'
  const START = `${BASE}/wapi/fileServer/file/file/uploadUrlOpen`
  const CHECK = `${BASE}/wapi/fileServer/file/file/uploadUrlStatusOpen`

  const HEADERS = {
    'content-type': 'application/json',
    'user-agent': 'Mozilla/5.0'
  }

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    headers: HEADERS
  })

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return JSON.parse(d) } catch { return null }
    }
    return d
  }

  function toMB(bytes) {
    if (!bytes || isNaN(bytes)) return null
    return +(Number(bytes) / 1024 / 1024).toFixed(2)
  }

  function extractId(url) {
    return url.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/)?.[1] || null
  }

  async function ytmp4(youtubeUrl, maxWait = 15) {
    // 1. Iniciar trabajo
    const startRes = await client.post(START, { url: youtubeUrl, parentId: -1 })
    const startData = safeJson(startRes.data)

    if (!startData?.success) {
      throw new Error(startData?.message || 'No se pudo obtener el ID')
    }

    const id = startData.data?.id
    if (!id) throw new Error('ID inválido devuelto por la API')

    // 2. Polling hasta obtener fileUrl
    let meta = null
    let fileUrl = null

    for (let i = 0; i < maxWait; i++) {
      const checkRes = await client.post(CHECK, { id })
      const checkData = safeJson(checkRes.data)

      meta = checkData?.data?.fileMetaInfo

      if (meta?.fileUrl) {
        fileUrl = meta.fileUrl
        break
      }

      await new Promise(r => setTimeout(r, 2000))
    }

    if (!fileUrl) throw new Error('Archivo no encontrado (timeout)')

    return {
      id: meta.id || id,
      title: meta.fileName || null,
      size: meta.fileSize || null,
      sizeMB: toMB(meta.fileSize),
      type: meta.fileType || null,
      url: meta.fileUrl
    }
  }

  app.get('/download/ytv', async (req, res) => {
    try {
      const { url, wait = 15 } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url='
        })
      }

      if (!extractId(url)) {
        return res.json({
          status: false,
          message: '❀ URL de YouTube inválida'
        })
      }

      const started = Date.now()
      const maxWait = Math.min(Math.max(parseInt(wait) || 15, 1), 30)

      const result = await ytmp4(url, maxWait)

      res.json({
        status: true,
        data: result,
        time_ms: Date.now() - started
      })

    } catch (err) {
      res.json({
        status: false,
        message: err.message
      })
    }
  })

}