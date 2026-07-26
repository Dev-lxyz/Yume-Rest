const axios = require('axios')

async function analyzePinterestProfile(username) {
    const cleanUsername = username.replace('@', '').trim()

    const apiUrl = `https://pinout.in/api/profile-analyze?username=${encodeURIComponent(cleanUsername)}`

    const headers = {
        'accept': '*/*',
        'accept-language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
        'cache-control': 'no-cache',
        'pragma': 'no-cache',
        'referer': `https://pinout.in/pinterest-profile-analyzer/${cleanUsername}`,
        'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
        'sec-ch-ua-mobile': '?1',
        'sec-ch-ua-platform': '"Android"',
        'sec-fetch-dest': 'empty',
        'sec-fetch-mode': 'cors',
        'sec-fetch-site': 'same-origin',
        'user-agent': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36'
    }

    try {
        const response = await axios.get(apiUrl, { headers })
        return response.data
    } catch (error) {
        if (error.response) return error.response.data
        throw new Error(`Gagal mengambil data: ${error.message}`)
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

    // GET /stalk/pinterest?username=...
    app.get('/stalk/pinterest', async (req, res) => {
        try {
            const { username } = req.query
            if (!username) return res.json({ status: false, message: '🍡 Falta el parametro ?username=' })

            const key = `pinterest:${username}`
            const cached = getCache(key)
            if (cached) return res.json({ status: true, cached: true, data: cached })

            const data = await analyzePinterestProfile(username)

            setCache(key, data)

            res.json({ status: true, data })

        } catch (err) {
            res.json({ status: false, message: err.message })
        }
    })
}
