import axios from 'axios'

const SOURCE = 'http://170.205.28.210:26935/dl/savefrom'

export default function (app) {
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