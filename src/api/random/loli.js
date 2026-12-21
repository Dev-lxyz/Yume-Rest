
import axios from 'axios'
import crypto from 'crypto'
import path from 'path'
import fs from 'fs'

export default function (app) {

  app.get("/random/loli", async (req, res) => {
    try {
      const { data } = await axios.get(
        "https://raw.githubusercontent.com/Dev-lxyz/alya/main/img/anime_loli.json"
      )

      const imgUrl = data[Math.floor(Math.random() * data.length)]

      const img = await axios.get(imgUrl, {
        responseType: "arraybuffer"
      })

      const ext = path.extname(imgUrl) || ".png"
      const name = crypto.randomBytes(5).toString("hex") + ext
      const filePath = path.join(process.cwd(), "files", name)

      fs.writeFileSync(filePath, img.data)

      res.json({
        status: true,
        data: {
          url: `${req.protocol}://${req.get("host")}/files/${name}`
        }
      })

    } catch (e) {
      res.json({
        status: false,
        error: e.message
      })
    }
  })

}
