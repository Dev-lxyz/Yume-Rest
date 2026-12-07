module.exports = function (app) {
  const fetch = require('node-fetch')

  const API_KEY = 'yVQTbMhSEqbcGv7q5Z8AfeQL7kbmT45mH7RjYh0hPz7WGnusXpLsn2AZ'

  async function getCosplay() {
    try {
      const res = await fetch('https://api.pexels.com/v1/search?query=cosplay&per_page=20', {
        headers: { Authorization: API_KEY }
      })
      const json = await res.json()

      if (!json.photos || json.photos.length === 0) throw new Error('No cosplay found')

      const random = json.photos[Math.floor(Math.random() * json.photos.length)]
      return {
        url: random.src.large,
        photographer: random.photographer,
        width: random.width,
        height: random.height
      }
    } catch (e) {
      throw new Error('Error fetching cosplay: ' + e.message)
    }
  }

  app.get('/random/cosplay', async (req, res) => {
    try {
      const data = await getCosplay()
      const image = await fetch(data.url)

      res.setHeader('Content-Type', image.headers.get('content-type') || 'image/jpeg')
      res.setHeader('X-Photographer', data.photographer)
      res.setHeader('X-Dimensions', `${data.width}x${data.height}`)
      
      image.body.pipe(res)
    } catch (e) {
      res.status(500).json({ 
        error: 'Error obteniendo cosplay',
        message: e.message 
      })
    }
  })

  app.get('/random/cosplay/json', async (req, res) => {
    try {
      const data = await getCosplay()
      res.json({
        status: true,
        data: data
      })
    } catch (e) {
      res.status(500).json({
        status: false,
        error: e.message
      })
    }
  })
}