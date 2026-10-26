/*
 * YouTube Downloader (yt-dlp) - JSON Only
 * Base  : https://www.youtube.com
 * Route : GET /download/ytdlp
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const { spawnSync } = require('child_process')

  // Ruta a tu binario de yt-dlp. Si está en el PATH del sistema, usa 'yt-dlp'.
  const YTDLP = './yt-dlp' 

  function extractId(url) {
    return String(url).match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/)?.[1] || null
  }

  function runYtdlp(args, timeout = 30000) {
    // Se añade --no-warnings para un output más limpio
    const r = spawnSync(`${YTDLP} ${args}`, {
      shell: true,
      encoding: 'utf8',
      timeout: timeout
    })

    if (r.error) throw new Error('Error al ejecutar yt-dlp: ' + r.error.message)
    
    // Si hay stderr (warnings), los ignoramos si el stdout tiene datos válidos
    if (!r.stdout || !r.stdout.trim()) {
      throw new Error('yt-dlp no devolvió datos. Revisa el stderr: ' + (r.stderr || 'vacío'))
    }

    return r.stdout.trim()
  }

  app.get('/download/ytdlp', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: '❌ Falta el parámetro ?url=' })

      if (!extractId(url)) {
        return res.json({ status: false, message: '❌ URL de YouTube inválida' })
      }

      // --- MEJORA: Probar múltiples clientes para evitar el bot check ---
      // Se intenta con 'tv' y 'web' que suelen funcionar mejor que 'android' ahora.
      // Se añade --dump-json (-j) para obtener toda la info sin descargar.
      const args = `-j --extractor-args "youtube:player_client=tv,web,android" --no-warnings "${url}"`
      
      const stdout = runYtdlp(args)
      
      // yt-dlp puede devolver varias líneas JSON (playlists), tomamos la primera (el video)
      const line = stdout.split('\n').find(Boolean)
      const info = JSON.parse(line)

      // Extraer solo la info relevante y las URLs de los formatos
      const formats = (info.formats || []).map(f => ({
        format_id: f.format_id,
        ext: f.ext,
        resolution: f.resolution || (f.height ? `${f.height}p` : null),
        url: f.url, // URL directa de descarga
        filesize: f.filesize || f.filesize_approx || null,
        vcodec: f.vcodec,
        acodec: f.acodec
      })).filter(f => f.url) // Solo formatos con URL directa

      // Formatear fecha
      const uploadDate = info.upload_date
        ? info.upload_date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')
        : null

      // Devolver JSON limpio y estructurado
      res.json({
        status: true,
        data: {
          id: info.id,
          title: info.title,
          description: info.description,
          uploader: info.uploader,
          channel: info.channel,
          channel_url: info.channel_url,
          upload_date: uploadDate,
          duration: info.duration,
          duration_string: info.duration_string,
          view_count: info.view_count,
          like_count: info.like_count,
          comment_count: info.comment_count,
          categories: info.categories || [],
          tags: info.tags || [],
          thumbnail: info.thumbnail,
          webpage_url: info.webpage_url,
          formats: formats // Array con las URLs directas
        }
      })

    } catch (err) {
      // Devolver el error en JSON para que el cliente sepa qué pasó
      res.json({ 
        status: false, 
        message: err.message,
        hint: "Si el error persiste, YouTube está bloqueando la IP del servidor. Usa un proxy residencial o cookies de una cuenta de YouTube."
      })
    }
  })
}