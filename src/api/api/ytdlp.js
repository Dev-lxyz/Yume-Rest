module.exports = function (app) {
  const fs = require('fs')
  const path = require('path')
  const https = require('https')
  const { execSync, execFile } = require('child_process')
  const { promisify } = require('util')
  const execFileAsync = promisify(execFile)

  const BIN_DIR = process.env.YTDLP_DIR || path.join(__dirname, 'bin')
  const BIN_PATH = path.join(BIN_DIR, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp')

  const DOWNLOAD_URLS = {
    win32: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe',
    linux: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux',
    darwin: 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_macos'
  }

  function getDownloadUrl() {
    const p = process.platform
    if (p === 'win32') return DOWNLOAD_URLS.win32
    if (p === 'linux') return DOWNLOAD_URLS.linux
    if (p === 'darwin') return DOWNLOAD_URLS.darwin
    throw new Error(`Plataforma no soportada: ${p}`)
  }

  function downloadToBuffer(url, redirects = 5) {
    return new Promise((resolve, reject) => {
      if (redirects <= 0) return reject(new Error('Demasiadas redirecciones'))
      const req = https.get(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume()
          return downloadToBuffer(res.headers.location, redirects - 1).then(resolve).catch(reject)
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
      req.setTimeout(60000, () => { req.destroy(); reject(new Error('Timeout descargando yt-dlp')) })
    })
  }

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
      if (process.platform !== 'win32') fs.accessSync(BIN_PATH, fs.constants.X_OK)
      return !!getVersionWithRetry(1)
    } catch { return false }
  }

  async function installYtDlp() {
    if (!fs.existsSync(BIN_DIR)) fs.mkdirSync(BIN_DIR, { recursive: true })
    if (isInstalled()) {
      return { installed: false, already: true, path: BIN_PATH, version: getVersionWithRetry() }
    }
    const url = getDownloadUrl()
    const buffer = await downloadToBuffer(url)
    if (fs.existsSync(BIN_PATH)) { try { fs.unlinkSync(BIN_PATH) } catch {} }
    fs.writeFileSync(BIN_PATH, buffer)
    if (process.platform !== 'win32') fs.chmodSync(BIN_PATH, 0o755)
    await new Promise(r => setTimeout(r, 300))
    const version = getVersionWithRetry()
    return {
      installed: true, already: false, path: BIN_PATH, version,
      platform: process.platform, size_mb: +(buffer.length / 1024 / 1024).toFixed(2)
    }
  }

  // ─── /install/ytdlp ───
  app.get('/install/ytdlp', async (req, res) => {
    try {
      const started = Date.now()
      const result = await installYtDlp()
      res.json({
        status: true,
        message: result.already ? '✅ yt-dlp ya estaba instalado' : '✅ yt-dlp instalado correctamente',
        data: result,
        time_ms: Date.now() - started
      })
    } catch (err) {
      res.json({ status: false, message: '❌ Error instalando yt-dlp: ' + (err.message || String(err)) })
    }
  })

  // ─── /dl/ytdlp ───
  app.get('/dl/ytdlp', async (req, res) => {
    const { url, q, format } = req.query
    const target = url || (q ? `ytsearch1:${q}` : null)
    if (!target) return res.json({ status: false, message: '❀ Falta ?url= o ?q=' })

    if (!isInstalled()) {
      return res.json({ status: false, message: '❌ yt-dlp no está instalado. Ejecuta /install/ytdlp primero.' })
    }

    const args = [
      '--js-runtimes', 'node',
      '--extractor-args', 'youtube:player_client=android',
      '-f', format || 'bestaudio/best',
      '-g',
      target
    ]

    if (process.env.YTDLP_PROXY) args.push('--proxy', process.env.YTDLP_PROXY)

    const started = Date.now()
    try {
      const { stdout, stderr } = await execFileAsync(BIN_PATH, args, {
        timeout: 45000,
        maxBuffer: 10 * 1024 * 1024
      })
      const urls = stdout.trim().split('\n').filter(Boolean)
      if (urls.length === 0) {
        return res.json({
          status: false,
          message: '❌ yt-dlp no devolvió ninguna URL',
          stderr: stderr ? stderr.slice(0, 500) : null,
          time_ms: Date.now() - started
        })
      }
      res.json({
        status: true, query: target, urls, count: urls.length,
        time_ms: Date.now() - started,
        warnings: stderr ? stderr.slice(0, 300) : null
      })
    } catch (err) {
      res.json({
        status: false,
        message: '❌ Error ejecutando yt-dlp',
        error: String(err.message || err).slice(0, 300),
        stderr: err.stderr ? String(err.stderr).slice(0, 500) : null,
        stdout: err.stdout ? String(err.stdout).slice(0, 500) : null,
        time_ms: Date.now() - started
      })
    }
  })
}