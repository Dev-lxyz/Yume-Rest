module.exports = function (app) {
  const axios = require('axios')

  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36'

  const client = axios.create({
    timeout: 30000,
    validateStatus: s => s < 600,
    transformResponse: [v => v],
    maxRedirects: 10
  })

  const sleep = ms => new Promise(r => setTimeout(r, ms))

  function safeJson(d) {
    if (typeof d === 'string') {
      try { return { ok: true, data: JSON.parse(d) } }
      catch (e) { return { ok: false, error: e.message, data: d } }
    }
    return { ok: true, data: d }
  }

  function extractVideoId(url) {
    const m = String(url).match(
      /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i
    )
    return m ? m[1] : null
  }

  function truncate(v, max = 3000) {
    if (typeof v !== 'string') {
      try { v = JSON.stringify(v, null, 2) } catch { v = String(v) }
    }
    return v.length > max ? v.slice(0, max) + `\n...(${v.length - max} chars truncados)` : v
  }

  // ═══════════════════════════════════════════════════════════
  //  CORE con trace detallado
  // ═══════════════════════════════════════════════════════════
  async function convertViaConvert1sTraced(url, quality) {
    const t0 = Date.now()
    const trace = []
    const push = (step, data) => trace.push({
      step,
      t: +((Date.now() - t0) / 1000).toFixed(2),
      ...data
    })

    const headers = {
      'Origin': 'https://media.ytmp3.gg',
      'Referer': 'https://media.ytmp3.gg/',
      'User-Agent': UA,
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/plain, */*'
    }

    const body = {
      url,
      os: 'macos',
      output: { type: 'video', format: 'mp4', quality },
      audio: { bitrate: '320k' }
    }

    push('1. request-body', { body })

    // ─── PASO 1: POST ───
    let conv
    try {
      const res = await client.post(
        'https://hub.convert1s.com/api/download',
        body,
        { headers, timeout: 20000 }
      )

      const parsed = safeJson(res.data)

      if (!parsed.ok) {
        push('1. post-parse-error', {
          httpStatus: res.status,
          parseError: parsed.error,
          rawResponse: truncate(res.data),
          responseHeaders: res.headers
        })
        return {
          ok: false,
          stage: 'post-parse',
          trace,
          time_ms: Date.now() - t0
        }
      }

      conv = parsed.data
      push('1. post-ok', {
        httpStatus: res.status,
        response: conv
      })

    } catch (e) {
      push('1. post-exception', {
        message: e.message,
        code: e.code,
        httpStatus: e.response?.status,
        responseData: e.response?.data ? truncate(e.response.data) : null,
        responseHeaders: e.response?.headers || null
      })
      return {
        ok: false,
        stage: 'post-exception',
        error: e.message,
        trace,
        time_ms: Date.now() - t0
      }
    }

    if (!conv?.statusUrl) {
      push('1. no-statusUrl', { conv })
      return {
        ok: false,
        stage: 'no-statusUrl',
        trace,
        time_ms: Date.now() - t0
      }
    }

    push('1. statusUrl-obtained', {
      statusUrl: conv.statusUrl,
      selectedQuality: conv.selectedQuality || null
    })

    // ─── PASO 2: polling ───
    const attempts = []

    for (let i = 0; i < 25; i++) {
      await sleep(1500)

      let statusData
      let httpStatus
      const tAttempt = Date.now()

      try {
        const res = await client.get(conv.statusUrl, { headers, timeout: 15000 })
        httpStatus = res.status
        const parsed = safeJson(res.data)

        if (!parsed.ok) {
          attempts.push({
            i: i + 1,
            t: +((Date.now() - t0) / 1000).toFixed(2),
            httpStatus,
            parseError: parsed.error,
            rawResponse: truncate(res.data, 1000)
          })
          continue
        }

        statusData = parsed.data
      } catch (e) {
        attempts.push({
          i: i + 1,
          t: +((Date.now() - t0) / 1000).toFixed(2),
          httpStatus: e.response?.status,
          exception: e.message
        })
        continue
      }

      attempts.push({
        i: i + 1,
        t: +((Date.now() - t0) / 1000).toFixed(2),
        ms: Date.now() - tAttempt,
        httpStatus,
        status: statusData?.status ?? null,
        progress: statusData?.progress ?? null,
        hasDownloadUrl: !!statusData?.downloadUrl,
        raw: statusData
      })

      if (statusData?.status === 'completed' && statusData?.downloadUrl) {
        push('2. completed', { attempts, finalResponse: statusData })
        return {
          ok: true,
          stage: 'completed',
          url: statusData.downloadUrl,
          quality: conv.selectedQuality || statusData.quality || quality,
          filename: statusData.filename || null,
          size: statusData.filesize || statusData.size || null,
          extension: statusData.extension || 'mp4',
          raw: statusData,
          convRaw: conv,
          attempts,
          trace,
          time_ms: Date.now() - t0
        }
      }

      if (['failed', 'error'].includes(statusData?.status)) {
        push('2. conversion-failed', { attempts, finalResponse: statusData })
        return {
          ok: false,
          stage: 'conversion-' + statusData.status,
          raw: statusData,
          convRaw: conv,
          attempts,
          trace,
          time_ms: Date.now() - t0
        }
      }
    }

    push('2. timeout-polling', { attempts })
    return {
      ok: false,
      stage: 'timeout-polling',
      convRaw: conv,
      attempts,
      trace,
      time_ms: Date.now() - t0
    }
  }

  // ═══════════════════════════════════════════════════════════
  //  ENDPOINT
  // ═══════════════════════════════════════════════════════════
  app.get('/test/convert1s', async (req, res) => {
    try {
      const { url, quality = '720p' } = req.query

      if (!url) {
        return res.json({
          status: false,
          message: '❀ Falta parametro ?url=',
          ejemplo: '/test/convert1s?url=https://youtu.be/PIVr5H9EShI&quality=720p'
        })
      }

      const id = extractVideoId(url)
      if (!id) {
        return res.json({
          status: false,
          message: '❀ URL de YouTube inválida',
          url_recibida: url
        })
      }

      const q = String(quality).toLowerCase().replace(/p$/, '') + 'p'
      const validQualities = ['360p', '480p', '720p', '1080p', '1440p', '2160p']

      if (!validQualities.includes(q)) {
        return res.json({
          status: false,
          message: `❀ Calidad "${quality}" no válida`,
          available_qualities: validQualities
        })
      }

      const result = await convertViaConvert1sTraced(url, q)

      return res.json({
        status: result.ok,
        meta: {
          url_input: url,
          videoId: id,
          quality_pedida: q,
          time_ms: result.time_ms
        },
        ...(result.ok
          ? {
              data: {
                url: result.url,
                quality: result.quality,
                filename: result.filename,
                size: result.size,
                extension: result.extension,
                source: 'convert1s'
              },
              attempts_count: result.attempts.length,
              raw_completed: result.raw,
              raw_conv: result.convRaw
            }
          : {
              stage_failed: result.stage,
              error: result.error || null,
              raw: result.raw || null,
              raw_conv: result.convRaw || null
            }),
        attempts: result.attempts,
        trace: result.trace
      })

    } catch (err) {
      return res.json({
        status: false,
        message: err.message,
        stack: err.stack
      })
    }
  })
}