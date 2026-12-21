
import pinterest from '../../lib/pinterest.js'

export default function (app) {

  app.get('/search/pinterest/video', async (req, res) => {
    try {
      const { q, limit = 20, bookmark } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          message: 'El parámetro q es obligatorio'
        })
      }

      const data = await pinterest.searchVideos(q, {
        limit: Math.min(Math.max(Number(limit) || 20, 1), 25),
        bookmark: bookmark || null
      })

      return res.json({
        status: true,
        query: q,
        total: data.results.length,
        bookmark: data.bookmark,
        data: data.results
      })
    } catch (error) {
      return res.status(500).json({
        status: false,
        message: error.message
      })
    }
  })

  app.get('/search/pinterest/pins', async (req, res) => {
    try {
      const { q, limit = 20, bookmark } = req.query

      if (!q) {
        return res.status(400).json({
          status: false,
          message: 'El parámetro q es obligatorio'
        })
      }

      const data = await pinterest.searchPins(q, {
        limit: Math.min(Math.max(Number(limit) || 20, 1), 25),
        bookmark: bookmark || null
      })

      return res.json({
        status: true,
        query: q,
        total: data.results.length,
        bookmark: data.bookmark,
        data: data.results
      })
    } catch (error) {
      return res.status(500).json({
        status: false,
        message: error.message
      })
    }
  })

}
