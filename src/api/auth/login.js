const {
  loginUser,
  saveLogin,
  getClientIp,
  getUserPublic
} = require('../../../database/users.js')

module.exports = function (app) {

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

      // Guardar login (IP, geo, userAgent, fecha)
      const ip = getClientIp(req)
      const userAgent = req.headers['user-agent'] || 'unknown'
      await saveLogin(result.user.username, ip, userAgent)

      // Recargar con historial actualizado
      const { getUserByUsername } = require('../../../database/users.js')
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