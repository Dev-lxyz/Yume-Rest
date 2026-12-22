import { loginUser, saveLogin, getClientIp, getUserPublic, getUserByUsername } from '../../../database/users.js'

export default function (app) {

  app.post('/api/auth/login', async (req, res) => {
    try {
      const { username, password } = req.body || {}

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

      res.json({
        status: 200,
        ok: true,
        message: 'Login successful',
        user: getUserPublic(fresh)
      })

    } catch (err) {
      res.status(500).json({
        status: 500,
        ok: false,
        error: 'Login failed',
        message: err.message
      })
    }
  })
}