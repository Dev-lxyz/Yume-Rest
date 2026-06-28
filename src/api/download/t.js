module.exports = function (app) {

  const cheerio = require('cheerio')
  const makeFetchCookie = require('fetch-cookie')

  const BASE = 'https://id.tunexa.io'
  const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36'

  const hdrs = {
    'User-Agent': UA,
    'Origin': BASE,
    'Referer': `${BASE}/`,
    'X-Requested-With': 'XMLHttpRequest'
  }

  async function solveTurnstile() {
    const res = await fetch('https://cf-solver-renofc.my.id/api/solvebeta', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: BASE, siteKey: '0x4AAAAAACvMRVBY7pAdKlfv', mode: 'turnstile-min' })
    })
    const data = await res.json()
    if (!data?.token?.result?.token) throw new Error('Solver gagal: ' + JSON.stringify(data))
    return data.token.result.token
  }

  async function getCsrfToken(fetchw) {
    const res = await fetchw(BASE, { headers: { 'User-Agent': UA } })
    const html = await res.text()
    const $ = cheerio.load(html)
    const token = $('meta[name="csrf-token"]').attr('content')
    if (!token) throw new Error('No se pudo obtener el CSRF token')
    return token
  }

  async function getFormats(fetchw, videoUrl, csrfToken) {
    const res = await fetchw(`${BASE}/format-options`, {
      method: 'POST',
      headers: { ...hdrs, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      body: new URLSearchParams({ video_url: videoUrl, _token: csrfToken })
    })
    return res.json()
  }

  async function convert(fetchw, videoUrl, csrfToken, cfToken, opts = {}) {
    const {
      download_type = 'audio',
      audio_format = 'mp3',
      audio_quality = '320K',
      selected_itag = '',
      selected_ext = 'mp3',
      selected_quality_label = '320K',
      prefetched_title = '',
      prefetched_duration = '',
      prefetched_thumbnail = ''
    } = opts

    const body = new URLSearchParams({
      _token: csrfToken,
      video_url: videoUrl,
      trim_audio: 'false',
      start_time: '',
      end_time: '',
      download_type,
      audio_format,
      audio_quality,
      selected_itag,
      selected_ext,
      selected_quality_label,
      is_fast: '0',
      prefetched_title,
      prefetched_duration,
      prefetched_thumbnail,
      separate_vocals: '0',
      detect_original_audio: '',
      youtube_target: 'video',
      'cf-turnstile-response': cfToken
    })

    const res = await fetchw(`${BASE}/convert`, {
      method: 'POST',
      headers: {
        ...hdrs,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-CSRF-TOKEN': csrfToken
      },
      body
    })

    return res.json()
  }

  async function pollStatus(fetchw, conversionId, interval = 3000, maxTry = 30) {
    for (let i = 0; i < maxTry; i++) {
      await new Promise(r => setTimeout(r, interval))
      const ts = Date.now()
      const res = await fetchw(`${BASE}/conversion-status/${conversionId}?_ts=${ts}`, {
        headers: hdrs
      })
      const data = await res.json()
      if (data.status === 'done') return data
      if (data.status === 'error') throw new Error(JSON.stringify(data))
    }
    throw new Error('Timeout polling')
  }

  async function tunexaDown(videoUrl, opts = {}) {
    // CookieJar fresco por request
    const fetchw = makeFetchCookie(globalThis.fetch)

    const csrfToken = await getCsrfToken(fetchw)
    const formats = await getFormats(fetchw, videoUrl, csrfToken)

    const opts2 = {
      prefetched_title    : formats.video?.title || '',
      prefetched_duration : formats.video?.duration || '',
      prefetched_thumbnail: formats.video?.thumbnail || '',
      ...opts
    }

    const cfToken = await solveTurnstile()
    const conv = await convert(fetchw, videoUrl, csrfToken, cfToken, opts2)

    if (!conv.conversion_id) throw new Error(JSON.stringify(conv))

    const result = await pollStatus(fetchw, conv.conversion_id)

    return {
      title       : result.title,
      duration    : result.duration,
      thumbnail   : result.thumbnail,
      download_url: result.download_url,
      format      : result.audio_format
    }
  }

  app.get('/download/tunexa', async (req, res) => {
    try {
      const { url, format = 'mp3', quality } = req.query

      if (!url) {
        return res.json({
          status: false,
          error: 'Falta parametro ?url='
        })
      }

      const fmt = format.toLowerCase()

      let opts

      if (fmt === 'mp4') {
        const q = quality || '1080'
        opts = {
          download_type         : 'video',
          audio_format          : 'mp4',
          audio_quality         : 'best',
          selected_itag         : `bestvideo[height<=${q}][ext=mp4]+bestaudio[ext=m4a]/best[height<=${q}]`,
          selected_ext          : 'mp4',
          selected_quality_label: `${q}p_merged`
        }
      } else {
        const q = quality || '320K'
        opts = {
          download_type         : 'audio',
          audio_format          : 'mp3',
          audio_quality         : q,
          selected_ext          : 'mp3',
          selected_quality_label: q
        }
      }

      const result = await tunexaDown(url, opts)

      res.json({
        status: true,
        data  : result
      })

    } catch (err) {
      res.json({
        status: false,
        error : err.message
      })
    }
  })

}
