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

const githubClient = axios.create({
  baseURL: "https://api.github.com",
  timeout: 15000,
  headers: {
    "User-Agent": "shadow-api",
    "Accept": "application/vnd.github+json"
  }
})

export default function (app) {
  app.get("/search/github", async (req, res) => {
    try {
      const { q, limit = 50 } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          error: "Query 'q' is required"
        })
      }

      const l = Math.min(limit ? parseInt(limit) : 5, 100)
      const cacheKey = `${q}|${l}`

      const cached = getCache(cacheKey)
      if (cached) {
        return res.json({
          status: true,
          cached: true,
          total: cached.total,
          results: cached.results
        })
      }

      const { data } = await githubClient.get("/search/repositories", {
        params: {
          q,
          per_page: l,
          sort: "updated",
          order: "desc"
        }
      })

      const results = data.items.map(repo => ({
        name: repo.name,
        full_name: repo.full_name,
        description: repo.description,
        stars: repo.stargazers_count,
        forks: repo.forks_count,
        language: repo.language,
        url: repo.html_url,
        created_at: repo.created_at,
        updated_at: repo.updated_at
      }))

      setCache(cacheKey, { total: data.total_count, results })

      res.json({
        status: true,
        cached: false,
        total: data.total_count,
        results
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })
}