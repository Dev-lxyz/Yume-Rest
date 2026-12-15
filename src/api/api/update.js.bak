/*
 * API Update
 * Route : GET|POST /api/update
 *         GET /api/update/reload
 *         GET|POST /api/update/restart
 *
 * Author : I'am Shadow
 */

const { exec, spawn } = require('child_process')
const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const { format } = require('util')

module.exports = function (app) {
  const SECRET = process.env.GITHUB_WEBHOOK_SECRET || 'tu_secreto'
  const BRANCH = process.env.DEPLOY_BRANCH || 'main'
  const API_DIR = path.resolve(process.cwd(), 'src/api')
  const RESTART_CMD = process.env.RESTART_CMD || '' // ej: 'pm2 restart all' o 'bash start.sh'

  // ─── Estado ───
  const loadedModules = {}
  const loadedRoutes = {}
  const watchers = {}

  // ─── Cargar módulo ───
  async function loadModule(file) {
    const abs = path.resolve(API_DIR, file)
    if (!fs.existsSync(abs)) return false

    try {
      const code = fs.readFileSync(abs, 'utf8')
      const syntaxerror = require('syntax-error')
      const err = syntaxerror(code, file, {
        sourceType: 'commonjs',
        allowAwaitOutsideFunction: true
      })

      if (err) {
        console.error(`[UPDATE] Syntax error en ${file}:`, format(err))
        return false
      }

      delete require.cache[require.resolve(abs)]
      const mod = require(abs)

      const before = app._router?.stack?.length || 0
      mod(app)
      const after = app._router?.stack?.length || 0

      const routes = (app._router?.stack || [])
        .slice(before)
        .filter(l => l.route)
        .map(l => l.route.path)

      loadedModules[file] = mod
      loadedRoutes[file] = routes

      console.log(`[UPDATE] ✅ Cargado: ${file} → ${routes.join(', ')}`)
      return true
    } catch (e) {
      console.error(`[UPDATE] ❌ Error en ${file}:`, e.message)
      return false
    }
  }

  // ─── Descargar módulo ───
  function unloadModule(file) {
    if (!loadedRoutes[file]) return

    const stack = app._router?.stack || []
    for (const route of loadedRoutes[file]) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].route?.path === route) {
          stack.splice(i, 1)
          console.log(`[UPDATE] 🗑️ Eliminada ruta: ${route}`)
        }
      }
    }

    delete loadedModules[file]
    delete loadedRoutes[file]
  }

  // ─── Cargar todo ───
  async function loadAll(dir = API_DIR) {
    if (!fs.existsSync(dir)) return

    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        await loadAll(full)
      } else if (/\.js$/.test(entry.name)) {
        const rel = path.relative(API_DIR, full)
        await loadModule(rel)
      }
    }
  }

  // ─── Watch ───
  function watchFolder(dir = API_DIR) {
    if (watchers[dir]) return

    try {
      const w = fs.watch(dir, async (event, filename) => {
        if (!filename || !/\.js$/.test(filename)) return

        const file = path.join(dir, filename)
        const rel = path.relative(API_DIR, file)

        if (fs.existsSync(file)) {
          console.log(`[UPDATE] 🔄 Cambio detectado: ${rel}`)
          unloadModule(rel)
          await loadModule(rel)
        } else {
          console.log(`[UPDATE] 🗑️ Archivo eliminado: ${rel}`)
          unloadModule(rel)
        }
      })

      w.on('close', () => delete watchers[dir])
      watchers[dir] = w
      console.log(`[UPDATE] 👁️ Watching: ${dir}`)
    } catch (e) {
      console.error(`[UPDATE] Error watching ${dir}:`, e.message)
    }
  }

  // ─── Git pull ───
  function gitPull(callback) {
    exec(`git pull origin ${BRANCH}`, (err, out) => callback(err, out))
  }

  // ─── Archivos cambiados ───
  function getChangedFiles(callback) {
    exec('git diff --name-only HEAD@{1} HEAD', (err, out) => {
      if (err) return callback([])
      callback(out.split('\n').filter(Boolean))
    })
  }

  // ─── Pull + recarga ───
  function runUpdate(res) {
    gitPull((err, out) => {
      if (err) {
        return res.status(500).json({ status: false, error: err.message })
      }

      getChangedFiles(async files => {
        const apiFiles = files
          .filter(f => f.startsWith('src/api/') && f.endsWith('.js'))
          .map(f => path.relative('src/api', f))

        const results = { reloaded: [], deleted: [], skipped: [] }

        for (const file of apiFiles) {
          const abs = path.resolve(API_DIR, file)

          if (!fs.existsSync(abs)) {
            unloadModule(file)
            results.deleted.push(file)
          } else {
            unloadModule(file)
            const ok = await loadModule(file)
            if (ok) results.reloaded.push(file)
            else results.skipped.push(file)
          }
        }

        res.json({
          status: true,
          message: apiFiles.length ? 'Rutas recargadas' : 'Actualizado (sin cambios en API)',
          files: apiFiles,
          results
        })
      })
    })
  }

  // ─── Reiniciar proceso ───
  function doRestart(res) {
    // 1. Responder antes de morir
    res.json({
      status: true,
      message: 'Reiniciando proceso...',
      timestamp: Date.now()
    })

    // 2. Dar tiempo a que la respuesta salga
    setTimeout(() => {
      // Opción A: comando externo (pm2, systemd, script)
      if (RESTART_CMD) {
        console.log(`[UPDATE] Ejecutando: ${RESTART_CMD}`)
        exec(RESTART_CMD, (err, out, errOut) => {
          if (err) {
            console.error('[UPDATE] Error restart cmd:', err.message)
            console.error(errOut)
          } else {
            console.log('[UPDATE] Restart cmd OK:', out)
          }
        })
        return
      }

      // Opción B: salir y dejar que un gestor lo levante
      // (nodemon, pm2, systemd, loop.sh, etc.)
      console.log('[UPDATE] Saliendo para reinicio...')
      process.exit(0)
    }, 200)
  }

  // ─── Auto-reload al iniciar ───
  loadAll().then(() => {
    watchFolder(API_DIR)
    console.log('[UPDATE] Sistema de auto-reload listo')
  })

  // ─── POST /api/update (webhook) ───
  app.post('/api/update', (req, res) => {
    const sig = req.headers['x-hub-signature-256']
    if (SECRET && sig) {
      const expected = 'sha256=' + crypto
        .createHmac('sha256', SECRET)
        .update(JSON.stringify(req.body))
        .digest('hex')

      if (sig !== expected) {
        return res.status(403).json({ status: false, error: 'Firma inválida' })
      }
    }

    if (req.body?.ref && req.body.ref !== `refs/heads/${BRANCH}`) {
      return res.json({ status: true, message: 'Rama ignorada' })
    }

    runUpdate(res)
  })

  // ─── GET /api/update (manual) ───
  app.get('/api/update', (req, res) => runUpdate(res))

  // ─── GET /api/update/reload (recarga total) ───
  app.get('/api/update/reload', async (req, res) => {
    for (const file of Object.keys(loadedRoutes)) unloadModule(file)
    await loadAll()
    res.json({
      status: true,
      message: 'Todo recargado',
      modules: Object.keys(loadedModules).length,
      routes: Object.values(loadedRoutes).flat().length
    })
  })

  // ─── GET|POST /api/update/restart ───
  app.get('/api/update/restart', (req, res) => doRestart(res))
  app.post('/api/update/restart', (req, res) => doRestart(res))
}