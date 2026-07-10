const axios = require('axios')
const qs = require('qs')

module.exports = function (app) {

  async function fbdown(url) {
    try {
      const { data } = await axios.post(
        "https://fbdown.blog/get.php",
        qs.stringify({ url }),
        {
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Mobile Safari/537.36",
            "Referer": "https://fbdown.blog/",
            "Origin": "https://fbdown.blog",
            "Accept": "application/json"
          }
        }
      )

      if (data.error) {
        throw new Error("Video no encontrado.")
      }

      const hd = data.data.medias.find(v => v.type === "video" && v.quality === "HD")
      const sd = data.data.medias.find(v => v.type === "video" && v.quality === "SD")
      const audio = data.data.medias.find(v => v.type === "audio")

      return {
        status: true,
        title: data.data.title,
        description: data.data.description,
        author: data.data.author,
        author_id: data.data.author_id,
        thumbnail: data.data.thumbnail,
        duration: data.data.duration,
        filename: data.data.filename,
        hd: hd?.url || null,
        sd: sd?.url || null,
        audio: audio?.url || null,
        media: data.data.medias
      }

    } catch (e) {
      return {
        status: false,
        message: e.response?.data || e.message
      }
    }
  }

  app.get('/download/facebook/v3', async (req, res) => {
    try {
      const { url } = req.query

      if (!url) {
        return res.json({ status: false, message: "Falta parametro ?url=" })
      }

      const result = await fbdown(url)
      res.json(result)

    } catch (err) {
      res.json({ status: false, message: err.message })
    }
  })

}