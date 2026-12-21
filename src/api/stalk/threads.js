// src/api/stalk/threads.js
import { stalk } from '../../lib/threads.js'

export default function (app) {

  app.get('/stalk/threads', async (req, res) => {
    try {
      const { user, username, url } = req.query
      let target = user || username

      if (!target && url) {
        const m = String(url).match(/threads\.(?:com|net)\/@([^/?#]+)/i)
        if (m) target = m[1]
      }

      if (!target) {
        return res.status(400).json({
          status: false,
          message: 'Falta ?user= (o ?url= de Threads)'
        })
      }

      const data = await stalk(target)

      return res.json({
        status: true,
        user: data.user,
        threads: data.threads,
        count: data.count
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