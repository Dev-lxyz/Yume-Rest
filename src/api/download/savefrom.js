// src/api/download/savefrom.js
const axios = require('axios')

const SOURCE = 'http://164.152.123.74:26935/dl/savefrom'

module.exports = function (app) {
  app.get('/dl/savefrom', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.status(400).json({ status: false, message: 'Falta ?url=' })

      const r = await axios.get(SOURCE, {
        params: { url },
        timeout: 60000,
        validateStatus: () => true,
      })

      return res.status(r.status).json(r.data)
    } catch (e) {
      return res.status(500).json({ status: false, message: e.message })
    }
  })
}