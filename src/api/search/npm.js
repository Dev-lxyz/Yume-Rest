import axios from "axios"

const cache = new Map()
const CACHE_TTL = 60 * 1000
const CACHE_MAX = 200

function getCache(key) {
  const hit = cache.get(key)
  if (!hit) return null
  if (Date.now() > hit.exp) { cache.delete(key); return null }
  return hit.data
}

function setCache(key, data) {
  if (cache.size >= CACHE_MAX) {
    cache.delete(cache.keys().next().value)
  }
  cache.set(key, { data, exp: Date.now() + CACHE_TTL })
}

const npmClient = axios.create({
  baseURL: "https://registry.npmjs.org",
  timeout: 15000,
  headers: {
    "Accept": "application/json",
    "User-Agent": "shadow-api"
  }
})

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i], i)
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker)
  )
  return results
}

export default function (app) {
  app.get("/search/npm", async (req, res) => {
    try {
      const q = req.query.q || req.body?.q
      const sizeLimit = parseInt(req.query.size || req.body?.size) || 50
      if (!q) return res.status(400).json({ status: false, error: "Query 'q' is required" })

      const maxSize = Math.min(sizeLimit, 250)
      const cacheKey = `npm:${q}|${maxSize}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          total: cached.total,
          requested: maxSize,
          results: cached.results
        })
      }

      const { data } = await npmClient.get("/-/v1/search", {
        params: {
          text: q,
          size: maxSize,
          quality: 0.65,
          popularity: 0.98,
          maintenance: 0.95
        }
      })

      const results = await mapWithConcurrency(data.objects, 10, async (obj) => {
        const pkg = obj.package

        let pkgSizeMB = null
        try {
          const meta = await npmClient.get(`/${pkg.name}`)
          const latestVersion = meta.data["dist-tags"].latest
          const dist = meta.data.versions[latestVersion].dist
          if (dist && dist.unpackedSize) {
            pkgSizeMB = (dist.unpackedSize / 1024 / 1024).toFixed(2)
          }
        } catch (e) {
          pkgSizeMB = null
        }

        return {
          name: pkg.name,
          version: pkg.version,
          description: pkg.description,
          date: pkg.date,
          sizeMB: pkgSizeMB,
          keywords: pkg.keywords || [],
          links: pkg.links
        }
      })

      setCache(cacheKey, { total: data.total, results })

      res.json({
        status: true,
        cached: false,
        total: data.total,
        requested: maxSize,
        results
      })
    } catch (e) {
      res.status(500).json({ status: false, error: e.message })
    }
  })
}