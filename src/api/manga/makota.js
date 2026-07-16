/**
 * By Zx
 * Source Saluran:
 * https://whatsapp.com/channel/0029Vb6P2e1E50UZYaX4wI0W
**/

const axios = require('axios')

class MakotaClass {
    constructor() {
        this.baseUrl = 'https://v1.makota.asia'
        this.client = axios.create({
            baseURL: this.baseUrl,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36',
                'Accept': 'application/json, text/plain, */*',
                'Accept-Language': 'en-US,en;q=0.9,id;q=0.8'
            }
        })
    }

    _extractNextJsPayload(html, regexPattern) {
        try {
            const match = html.match(regexPattern)
            if (match && match[1]) {
                const rawString = match[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\')
                return JSON.parse(rawString)
            }
        } catch (error) {
            console.error('[Helper Error] Gagal mem-parsing payload JSON:', error.message)
        }
        return null
    }

    async home() {
        try {
            const { data } = await this.client.get('/')
            const mangas = this._extractNextJsPayload(data, /\\"mangas\\":(\[.*?\])\}\]\}/)
            return mangas || []
        } catch (error) {
            console.error('[Error] home():', error.message)
            return []
        }
    }

    async search(query, limit = 20) {
        try {
            const { data } = await this.client.get('/api/search', {
                params: { q: query, limit }
            })
            return data.results || []
        } catch (error) {
            console.error('[Error] search():', error.message)
            return []
        }
    }

    async detail(slug) {
        try {
            const { data } = await this.client.get(`/manga/${slug}`)

            const titleMatch = data.match(/\\"mangaTitle\\":\\"(.*?)\\"/)
            const descMatch = data.match(/\\"mangaDescription\\":\\"(.*?)\\"/)
            const coverMatch = data.match(/\\"mangaCover\\":\\"(.*?)\\"/)

            const chapters = this._extractNextJsPayload(data, /\\"chapters\\":(\[.*?\]),\\"chapterViews\\"/)

            return {
                title: titleMatch ? titleMatch[1].replace(/\\"/g, '"') : null,
                description: descMatch ? descMatch[1].replace(/\\n/g, '\n').replace(/\\"/g, '"') : null,
                cover: coverMatch ? this.baseUrl + coverMatch[1].replace(/\\u0026/g, '&') : null,
                chapters: chapters || []
            }
        } catch (error) {
            console.error('[Error] detail():', error.message)
            return null
        }
    }

    async latest(page = 1) {
        try {
            const { data } = await this.client.get(`/latest?page=${page}`)
            const mangas = this._extractNextJsPayload(data, /\\"mangas\\":(\[.*?\])\}\]\}/)
            return mangas || []
        } catch (error) {
            console.error(`[Error] latest(page ${page}):`, error.message)
            return []
        }
    }

    async read(slug, chapter) {
        try {
            const { data } = await this.client.get(`/read/${slug}/${chapter}`)

            const pages = this._extractNextJsPayload(data, /\\"pages\\":(\[.*?\]),\\"prevFolder\\"/)

            if (pages && Array.isArray(pages)) {
                return pages.map(pageUrl => this.baseUrl + pageUrl)
            }
            return []
        } catch (error) {
            console.error('[Error] read():', error.message)
            return []
        }
    }
}

module.exports = function (app) {
    const scraper = new MakotaClass()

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

    // GET /manga/home
    app.get('/manga/home', async (req, res) => {
        try {
            const key = 'home'
            const cached = getCache(key)
            if (cached) return res.json({ status: true, cached: true, data: cached })

            const data = await scraper.home()
            setCache(key, data)

            res.json({ status: true, data })
        } catch (err) {
            res.json({ status: false, message: err.message })
        }
    })

    // GET /manga/search?q=...&limit=20
    app.get('/manga/search', async (req, res) => {
        try {
            const { q, limit = 20 } = req.query
            if (!q) return res.json({ status: false, message: '🍡 Falta el parametro ?q=' })

            const key = `search:${q}:${limit}`
            const cached = getCache(key)
            if (cached) return res.json({ status: true, cached: true, data: cached })

            const data = await scraper.search(q, parseInt(limit, 10) || 20)
            setCache(key, data)

            res.json({ status: true, data })
        } catch (err) {
            res.json({ status: false, message: err.message })
        }
    })

    // GET /manga/detail?slug=...
    app.get('/manga/detail', async (req, res) => {
        try {
            const { slug } = req.query
            if (!slug) return res.json({ status: false, message: '🍡 Falta el parametro ?slug=' })

            const key = `detail:${slug}`
            const cached = getCache(key)
            if (cached) return res.json({ status: true, cached: true, data: cached })

            const data = await scraper.detail(slug)
            if (!data) return res.json({ status: false, message: 'No se pudo obtener el detalle del manga' })

            setCache(key, data)

            res.json({ status: true, data })
        } catch (err) {
            res.json({ status: false, message: err.message })
        }
    })

    // GET /manga/latest?page=1
    app.get('/manga/latest', async (req, res) => {
        try {
            const { page = 1 } = req.query

            const key = `latest:${page}`
            const cached = getCache(key)
            if (cached) return res.json({ status: true, cached: true, data: cached })

            const data = await scraper.latest(parseInt(page, 10) || 1)
            setCache(key, data)

            res.json({ status: true, data })
        } catch (err) {
            res.json({ status: false, message: err.message })
        }
    })

    // GET /manga/read?slug=...&chapter=chapter-0001
    app.get('/manga/read', async (req, res) => {
        try {
            const { slug, chapter } = req.query
            if (!slug || !chapter) return res.json({ status: false, message: '🍡 Falta el parametro ?slug= y/o ?chapter=' })

            const key = `read:${slug}:${chapter}`
            const cached = getCache(key)
            if (cached) return res.json({ status: true, cached: true, data: cached })

            const data = await scraper.read(slug, chapter)
            if (!data.length) return res.json({ status: false, message: 'No se encontraron paginas para ese capitulo' })

            setCache(key, data)

            res.json({ status: true, data })
        } catch (err) {
            res.json({ status: false, message: err.message })
        }
    })
}
