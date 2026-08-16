const axios = require('axios')

function findKey(obj, key, results = []) {
    if (!obj || typeof obj !== 'object') return results
    if (key in obj) results.push(obj[key])
    for (const v of Object.values(obj)) findKey(v, key, results)
    return results
}

function runsToText(runs) {
    if (!runs) return ''
    return runs.map(r => r.text || '').join('')
}

function toOriginal(url) {
    if (!url) return url
    return url.replace(/=(s|w)\d+[^=]*$/, '=s0')
}

function parseYtInitialData(html) {
    const match = html.match(/var ytInitialData\s*=\s*({.+?});\s*<\/script>/s)
    if (!match) throw new Error('ytInitialData tidak ditemukan di halaman')
    return JSON.parse(match[1])
}

async function ytCommunityPost(postUrl) {
    const cleanUrl = postUrl.split('?')[0].replace('http://', 'https://')
    const postId = cleanUrl.split('/post/')[1] || cleanUrl

    const { data: html } = await axios.get(cleanUrl, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        },
        timeout: 30000,
    })

    const ytData = parseYtInitialData(html)
    const posts = findKey(ytData, 'backstagePostRenderer')
    if (!posts.length) throw new Error('Post tidak ditemukan — mungkin private atau URL salah')

    const post = posts[0]

    const author = runsToText(post.authorText?.runs)
    const channelId = post.authorEndpoint?.browseEndpoint?.browseId || null
    const channelUrl = post.authorEndpoint?.commandMetadata?.webCommandMetadata?.url
        ? 'https://www.youtube.com' + post.authorEndpoint.commandMetadata.webCommandMetadata.url
        : null
    const timestamp = post.publishedTimeText?.runs?.[0]?.text || null
    const text = runsToText(post.contentText?.runs)

    const images = []
    const attachment = post.backstageAttachment

    if (attachment) {
        const multi = attachment.postMultiImageRenderer
        if (multi?.images) {
            for (const item of multi.images) {
                const thumbs = item.backstageImageRenderer?.image?.thumbnails || []
                if (thumbs.length) {
                    const largest = thumbs.reduce((a, b) => b.width > a.width ? b : a)
                    images.push(toOriginal(largest.url))
                }
            }
        }

        const single = attachment.backstageImageRenderer
        if (single?.image?.thumbnails?.length) {
            const thumbs = single.image.thumbnails
            const largest = thumbs.reduce((a, b) => b.width > a.width ? b : a)
            images.push(toOriginal(largest.url))
        }
    }

    return { postId, url: cleanUrl, author, channelId, channelUrl, timestamp, text, images }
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

    // GET /api/ytpost?url=https://youtube.com/post/...
    app.get('/download/ytpost', async (req, res) => {
        try {
            const { url } = req.query
            if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })
            if (!url.includes('/post/')) return res.json({ status: false, message: '🍡 URL de post de YouTube invalida' })

            const cached = getCache(url)
            if (cached) return res.json({ status: true, cached: true, data: cached })

            const data = await ytCommunityPost(url)

            setCache(url, data)

            res.json({ status: true, data })

        } catch (err) {
            res.json({ status: false, message: err.message })
        }
    })
}
