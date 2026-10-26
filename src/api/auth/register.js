const {
  createUser,
  getClientIp,
  lookupGeo,
  getUserPublic
} = require('../../../database/users.js')

module.exports = function (app) {

  app.post('/api/auth/register', async (req, res) => {
    try {
      const { username, password, email } = req.body || {}

      // Capturar TODA la info de registro
      const ip = getClientIp(req)
      const ipForwarded = req.headers['x-forwarded-for'] || ip
      const userAgent = req.headers['user-agent'] || 'unknown'
      const referer = req.headers['referer'] || req.headers['referrer'] || null
      const language = req.headers['accept-language'] || null
      const platform = req.headers['sec-ch-ua-platform'] || null

      const geo = await lookupGeo(ip)

      const result = await createUser({
        username,
        password,
        email,
        registerInfo: {
          ip, ipForwarded, userAgent, referer, language, platform, geo
        }
      })

      if (!result.ok) {
        return res.status(400).json({
          status: 400,
          ok: false,
          error: result.error
        })
      }

      res.status(201).json({
        status: 201,
        ok: true,
        message: 'User registered successfully',
        user: getUserPublic(result.user)
      })

    } catch (err) {
      res.status(500).json({
        status: 500,
        ok: false,
        error: 'Registration failed',
        message: err.message
      })
    }
  })
}