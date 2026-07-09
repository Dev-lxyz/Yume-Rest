module.exports = function (app) {

  const HEADERS = {
    'origin': 'https://www.everyvideo.app',
    'referer': 'https://www.everyvideo.app/',
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36'
  }

  async function everyVideo(url, quality = null) {
    // Metadata
    const meta = await fetch(
      `https://api.everyvideo.app/api/metadata/preview?url=${encodeURIComponent(url)}`,
      { headers: HEADERS }
    ).then(r => r.json())

    if (!meta?.video_formats?.length) throw new Error('No se encontraron formatos de video')

    // Seleccionar calidad
    const sorted = [...meta.video_formats].sort((a, b) => (b.height || 0) - (a.height || 0))
    const format = quality
      ? sorted.find(f => f.quality === quality || String(f.height) === String(quality)) || sorted[0]
      : sorted[0]

    // Iniciar descarga
    const { job_id } = await fetch('https://api.everyvideo.app/api/dl/start', {
      method: 'POST',
      headers: { ...HEADERS, 'content-type': 'application/json' },
      body: JSON.stringify({
        url,
        format_id: format.format_id,
        format: format.ext,
        title: meta.title
      })
    }).then(r => r.json())

    if (!job_id) throw new Error('No se pudo obtener el job_id')

    // Obtener link de descarga
    const dlRes = await fetch(
      `https://api.everyvideo.app/api/dl/${job_id}/download`,
      { headers: HEADERS, redirect: 'manual' }
    )

    const downloadUrl = dlRes.headers.get('location') || dlRes.url

    return {
      title:       meta.title,
      description: meta.description,
      thumbnail:   meta.thumbnail_url,
      uploader:    meta.uploader,
      duration:    meta.duration,
      upload_date: meta.upload_date,
      view_count:  meta.view_count,
      selected: {
        quality:     format.quality,
        resolution:  format.resolution,
        ext:         format.ext,
        size_mb:     format.file_size_mb,
        vcodec:      format.vcodec,
        acodec:      format.acodec,
      },
      formats: meta.video_formats.map(f => ({
        quality:    f.quality,
        resolution: f.resolution,
        ext:        f.ext,
        size_mb:    f.file_size_mb,
        vcodec:     f.vcodec,
        premium:    f.requires_premium,
      })),
      download_url: downloadUrl
    }
  }

  // GET /download/everyvideo?url=...&quality=720p
  app.get('/download/aio/v3', async (req, res) => {
    try {
      const { url, quality } = req.query

      if (!url)
        return res.json({ status: false, error: 'Falta parametro ?url=' })

      const result = await everyVideo(url, quality || null)
      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}