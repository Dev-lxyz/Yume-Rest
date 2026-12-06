module.exports = function (app) {
  const fs = require('fs')
  const path = require('path')
  const https = require('https')
  const { execSync } = require('child_process')

  const BIN_DIR = path.join(__dirname, 'bin')
  const BIN_PATH = path.join(BIN_DIR, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp')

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

  // ─── Descarga en memoria (evita ETXTBSY: el fd se cierra antes de escribir) ───
  function downloadToBuffer(url, redirects = 5) {
    return new Promise((resolve, reject) => {
      if (redirects <= 0) return reject(new Error('Demasiadas redirecciones'))

      const req = https.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume()
          return downloadToBuffer(res.headers.location, redirects - 1)
            .then(resolve)
            .catch(reject)
        }

        if (res.statusCode !== 200) {
          res.resume()
          return reject(new Error(`HTTP ${res.statusCode} al descargar yt-dlp`))
        }

        const chunks = []
        res.on('data', c => chunks.push(c))
        res.on('end', () => resolve(Buffer.concat(chunks)))
        res.on('error', reject)
      })

      req.on('error', reject)
      req.setTimeout(60000, () => {
        req.destroy()
        reject(new Error('Timeout descargando yt-dlp'))
      })
    })
  }

  // ─── Ejecuta --version con reintento ante ETXTBSY ───
  function getVersionWithRetry(retries = 3) {
    for (let i = 0; i < retries; i++) {
      try {
        return execSync(`"${BIN_PATH}" --version`, {
          timeout: 10000,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe']
        }).trim()
      } catch (err) {
        const msg = String(err.message || '')
        if ((msg.includes('Text file busy') || msg.includes('ETXTBSY')) && i < retries - 1) {
          // busy-wait corto para liberar el fd
          const start = Date.now()
          while (Date.now() - start < 500) { /* spin */ }
          continue
        }
        throw err
      }
    }
    throw new Error('No se pudo ejecutar yt-dlp tras varios reintentos')
  }

  function isInstalled() {
    try {
      if (!fs.existsSync(BIN_PATH)) return false
      if (process.platform !== 'win32') {
        fs.accessSync(BIN_PATH, fs.constants.X_OK)
      }
      return !!getVersionWithRetry(1)
    } catch {
      return false
    }
  }

  async function installYtDlp() {
    if (!fs.existsSync(BIN_DIR)) {
      fs.mkdirSync(BIN_DIR, { recursive: true })
    }

    if (isInstalled()) {
      const version = getVersionWithRetry()
      return { installed: false, already: true, path: BIN_PATH, version }
    }

    const url = getDownloadUrl()

    // 1) Descargar a memoria (nada de streams → fd nunca queda abierto)
    const buffer = await downloadToBuffer(url)

    // 2) Si existe binario previo, borrarlo primero
    if (fs.existsSync(BIN_PATH)) {
      try { fs.unlinkSync(BIN_PATH) } catch {}
    }

    // 3) Escribir de una sola vez (writeFileSync cierra el fd inmediatamente)
    fs.writeFileSync(BIN_PATH, buffer)

    // 4) Permisos en Unix/Mac
    if (process.platform !== 'win32') {
      fs.chmodSync(BIN_PATH, 0o755)
    }

    // 5) Pequeña espera defensiva (Render/overlayfs a veces tarda en liberar)
    await new Promise(r => setTimeout(r, 300))

    // 6) Verificar con reintento
    const version = getVersionWithRetry()

    return {
      installed: true,
      already: false,
      path: BIN_PATH,
      version,
      platform: process.platform,
      size_mb: +(buffer.length / 1024 / 1024).toFixed(2)
    }
  }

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