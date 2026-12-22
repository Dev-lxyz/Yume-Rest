// src/api/auth/login.js
import {
  loginUser,
  saveLogin,
  getClientIp,
  getUserPublic,
  getUserByUsername,
  getUserByApiKey
} from '../../../database/users.js'

export default function (app) {

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { username, password, apikey, key } = req.body || {}

      const apiKey = apikey || key

      if (apiKey) {
        const user = getUserByApiKey(apiKey)

        if (!user) {
          return res.status(401).json({
            status: 401,
            ok: false,
            error: 'Invalid API key'
          })
        }

        if (user.enabled === false) {
          return res.status(403).json({
            status: 403,
            ok: false,
            error: 'API key disabled'
          })
        }

        const ip = getClientIp(req)
        const userAgent = req.headers['user-agent'] || 'unknown'

        if (user.source === 'settings' || user.source === 'settings-global') {
          return res.json({
            status: 200,
            ok: true,
            message: 'Login successful',
            type: 'apikey',
            user: {
              username: user.username,
              apikey: user.apikey,
              rateLimit: user.rateLimit,
              enabled: user.enabled,
              source: user.source
            }
          })
        }

        await saveLogin(user.username, ip, userAgent)
        const fresh = getUserByUsername(user.username)

        return res.json({
          status: 200,
          ok: true,
          message: 'Login successful',
          type: 'apikey',
          user: getUserPublic(fresh)
        })
      }

      const result = loginUser(username, password)

      if (!result.ok) {
        return res.status(401).json({
          status: 401,
          ok: false,
          error: result.error
        })
      }

      const ip = getClientIp(req)
      const userAgent = req.headers['user-agent'] || 'unknown'
      await saveLogin(result.user.username, ip, userAgent)

      const fresh = getUserByUsername(result.user.username)

      return res.json({
        status: 200,
        ok: true,
        message: 'Login successful',
        type: 'credentials',
        user: getUserPublic(fresh)
      })

    } catch (err) {
      return res.status(500).json({
        status: 500,
        ok: false,
        error: 'Login failed',
        message: err.message
      })
    }
  })

}