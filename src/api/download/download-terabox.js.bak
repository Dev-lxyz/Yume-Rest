module.exports = function (app) {

  const ORIGIN = 'https://1024teradownloader.com'
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36 Edg/148.0.0.0'

  async function teraboxStream(url) {
    const u = String(url || '').trim()
    if (!/^https?:\/\//i.test(u)) throw new Error('URL inválida')

    const landing = await fetch(ORIGIN + '/', {
      headers: {
        'user-agent': UA,
        'accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    })
    if (!landing.ok) throw new Error('Landing page falló: HTTP ' + landing.status)

    const setCookies = landing.headers.getSetCookie ? landing.headers.getSetCookie() : []
    const cookies = setCookies.map(c => c.split(';')[0]).join('; ')
    if (!cookies) throw new Error('No se obtuvieron cookies de sesión')

    const form = new FormData()
    form.append('url', u)

    const r = await fetch(ORIGIN + '/api/stream', {
      method: 'POST',
      body: form,
      headers: {
        'user-agent': UA,
        'accept': '*/*',
        'origin': ORIGIN,
        'referer': ORIGIN + '/',
        'cookie': cookies
      }
    })
    if (!r.ok) throw new Error('API stream devolvió HTTP ' + r.status)

    const data = await r.json()
    if (data.status !== 'success') throw new Error(data.message || 'Error en la API de Terabox')

    return {
      total_files:   data.total_files   || 0,
      total_folders: data.total_folders || 0,
      files: (data.list || []).map(f => ({
        id:           f.fs_id,
        name:         f.name,
        path:         f.file_path,
        type:         f.type,
        is_folder:    f.is_dir === '1' || f.is_dir === 1,
        size:         f.size,
        size_formatted: f.size_formatted,
        download_url: f.normal_dlink,
        folder:       f.folder
      }))
    }
  }

  app.get('/download/terabox', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, message: 'Falta parametro ?url=' })

      const result = await teraboxStream(url)
      res.json({ status: true, ...result })

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}