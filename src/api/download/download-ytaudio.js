/*
  Create: t.ms/IkyyExecutive
  RestApis: api.ikyyxd.my.id
  Note: Ytmp3 lumayan fast sih
*/

const axios = require('axios')

async function ytmp3(ytUrl) {
    const headers = {
        'accept': 'application/json',
        'content-type': 'application/json',
        'origin': 'https://ssvid.cc',
        'referer': 'https://ssvid.cc/',
        'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'
    }

    const initRes = await axios.post('https://hub.convert1s.com/api/download', {
        url: ytUrl,
        audio: { bitrate: '128k' },
        output: { type: 'audio', format: 'mp3' }
    }, { headers })

    const { statusUrl, title, duration } = initRes.data

    if (!statusUrl) {
        throw new Error('Gagal mendapatkan statusUrl dari server.')
    }

    const maxAttempts = 40 // ~60s de espera máxima
    let attempts = 0
    let downloadData = null

    while (attempts < maxAttempts) {
        const statusRes = await axios.get(statusUrl, { headers })

        if (statusRes.data.status === 'completed') {
            downloadData = statusRes.data
            break
        }
        if (statusRes.data.status === 'failed') {
            throw new Error('El servidor no pudo procesar el audio.')
        }

        await new Promise(resolve => setTimeout(resolve, 1500))
        attempts++
    }

    if (!downloadData) throw new Error('Timeout esperando el resultado.')

    return {
        title: downloadData.title || title,
        duration: downloadData.duration || duration,
        downloadUrl: downloadData.downloadUrl
    }
}

module.exports = function (app) {

    // ─── Cache 5 minutos ───
    const cache = new Map()
    const CACHE_TTL = 5 * 60 * 1000

    function getCache(key) {
        const item = cache.get(key)
        if (!item) return null
        if (Date.now() > item.exp) { cache.delete(key); return null }
        return item.data
    }

    function setCache(key, data) {
        cache.set(key, { data, exp: Date.now() + CACHE_TTL })
    }

    // GET /download/ytmp3fast?url=...
    app.get('/download/ytaudio', async (req, res) => {
        try {
            const { url } = req.query
            if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

            const cached = getCache(url)
            if (cached) return res.json({ status: true, cached: true, data: cached })

            const data = await ytmp3(url)

            setCache(url, data)

            res.json({ status: true, data })

        } catch (err) {
            res.json({ status: false, message: err.message })
        }
    })
}
