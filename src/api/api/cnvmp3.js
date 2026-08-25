const axios = require("axios")
const fs = require("fs")
const path = require("path")
const crypto = require("crypto")

module.exports = function (app) {
  app.get("/dl/cnvmp3", async (req, res) => {
    try {
      const { url, filename } = req.query

      if (!url) {
        return res.status(400).json({
          status: false,
          error: "🍡 url es requerida"
        })
      }
      try {
        const parsedUrl = new URL(url)
        const isCnvmp3 = parsedUrl.hostname.includes("cnvmp3.online") || parsedUrl.hostname.includes("cnvmp3.com")
        
        if (!isCnvmp3) {
          return res.status(400).json({
            status: false,
            error: "Solo se permiten enlaces de descarga de cnvmp3"
          })
        }
      } catch {
        return res.status(400).json({
          status: false,
          error: "URL inválida"
        })
      }

      const dir = path.join(process.cwd(), "files")
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true })
      }

      // Descargar archivo con los headers específicos para cnvmp3
      const response = await axios.get(url, {
        responseType: "arraybuffer",
        timeout: 120000,
        headers: {
          "User-Agent": "Mozilla/5.0 (Linux; Android 10)",
          "referer": "https://cnvmp3.com/"
        }
      })

      // Generar ID único
      const id = crypto.randomBytes(5).toString("hex")

      // Obtener extensión (por defecto .mp3 o extraída de la URL/filename)
      let ext = ".mp3"
      
      if (filename) {
        const match = filename.match(/\.[^.]+$/)
        if (match) ext = match[0]
      } else {
        // Intentar detectar extensión desde el parámetro 'file=' de la URL o Content-Type
        const fileParam = new URL(url).searchParams.get("file")
        if (fileParam && fileParam.match(/\.(mp3|mp4)$/i)) {
          ext = path.extname(fileParam)
        } else {
          const contentType = response.headers["content-type"]
          const extMap = {
            "audio/mpeg": ".mp3",
            "video/mp4": ".mp4"
          }
          ext = extMap[contentType] || ".mp3"
        }
      }

      const filenameSave = `${id}${ext}`
      const filePath = path.join(dir, filenameSave)

      fs.writeFileSync(filePath, response.data)

      const stats = fs.statSync(filePath)

      res.json({
        status: true,
        data: {
          url: url,
          id: id,
          filename: filenameSave,
          size: stats.size,
          created: new Date().toISOString(),
          dl: `${req.protocol}://${req.get("host")}/files/${id}`
        }
      })

    } catch (err) {
      console.error("Error GET /api/files:", err.message)
      res.status(500).json({
        status: false,
        error: err.message
      })
    }
  })

}