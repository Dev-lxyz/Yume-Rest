const { File } = require('megajs')

module.exports = function (app) {
  app.get('/download/mega', async (req, res) => {
    const { url } = req.query

    if (!url || !/mega\.nz/i.test(url)) {
      return res.status(400).json({ status: false, message: 'URL de MEGA inválida' })
    }

    try {
      const file = File.fromURL(url)
      await file.loadAttributes()

      res.json({
        status: true,
        data: {
          name: file.name,
          size: file.size,
          size_formatted: (file.size / 1048576).toFixed(2) + ' MB',
          download_url: file.downloadURL // URL directa temporal
        }
      })
    } catch (e) {
      res.status(502).json({ status: false, message: e.message })
    }
  })
}