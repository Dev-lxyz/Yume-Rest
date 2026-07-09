const crypto = require('crypto')
const fetch = require('node-fetch')

module.exports = function (app) {

  class SnapAny {
    static #secretKey = 'snapany'

    static #generateHeaders(url, locale) {
      return new Promise((resolve, reject) => {
        try {
          const timestamp = Date.now()
          const data = url + locale + timestamp
          
          const hmac = crypto
            .createHmac('sha256', this.#secretKey)
            .update(data)
            .digest('hex')

          resolve({
            'Accept-Language': locale,
            'G-Timestamp': String(timestamp),
            'G-Footer': hmac,
          })
        } catch (error) {
          reject(error)
        }
      })
    }

    static async download(url, locale = 'en') {
      const headers = await this.#generateHeaders(url, locale)

      const response = await fetch('https://api.snapany.com/v1/extract/post', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
          'Referer': 'https://snapany.com/',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36',
          'Sec-Ch-Ua': '"Google Chrome";v="149", "Chromium";v="149", "Not)A;Brand";v="24"',
          'Sec-Ch-Ua-Mobile': '?0',
          'Sec-Ch-Ua-Platform': '"Windows"',
        },
        body: JSON.stringify({ link: url }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`SnapAny API error (${response.status}): ${errorText}`)
      }

      return response.json()
    }

    static setSecretKey(key) {
      this.#secretKey = key
    }
  }

  // ─── GET /download/youtube?url=...&locale=es ───
  app.get('/download/aio/v3', async (req, res) => {
    try {
      const { url, locale = 'en' } = req.query

      if (!url) {
        return res.json({ 
          status: false, 
          error: 'Falta parámetro ?url=' 
        })
      }

      /* Validar que sea URL de YouTube
      if (!url.includes('youtube.com') && !url.includes('youtu.be')) {
        return res.json({ 
          status: false, 
          error: 'URL debe ser de YouTube' 
        })
      }
*/
      const result = await SnapAny.download(url, locale)

      // Formatear respuesta
      const formatted = {
        status: true,
        title: result.title || 'Sin título',
        description: result.description || null,
        thumbnail: result.thumbnail || null,
        duration: result.duration || null,
        uploader: result.uploader || null,
        upload_date: result.upload_date || null,
        view_count: result.view_count || null,
        formats: result.formats?.map(f => ({
          quality: f.quality || 'unknown',
          resolution: f.resolution || null,
          ext: f.ext || null,
          size_mb: f.file_size_mb || null,
          vcodec: f.vcodec || null,
          acodec: f.acodec || null,
          url: f.url || null,
        })) || [],
        download_url: result.download_url || result.formats?.[0]?.url || null,
      }

      res.json(formatted)

    } catch (err) {
      console.error('Error SnapAny:', err.message)
      res.json({ 
        status: false, 
        error: err.message || 'Error al descargar' 
      })
    }
  })

  // ─── POST /download/youtube (alternativa) ───
  app.post('/download/aio/v3', async (req, res) => {
    try {
      const { url, locale = 'en' } = req.body

      if (!url) {
        return res.json({ 
          status: false, 
          error: 'Falta parámetro url en body' 
        })
      }
/*
      if (!url.includes('youtube.com') && !url.includes('youtu.be')) {
        return res.json({ 
          status: false, 
          error: 'URL debe ser de YouTube' 
        })
      }
*/
      const result = await SnapAny.download(url, locale)

      const formatted = {
        status: true,
        title: result.title || 'Sin título',
        description: result.description || null,
        thumbnail: result.thumbnail || null,
        duration: result.duration || null,
        uploader: result.uploader || null,
        upload_date: result.upload_date || null,
        view_count: result.view_count || null,
        formats: result.formats?.map(f => ({
          quality: f.quality || 'unknown',
          resolution: f.resolution || null,
          ext: f.ext || null,
          size_mb: f.file_size_mb || null,
          vcodec: f.vcodec || null,
          acodec: f.acodec || null,
          url: f.url || null,
        })) || [],
        download_url: result.download_url || result.formats?.[0]?.url || null,
      }

      res.json(formatted)

    } catch (err) {
      console.error('Error SnapAny:', err.message)
      res.json({ 
        status: false, 
        error: err.message || 'Error al descargar' 
      })
    }
  })

}
