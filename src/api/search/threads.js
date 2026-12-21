// src/api/search/threads.js
import { search } from '../../lib/threads.js'

export default function (app) {

  app.get('/search/threads', async (req, res) => {
    try {
      const { q, query, limit } = req.query
      const keyword = q || query

      if (!keyword) {
        return res.status(400).json({
          status: false,
          message: 'Falta el paramtero ?q= (query de búsqueda)'
        })
      }

      const data = await search(keyword)

      const lim = limit ? Math.max(parseInt(limit) || 0, 0) : null
      const threads = lim ? data.threads.slice(0, lim) : data.threads

      return res.json({
        status: true,
        query: keyword,
        total: threads.length,
        users: data.users,
        threads
      })

    } catch (err) {
      const status = /not found/i.test(err.message) ? 404 : 500
      return res.status(status).json({
        status: false,
        message: err.message
      })
    }
  })

}