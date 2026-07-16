const axios = require('axios')
const crypto = require('crypto')

async function savetube(url, format = '720') {
    if (!/^https?:\/\//i.test(url)) throw new Error('Invalid URL.')

    const id = [
        /youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
        /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
        /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
        /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
        /youtu\.be\/([a-zA-Z0-9_-]{11})/
    ].map(p => p.exec(url)).find(m => m)?.[1]

    if (!id) throw new Error('Failed to extract link.')
    if (!['144', '240', '360', '480', '720', '1080', 'mp3'].includes(format)) throw new Error('Available formats: 144, 240, 360, 480, 720, 1080, mp3.')

    const api = axios.create({
        headers: {
            'content-type': 'application/json',
            'origin': 'https://yt.savetube.me',
            'user-agent': 'Mozilla/5.0 (Linux; Android 15; SM-F958 Build/AP3A.240905.015) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.6723.86 Mobile Safari/537.36'
        }
    })

    const { data: { cdn } } = await api.get('https://media.savetube.vip/api/random-cdn')
    const { data: { data: encryptedData } } = await api.post(`https://${cdn}/v2/info`, {
        url: `https://www.youtube.com/watch?v=${id}`
    })

    const encrypted = Buffer.from(encryptedData, 'base64')
    const decipher = crypto.createDecipheriv('aes-128-cbc', Buffer.from('C5D58EF67A7584E4A29F6C35BBC4EB12', 'hex'), encrypted.slice(0, 16))
    const decrypted = JSON.parse(Buffer.concat([decipher.update(encrypted.slice(16)), decipher.final()]).toString())

    const { data: { data: { downloadUrl } } } = await api.post(`https://${cdn}/download`, {
        id,
        downloadType: format === 'mp3' ? 'audio' : 'video',
        quality: format === 'mp3' ? '128' : format,
        key: decrypted.key
    })

    let sizeMB = null
    try {
        const head = await axios.head(downloadUrl)
        const bytes = parseInt(head.headers['content-length'], 10)
        if (bytes) sizeMB = `${(bytes / 1024 / 1024).toFixed(2)} MB`
    } catch (e) {
        sizeMB = null
    }

    return {
        title: decrypted.title || null,
        type: format === 'mp3' ? 'audio' : 'video',
        quality: format === 'mp3' ? '128' : format,
        duration: `${Math.floor(decrypted.duration / 60).toString().padStart(2, '0')}:${(decrypted.duration % 60).toString().padStart(2, '0')}`,
        cover: decrypted.thumbnail || `https://i.ytimg.com/vi/${id}/maxresdefault.jpg`,
        size: sizeMB,
        download_url: downloadUrl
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

    // GET /download/savetube2?url=...&format=144|240|360|480|720|1080|mp3
    app.get('/download/savetube2', async (req, res) => {
        try {
            const { url, format = '720' } = req.query
            if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

            const key = `${url}|${format}`
            const cached = getCache(key)
            if (cached) return res.json({ status: true, cached: true, data: cached })

            const data = await savetube(url, format)

            setCache(key, data)

            res.json({ status: true, data })

        } catch (err) {
            res.json({ status: false, message: err.message })
        }
    })
}
