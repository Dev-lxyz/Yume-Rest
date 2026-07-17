const { ytmp3, ytmp4 } = require('ruhend-scraper')

module.exports = function (app) {

  // GET /download/ruhend/mp3?url=...
  app.get('/download/ruhend/mp3', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const data = await ytmp3(url)

      res.json({
        status: true,
        title:       data.title       || null,
        author:      data.author      || null,
        description: data.description || null,
        duration:    data.duration    || null,
        views:       data.views       || null,
        upload:      data.upload      || null,
        thumbnail:   data.thumbnail   || null,
        audio:       data.audio       || null,
      })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

  // GET /download/ruhend/mp4?url=...
  app.get('/download/ruhend/mp4', async (req, res) => {
    try {
      const { url } = req.query
      if (!url) return res.json({ status: false, error: 'Falta parametro ?url=' })

      const data = await ytmp4(url)

      res.json({
        status: true,
        title:       data.title       || null,
        author:      data.author      || null,
        description: data.description || null,
        duration:    data.duration    || null,
        views:       data.views       || null,
        upload:      data.upload      || null,
        thumbnail:   data.thumbnail   || null,
        video:       data.video       || null,
      })

    } catch (err) {
      res.json({ status: false, error: err.message })
    }
  })

}