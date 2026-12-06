module.exports = function (app) {
  const fs = require('fs')
  const path = require('path')
  const https = require('https')
  const { execSync } = require('child_process')

  // Carpeta donde se guardará el binario (ajusta si quieres)
  const BIN_DIR = path.join(__dirname, 'bin')
  const BIN_PATH = path.join(BIN_DIR, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp')

  // URL oficial del release (siempre apunta a la última versión)
  const DOWNLOAD_URLS = {
    win32: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe',
    linux: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux',
    darwin: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos'
  }

  function getDownloadUrl() {
    const platform = process.platform
    if (platform === 'win32') return DOWNLOAD_URLS.win32
    if (platform === 'linux') return DOWNLOAD_URLS.linux
    if (platform === 'darwin') return DOWNLOAD_URLS.darwin
    throw new Error(`Plataforma no soportada: ${platform}`)
  }

  // Descarga un archivo siguiendo redirecciones (GitHub usa redirects)
  function downloadFile(url, destPath, redirects = 5) {
    return new Promise((resolve, reject) => {
      if (redirects <= 0) return reject(new Error('Demasiadas redirecciones'))

      const req = https.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      }, (res) => {
        // Seguir redirecciones (301, 302, 307, 308)
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume() // liberar memoria
          return downloadFile(res.headers.location, destPath, redirects - 1)
            .then(resolve)
            .catch(reject)
        }

        if (res.statusCode !== 200) {
          res.resume()
          return reject(new Error(`HTTP ${res.statusCode} al descargar yt-dlp`))
        }

        const file = fs.createWriteStream(destPath)
        res.pipe(file)

        file.on('finish', () => {
          file.close()
          resolve()
        })

        file.on('error', (err) => {
          fs.unlink(destPath, () => {})
          reject(err)
        })
      })

      req.on('error', reject)
      req.setTimeout(60000, () => {
        req.destroy()
        reject(new Error('Timeout descargando yt-dlp'))
      })
    })
  }

  // Verifica si el binario ya existe y es ejecutable
  function isInstalled() {
    try {
      if (!fs.existsSync(BIN_PATH)) return false
      // En Unix, verificar permisos de ejecución
      if (process.platform !== 'win32') {
        fs.accessSync(BIN_PATH, fs.constants.X_OK)
      }
      // Verificar que realmente funciona (versión rápida)
      const out = execSync(`"${BIN_PATH}" --version`, { timeout: 5000, encoding: 'utf8' })
      return !!out.trim()
    } catch {
      return false
    }
  }

  async function installYtDlp() {
    // Crear carpeta si no existe
    if (!fs.existsSync(BIN_DIR)) {
      fs.mkdirSync(BIN_DIR, { recursive: true })
    }

    // Si ya está instalado, no hacer nada
    if (isInstalled()) {
      const version = execSync(`"${BIN_PATH}" --version`, { encoding: 'utf8' }).trim()
      return { installed: false, already: true, path: BIN_PATH, version }
    }

    // Descargar
    const url = getDownloadUrl()
    const tmpPath = BIN_PATH + '.tmp'

    try {
      await downloadFile(url, tmpPath)

      // Renombrar (evita dejar archivo corrupto si falla a mitad)
      if (fs.existsSync(BIN_PATH)) fs.unlinkSync(BIN_PATH)
      fs.renameSync(tmpPath, BIN_PATH)

      // Dar permisos de ejecución en Unix/Mac
      if (process.platform !== 'win32') {
        fs.chmodSync(BIN_PATH, 0o755)
      }

      // Verificar que funciona
      const version = execSync(`"${BIN_PATH}" --version`, { timeout: 10000, encoding: 'utf8' }).trim()

      return {
        installed: true,
        already: false,
        path: BIN_PATH,
        version,
        platform: process.platform
      }
    } catch (err) {
      // Limpiar si falló
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath)
      throw err
    }
  }

  // ─── ENDPOINT ───
  app.get('/install/ytdlp', async (req, res) => {
    try {
      const started = Date.now()
      const result = await installYtDlp()
      res.json({
        status: true,
        message: result.already
          ? '✅ yt-dlp ya estaba instalado'
          : '✅ yt-dlp instalado correctamente',
        data: result,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({
        status: false,
        message: '❌ Error instalando yt-dlp: ' + (err.message || String(err))
      })
    }
  })
}