import fs from 'fs'
import path from 'path'
import database from '../../../database/db.js'

export default function (app) {
  app.get('/api/status-user', (req, res) => {
    try {
      const ip =
        req.headers['x-forwarded-for']?.split(',')[0] ||
        req.socket.remoteAddress ||
        'unknown'

      const currentDate = new Date().toISOString().split('T')[0]
      const db = database.data

      const user = db.users?.[ip]
      const settingsPath = path.join(process.cwd(), './src/settings.json')
      const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf-8'))
      const limit = settings?.apiSettings?.limit || 10005
      
      const isToday = user?.date === currentDate
      const used = isToday ? (user?.count || 0) : 0
      const remaining = Math.max(limit - used, 0)

      res.json({
        status: true,
        data: {
          date: currentDate,
          limit,
          used,
          remaining,
          percent_used: ((used / limit) * 100).toFixed(2) + "%",
          blocked: used >= limit
        }
      })

    } catch (e) {
      res.status(500).json({
        status: false,
        message: e.message
      })
    }
  })
}