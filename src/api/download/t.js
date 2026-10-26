/*
 * YouTube Downloader (yt-dlp) - JSON + Proxy Rotation
 * Base  : https://www.youtube.com
 * Route : GET /download/ytdlp
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const { spawnSync } = require('child_process')
  const axios = require('axios')
  const { HttpsProxyAgent } = require('https-proxy-agent')

  const YTDLP = './yt-dlp'
  const PROXY_API = 'https://api.ikyyxd.my.id/v2l/proxy-free/ikyy-xsample'
  const MAX_ATTEMPTS = 5

  // ─── Cache de proxies (3 min) ───
  let proxyCache = { list: [], at: 0 }

  async function fetchProxies() {
    if (proxyCache.list.length && Date.now() - proxyCache.at < 3 * 60 * 1000) {
      return proxyCache.list
    }

    try {
      const res = await axios.get(PROXY_API, { timeout: 10000 })
      const list = Array.isArray(res.data)
        ? res.data.filter(p => typeof p === 'string' && p.split(':').length === 4)
        : []

      proxyCache = { list, at: Date.now() }
      return list
    } catch {
      return proxyCache.list
    }
  }

  // ─── Convertir "ip:port:user:pass" a URL de proxy ───
  function proxyToUrl(proxyStr) {
    if (!proxyStr) return null
    const parts = String(proxyStr).split(':')
    if (parts.length !== 4) return null
    return `http://${parts[2]}:${parts[3]}@${parts[0]}:${parts[1]}`
  }

  // ─── Extraer ID ───
  function extractId(url) {
    return String(url).match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/)?.[1] || null
  }

  // ─── Ejecutar yt-dlp (con proxy opcional) ───
  function runYtdlp(url, proxyUrl = null, timeout = 30000) {
    const proxyArg = proxyUrl ? `--proxy "${proxyUrl}"` : ''
    const args = `-j --no-warnings --extractor-args "youtube:player_client=tv,web,android" ${proxyArg} "${url}"`

    const r = spawnSync(`${YTDLP} ${args}`, {
      shell: true,
      encoding: 'utf8',
      timeout
    })

    if (r.error) throw new Error('yt-dlp error: ' + r.error.message)
    if (!r.stdout || !r.stdout.trim()) {
      const errMsg = (r.stderr || '').trim()
      throw new Error(errMsg || 'yt-dlp no devolvió datos')
    }

    return r.stdout.trim()
  }

  // ─── Detectar errores que vale la pena reintentar con otro proxy ───
  function isRetryableError(errMsg) {
    return /429|sign in to confirm|not a bot|unable to download webpage|too many requests|blocked/i.test(errMsg)
  }

  // ═══════════════════════════════════════════
  //  HANDLER con rotación de proxies
  // ═══════════════════════════════════════════
  app.get('/download/ytdlp', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: '❀ Falta parametro ?url=' })
      }

      if (!extractId(url)) {
        return res.json({ status: false, message: '❀ URL de YouTube inválida' })
      }

      const started = Date.now()
      const proxies = await fetchProxies()

      let lastError = null
      let info = null
      let proxyUsed = null
      let attempt = 0

      // ─── Intento 1: sin proxy (rápido si funciona) ───
      try {
        const stdout = runYtdlp(url, null)
        info = JSON.parse(stdout.split('\n').find(Boolean))
        proxyUsed = 'none'
      } catch (e) {
        lastError = e.message

        // ─── Si falla y hay proxies → rotar ───
        if (proxies.length && isRetryableError(e.message)) {
          const shuffled = [...proxies].sort(() => Math.random() - 0.5)

          for (const proxyStr of shuffled) {
            if (attempt >= MAX_ATTEMPTS) break
            attempt++

            const proxyUrl = proxyToUrl(proxyStr)
            if (!proxyUrl) continue

            try {
              const stdout = runYtdlp(url, proxyUrl)
              info = JSON.parse(stdout.split('\n').find(Boolean))
              proxyUsed = proxyStr
              break
            } catch (e2) {
              lastError = e2.message
              continue
            }
          }
        }

        if (!info) {
          return res.json({
            status: false,
            message: 'No se pudo obtener la info después de ' + (attempt + 1) + ' intentos',
            error: lastError,
            hint: 'YouTube está bloqueando la IP del server. Usa cookies o proxies residenciales.',
            proxies_tried: attempt,
            time_ms: Date.now() - started
          })
        }
      }

      // ─── Extraer formatos ───
      const formats = (info.formats || [])
        .map(f => ({
          format_id: f.format_id,
          ext: f.ext,
          resolution: f.resolution || (f.height ? `${f.height}p` : null),
          url: f.url || null,
          filesize: f.filesize || f.filesize_approx || null,
          vcodec: f.vcodec,
          acodec: f.acodec
        }))
        .filter(f => f.url)

      const uploadDate = info.upload_date
        ? info.upload_date.replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')
        : null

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
          tags: (info.tags || []).slice(0, 20),
          thumbnail: info.thumbnail,
          webpage_url: info.webpage_url || url,
          formats
        },
        proxy_used: proxyUsed,
        attempts: attempt + 1,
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