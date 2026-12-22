// src/api/auth/register.js
import {
  createUser,
  getClientIp,
  lookupGeo,
  getUserPublic,
  getUserByUsername
} from '../../../database/users.js'

export default function (app) {

  app.post('/api/auth/register', async (req, res) => {
    try {
      const { username, password, email } = req.body || {}

      if (!username || !password) {
        return res.status(400).json({
          status: 400,
          ok: false,
          error: 'username and password are required'
        })
      }

      const ip = getClientIp(req)
      const ipForwarded = req.headers['x-forwarded-for'] || ip
      const userAgent = req.headers['user-agent'] || 'unknown'
      const referer = req.headers['referer'] || req.headers['referrer'] || null
      const language = req.headers['accept-language'] || null
      const platform = req.headers['sec-ch-ua-platform'] || null

      const geo = await lookupGeo(ip)

      const result = await createUser({
        username: username.trim(),
        password,
        email: email || null,
        registerInfo: {
          ip,
          ipForwarded,
          userAgent,
          referer,
          language,
          platform,
          geo
        }
      })

      if (!result.ok) {
        return res.status(400).json({
          status: 400,
          ok: false,
          error: result.error
        })
      }

      const fresh = getUserByUsername(result.user.username)

      return res.status(201).json({
        status: 201,
        ok: true,
        message: 'User registered successfully',
        user: getUserPublic(fresh)
      })

    } catch (err) {
      return res.status(500).json({
        status: 500,
        ok: false,
        error: 'Registration failed',
        message: err.message
      })
    }
  })

}