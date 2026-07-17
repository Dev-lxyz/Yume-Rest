/**
 * Base  : youtube.com
 * Fitur : Downloader YouTube MP4 keknya support mp3
 * Note  : Cookie di-grab otomatis pakai CookieJar (VISITOR_INFO1_LIVE, YSC, dll)
**/

const axios = require('axios')
const { CookieJar } = require('tough-cookie')
const { wrapper } = require('axios-cookiejar-support')

const WEB_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
const VR_UA = 'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip'

function parseVideoId(input) {
    if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input
    const m = String(input).match(
        /(?:youtu\.be\/|watch\?v=|\/embed\/|\/shorts\/|\/v\/)([a-zA-Z0-9_-]{11})/
    )
    if (!m) throw new Error('Video ID tidak valid / URL tidak dikenali')
    return m[1]
}

function parseFormat(f) {
    const mime = f.mimeType || ''
    const hasVideo = !!f.qualityLabel
    const hasAudio = !!f.audioQuality || mime.startsWith('audio/')
    return {
        itag: f.itag,
        mimeType: mime.split(';')[0],
        container: (mime.match(/\/(\w+)/) || [])[1] || null,
        quality: f.qualityLabel || f.audioQuality || f.quality || null,
        hasVideo,
        hasAudio,
        muxed: hasVideo && hasAudio,
        bitrate: f.bitrate || null,
        fps: f.fps || null,
        width: f.width || null,
        height: f.height || null,
        sizeBytes: f.contentLength ? Number(f.contentLength) : null,
        sizeMB: f.contentLength ? +(Number(f.contentLength) / 1048576).toFixed(2) : null,
        url: f.url,
    }
}

async function youtubeInfo(input) {
    const jar = new CookieJar()
    const client = wrapper(axios.create({ jar }))

    const videoId = parseVideoId(input)

    const { data: html } = await client.get(`https://www.youtube.com/watch?v=${videoId}`, {
        headers: { 'user-agent': WEB_UA, 'accept-language': 'en-US,en;q=0.9', cookie: 'CONSENT=YES+cb; SOCS=CAI' },
    })
    const visitorData = (html.match(/"visitorData":"([^"]+)"/) || [])[1]

    const body = {
        context: {
            client: {
                clientName: 'ANDROID_VR',
                clientVersion: '1.60.19',
                deviceMake: 'Oculus',
                deviceModel: 'Quest 3',
                androidSdkVersion: 32,
                osName: 'Android',
                osVersion: '12L',
                hl: 'en',
                gl: 'US',
                visitorData,
            },
        },
        videoId,
        contentCheckOk: true,
        racyCheckOk: true,
    }
    const { data: player } = await client.post(
        'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
        body,
        {
            headers: {
                'user-agent': VR_UA,
                'content-type': 'application/json',
                'x-youtube-client-name': '28',
                'x-youtube-client-version': '1.60.19',
                'x-goog-visitor-id': visitorData || '',
            },
        }
    )

    const ps = player.playabilityStatus || {}
    if (ps.status !== 'OK') {
        throw new Error(`Video tidak bisa diputar: ${ps.status} - ${ps.reason || ''}`)
    }

    const sd = player.streamingData || {}
    const vd = player.videoDetails || {}
    const rawFormats = [...(sd.formats || []), ...(sd.adaptiveFormats || [])].filter((f) => f.url)
    const formats = rawFormats.map(parseFormat)

    const mp4Muxed = formats
        .filter((f) => f.muxed && f.container === 'mp4')
        .sort((a, b) => (b.height || 0) - (a.height || 0))
    const mp4Video = formats
        .filter((f) => f.hasVideo && !f.hasAudio && f.container === 'mp4')
        .sort((a, b) => (b.height || 0) - (a.height || 0))
    const audioOnly = formats
        .filter((f) => f.hasAudio && !f.hasVideo)
        .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))

    const cookies = await jar.getCookieString('https://www.youtube.com')

    return {
        status: true,
        videoId,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        title: vd.title,
        author: vd.author,
        channelId: vd.channelId,
        lengthSeconds: Number(vd.lengthSeconds) || null,
        viewCount: Number(vd.viewCount) || null,
        thumbnail: (vd.thumbnail?.thumbnails || []).slice(-1)[0]?.url || null,
        download: mp4Muxed[0] || null,
        bestAudio: audioOnly[0] || null,
        formats: { mp4Muxed, mp4VideoOnly: mp4Video, audioOnly, all: formats },
        cookies: cookies || null,
    }
}

async function youtubeMp4(input) {
    const info = await youtubeInfo(input)
    if (!info.download) throw new Error('Tidak ada format MP4 muxed yang tersedia')

    return {
        status: true,
        title: info.title,
        author: info.author,
        thumbnail: info.thumbnail,
        lengthSeconds: info.lengthSeconds,
        quality: info.download.quality,
        sizeMB: info.download.sizeMB,
        downloadUrl: info.download.url,
        bestAudio: info.bestAudio,
        formats: info.formats,
        cookies: info.cookies,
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

    // GET /download/ytmp4vr?url=...
    app.get('/download/ytvideo', async (req, res) => {
        try {
            const { url } = req.query
            if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

            const cached = getCache(url)
            if (cached) return res.json({ status: true, cached: true, data: cached })

            const data = await youtubeMp4(url)

            setCache(url, data)

            res.json({ status: true, data })

        } catch (err) {
            res.json({ status: false, message: err.message })
        }
    })

    // GET /download/ytinfovr?url=...  -> info completa (formats crudos, todas las calidades)
    app.get('/download/ytinfovr', async (req, res) => {
        try {
            const { url } = req.query
            if (!url) return res.json({ status: false, message: '🍡 Falta el parametro ?url=' })

            const key = `info:${url}`
            const cached = getCache(key)
            if (cached) return res.json({ status: true, cached: true, data: cached })

            const data = await youtubeInfo(url)

            setCache(key, data)

            res.json({ status: true, data })

        } catch (err) {
            res.json({ status: false, message: err.message })
        }
    })
}
