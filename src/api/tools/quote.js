/*
 * Quote API
 * Route : GET /tools/quote
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const quoteApi = require('@neoxr/quote-api')

  app.get('/tools/quote', async (req, res) => {
    try {
      const {
        text,
        username = 'Alι_Aryαɴ',
        avatar = 'https://telegra.ph/file/59952c903fdfb10b752b3.jpg',
        backgroundColor = '#FFFFFF',
        width = 512,
        height = 768,
        scale = 2,
        format = 'png'
      } = req.query

      if (!text) {
        return res.status(400).send('❀ Falta parametro ?text=')
      }

      const json = {
        type: 'quote',
        format,
        backgroundColor,
        width: Number(width) || 512,
        height: Number(height) || 768,
        scale: Number(scale) || 2,
        messages: [
          {
            entities: [],
            avatar: true,
            from: {
              id: 1,
              name: username,
              photo: { url: avatar }
            },
            text,
            replyMessage: {}
          }
        ]
      }

      const result = await quoteApi(json)

      if (!result || !result.image) {
        return res.status(500).send('No se pudo generar el quote')
      }

      const buffer = Buffer.from(result.image, 'base64')

      res.setHeader('Content-Type', format === 'png' ? 'image/png' : `image/${format}`)
      res.setHeader('Content-Length', buffer.length)
      res.setHeader('Cache-Control', 'public, max-age=60')
      res.send(buffer)

    } catch (err) {
      res.status(500).send('Error: ' + err.message)
    }
  })

}