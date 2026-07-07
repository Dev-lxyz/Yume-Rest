const axios = require('axios')
const FormData = require('form-data')

module.exports = function (app) {

  // ─── Método 1: flowvideoplayer ─────────────────────────────
  async function teraboxFlow(videoUrl) {
    const BASE = 'https://flowvideoplayer.com'
    const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

    const sessionRes = await fetch(BASE, {
      method: 'GET',
      headers: { 'User-Agent': UA }
    })
    if (!sessionRes.ok) throw new Error(`Error obteniendo sesión: ${sessionRes.status}`)

    let cookieStr = ''
    if (typeof sessionRes.headers.getSetCookie === 'function') {
      cookieStr = sessionRes.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
    } else {
      const setCookie = sessionRes.headers.get('set-cookie')
      if (setCookie) cookieStr = setCookie.split(',').map(c => c.split(';')[0]).join('; ')
    }

    const html = await sessionRes.text()
    const tokenMatch = html.match(/name=["']csrf-token["']\s+content=["']([^"']+)["']/i)
    const token = tokenMatch ? tokenMatch[1] : null
    if (!token) throw new Error('CSRF Token no encontrado')

    const response = await fetch(`${BASE}/telegram/bot/search/video`, {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        'Content-Type': 'application/json',
        'X-CSRF-TOKEN': token,
        'X-Requested-With': 'XMLHttpRequest',
        'Cookie': cookieStr,
        'Origin': BASE,
        'Referer': `${BASE}/`,
      },
      body: JSON.stringify({ url: videoUrl })
    })

    if (!response.ok) throw new Error(`Error en la API: ${response.status}`)
    const result = await response.json()

    if (result.error === false && result.data?.length > 0) {
      const item = result.data[0]
      return {
        file_name:       item.file_name,
        thumbnail:       item.thumbnail,
        download_url:    item.download_url,
        stream_url:      item.stream_final_url || item.stream_url,
        file_size:       item.file_size,
        file_size_bytes: item.file_size_bytes,
        duration:        item.duration,
        extension:       item.extension,
        share_url:       item.share_url,
      }
    }

    throw new Error('No se encontraron datos')
  }

  // ─── Método 2: 1024teradownloader ─────────────────────────
  async function terabox1024(target) {
    const BASE = 'https://1024teradownloader.com'
    const HEADERS = {
      'Accept': '*/*',
      'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
      'Origin': BASE,
      'Referer': `${BASE}/fastdownload`,
      'User-Agent': 'Mozilla/5.0 (Linux; Android 13; 23021RAA2Y) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.7778.120 Mobile Safari/537.36'
    }

    const getCookie = h => (h['set-cookie'] || []).map(v => String(v).split(';')[0]).join('; ')

    const tembak = async (cookie = '') => {
      const form = new FormData()
      form.append('url', target)
      return (await axios.post(`${BASE}/api/download`, form, {
        headers: { ...HEADERS, ...form.getHeaders(), ...(cookie ? { cookie } : {}) },
        timeout: 60000,
        validateStatus: () => true
      })).data
    }

    const home = await axios.get(`${BASE}/fastdownload`, { headers: HEADERS, validateStatus: () => true })
    let cookie = getCookie(home.headers)
    let data = await tembak(cookie)

    const setToken = async (k) => {
      if (data?.error_detail?.match(/missing cookie/i) && data?.new_api_token) {
        cookie += (cookie ? '; ' : '') + `${k}=${data.new_api_token}`
        data = await tembak(cookie)
      }
    }

    await setToken('api_token')
    await setToken('token')

    if (data?.status !== 'success' || !data?.list?.length)
      throw new Error(data?.message || 'No se pudo obtener el archivo')

    return {
      total_files: data.total_files,
      files: data.list.map(i => ({
        filename:        i.name,
        size:            i.size_formatted,
        type:            i.type,
        fast_download_1: i.zip_dlink || i.normal_dlink,
        fast_download_2: i.normal_dlink
      }))
    }
  }

  // GET /download/terabox?url=...
  app.get('/download/terabox', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const result = await teraboxFlow(url)
      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // GET /download/terabox2?url=...
  app.get('/download/terabox2', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const result = await terabox1024(url)
      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}