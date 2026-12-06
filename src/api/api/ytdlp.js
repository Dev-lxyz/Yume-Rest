// ─── Endpoint de descarga ───
app.get('/dl/ytdlp', async (req, res) => {
  const { url, q } = req.query
  const target = url || (q ? `ytsearch1:${q}` : null)

  if (!target) {
    return res.json({ status: false, message: '❀ Falta ?url= o ?q=' })
  }

  // Construir argumentos idénticos a tu prueba (más proxy opcional)
  const args = [
    '--js-runtimes', 'node',
    '--extractor-args', 'youtube:player_client=android',
    '-f', 'bestaudio/best',
    '-g',
    target
  ]

  // Si hay proxy configurado, agregarlo (muy recomendado en Render)
  if (process.env.YTDLP_PROXY) {
    args.push('--proxy', process.env.YTDLP_PROXY)
  }

  const started = Date.now()

  try {
    const { execFile } = require('child_process')
    const { promisify } = require('util')
    const execFileAsync = promisify(execFile)

    const { stdout, stderr } = await execFileAsync(BIN_PATH, args, {
      timeout: 45000,           // 45s máximo (el -g es rápido pero YouTube a veces tarda)
      maxBuffer: 10 * 1024 * 1024 // 10MB buffer para la salida
    })

    // -g devuelve una o más URLs (una por línea), filtramos vacías
    const urls = stdout.trim().split('\n').filter(Boolean)

    if (urls.length === 0) {
      return res.json({
        status: false,
        message: '❌ yt-dlp no devolvió ninguna URL',
        stderr: stderr ? stderr.slice(0, 500) : null
      })
    }

    res.json({
      status: true,
      query: target,
      urls: urls,
      count: urls.length,
      time_ms: Date.now() - started,
      // Incluye stderr si hay warnings (útil para debug)
      warnings: stderr ? stderr.slice(0, 300) : null
    })

  } catch (err) {
    // err.stdout/stderr existen en execFile
    const errMsg = err.message || String(err)
    const stderr = err.stderr ? String(err.stderr).slice(0, 500) : null
    const stdout = err.stdout ? String(err.stdout).slice(0, 500) : null

    res.json({
      status: false,
      message: '❌ Error ejecutando yt-dlp',
      error: errMsg.slice(0, 300),
      stderr,
      stdout,
      time_ms: Date.now() - started
    })
  }
})