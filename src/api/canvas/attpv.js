
import { createCanvas, GlobalFonts } from '@napi-rs/canvas'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import axios from 'axios'
import { spawn } from 'node:child_process'

export default function (app) {

  const filesDir = path.join(process.cwd(), 'files')
  fs.mkdirSync(filesDir, { recursive: true })

  app.get('/canvas/attp', async (req, res) => {
    let tempDir = ''
    let outPath = ''

    try {
      const { text } = req.query

      if (!text)
        return res.status(400).json({ status: false, message: "Falta el parámetro 'text'" })

      const width = 400
      const height = 400
      const frames = 30
      const fps = 10

      const fontPath = path.join(process.cwd(), 'src', 'services', 'canvas', 'font', 'LEMONMILK-Bold.otf')

      if (!fs.existsSync(fontPath))
        return res.status(500).json({ status: false, message: 'Font no encontrada' })

      GlobalFonts.registerFromPath(fontPath, 'LEMONMILK')

      const colors = [
        '#FF0000', '#FF7F00', '#FFFF00', '#00FF00', '#00FFFF',
        '#0000FF', '#8B00FF', '#FF00FF', '#FF69B4', '#FFA500',
        '#00BFFF', '#8A2BE2', '#FFD700', '#00FF7F', '#FF4500'
      ]

      tempDir = path.join(filesDir, crypto.randomBytes(8).toString('hex'))
      fs.mkdirSync(tempDir, { recursive: true })

      function getLines(ctx, txt, maxWidth) {
        const words = txt.split(' ')
        const lines = []
        let line = ''

        for (const word of words) {
          const test = line + word + ' '

          if (ctx.measureText(test).width > maxWidth && line) {
            lines.push(line.trim())
            line = word + ' '
          } else {
            line = test
          }
        }

        if (line.trim()) lines.push(line.trim())
        return lines
      }

      for (let i = 0; i < frames; i++) {
        const canvas = createCanvas(width, height)
        const ctx = canvas.getContext('2d')

        ctx.fillStyle = '#000'
        ctx.fillRect(0, 0, width, height)

        const color = colors[i % colors.length]

        ctx.font = 'bold 48px LEMONMILK'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'

        const lines = getLines(ctx, String(text), width - 40)
        const lineH = 54
        let y = height / 2 - ((lines.length - 1) * lineH) / 2

        for (const line of lines) {
          ctx.strokeStyle = '#000'
          ctx.lineWidth = 4
          ctx.strokeText(line, width / 2, y)

          ctx.fillStyle = color
          ctx.fillText(line, width / 2, y)

          y += lineH
        }

        const framePath = path.join(tempDir, `frame_${String(i).padStart(4, '0')}.png`)
        await fs.promises.writeFile(framePath, canvas.toBuffer('image/png'))
      }

      const outName = crypto.randomBytes(16).toString('hex') + '.gif'
      outPath = path.join(filesDir, outName)

      const ffmpegArgs = [
        '-y',
        '-framerate', String(fps),
        '-i', path.join(tempDir, 'frame_%04d.png'),
        '-filter_complex', 'split[s0][s1];[s0]palettegen=max_colors=256[p];[s1][p]paletteuse',
        '-loop', '0',
        outPath
      ]

      await new Promise((resolve, reject) => {
        const ff = spawn('ffmpeg', ffmpegArgs)

        ff.on('error', reject)

        ff.on('close', code => {
          if (code === 0) resolve()
          else reject(new Error(`FFmpeg falló con código ${code}`))
        })
      })

      fs.rmSync(tempDir, { recursive: true, force: true })
      tempDir = ''

      return res.json({
        status: true,
        result: {
          url: `${req.protocol}://${req.get('host')}/files/${outName}`,
          filename: outName,
          mimetype: 'image/gif'
        }
      })

    } catch (err) {
      if (tempDir)
        fs.rmSync(tempDir, { recursive: true, force: true })

      if (outPath && fs.existsSync(outPath))
        fs.rmSync(outPath, { force: true })

      return res.status(500).json({ status: false, message: err.message })
    }
  })

  app.get('/canvas/save-image', async (req, res) => {
    try {
      const { url: imgUrl } = req.query

      if (!imgUrl)
        return res.status(400).json({ status: false, message: "Falta el parámetro 'url'" })

      let parsedUrl

      try {
        parsedUrl = new URL(imgUrl)
      } catch {
        return res.status(400).json({ status: false, message: 'URL inválida' })
      }

      if (!['http:', 'https:'].includes(parsedUrl.protocol))
        return res.status(400).json({ status: false, message: 'Protocolo no permitido' })

      const response = await axios.get(parsedUrl.href, {
        responseType: 'arraybuffer',
        timeout: 15000,
        maxContentLength: 20 * 1024 * 1024,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
        }
      })

      const contentType = (response.headers['content-type'] || '').split(';')[0].trim().toLowerCase()

      const mimeMap = {
        'image/png': '.png',
        'image/jpeg': '.jpg',
        'image/gif': '.gif',
        'image/webp': '.webp',
        'image/avif': '.avif',
        'image/svg+xml': '.svg'
      }

      if (!mimeMap[contentType])
        return res.status(400).json({ status: false, message: 'La URL no contiene una imagen válida' })

      const ext = mimeMap[contentType]
      const name = crypto.randomBytes(16).toString('hex') + ext
      const filePath = path.join(filesDir, name)

      await fs.promises.writeFile(filePath, Buffer.from(response.data))

      return res.json({
        status: true,
        result: {
          url: `${req.protocol}://${req.get('host')}/files/${name}`,
          filename: name,
          mimetype: contentType,
          size: response.data.length
        }
      })

    } catch (err) {
      return res.status(500).json({ status: false, message: err.message })
    }
  })

}
