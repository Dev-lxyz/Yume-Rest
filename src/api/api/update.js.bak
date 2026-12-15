/*
 * API Update
 * Route : GET|POST /api/update
 *
 * Author : I'am Shadow
 */

module.exports = function (app) {
  const { exec } = require('child_process')
  const crypto = require('crypto')
  const fs = require('fs')
  const path = require('path')

  const SECRET = process.env.GITHUB_WEBHOOK_SECRET || 'tu_secreto'
  const BRANCH = process.env.DEPLOY_BRANCH || 'main'
  const API_DIR = process.env.API_DIR || path.resolve(process.cwd(), 'src/api')

  // ─── Aplicar cambios de rutas ───
  function applyRouteChanges(changedFiles, callback) {
    const results = { reloaded: [], deleted: [], skipped: [] }

    if (!app._loadedRoutes) app._loadedRoutes = {}

    // 1. Eliminar rutas de archivos borrados
    for (const file of changedFiles) {
      const abs = path.resolve(process.cwd(), file)
      if (!fs.existsSync(abs) && app._loadedRoutes[file]) {
        for (const route of app._loadedRoutes[file]) {
          const stack = app._router?.stack || []
          for (let i = stack.length - 1; i >= 0; i--) {
            if (stack[i].route?.path === route) {
              stack.splice(i, 1)
              results.deleted.push(route)
            }
          }
        }
        delete app._loadedRoutes[file]
      }
    }

    // 2. Recargar archivos modificados/nuevos
    for (const file of changedFiles) {
      const abs = path.resolve(process.cwd(), file)
      if (!fs.existsSync(abs)) continue

      try {
        delete require.cache[require.resolve(abs)]

        const before = app._router?.stack?.length || 0
        require(abs)(app)
        const after = app._router?.stack?.length || 0

        if (!app._loadedRoutes[file]) app._loadedRoutes[file] = []
        const newRoutes = (app._router?.stack || [])
          .slice(before)
          .filter(l => l.route)
          .map(l => l.route.path)

        app._loadedRoutes[file].push(...newRoutes)
        results.reloaded.push(...newRoutes)
      } catch (err) {
        console.error(`[UPDATE] Error recargando ${file}:`, err.message)
        results.skipped.push(file)
      }
    }

    callback(results)
  }

  // ─── Detectar archivos cambiados ───
  function getChangedFiles(callback) {
    exec('git diff --name-only HEAD@{1} HEAD', (err, out) => {
      if (err) return callback([])
      callback(out.split('\n').filter(Boolean))
    })
  }

  // ─── Pull + recarga ───
  function runUpdate(res) {
    exec(`git pull origin ${BRANCH}`, (err, out) => {
      if (err) {
        return res.status(500).json({ status: false, error: err.message })
      }

      getChangedFiles(files => {
        // ✅ Filtro corregido: src/api/
        const routeFiles = files.filter(f =>
          f.startsWith('src/api/') && f.endsWith('.js')
        )

        if (routeFiles.length === 0) {
          return res.json({
            status: true,
            message: 'Actualizado (sin cambios en rutas)',
            files
          })
        }

        applyRouteChanges(routeFiles, results => {
          res.json({
            status: true,
            message: 'Rutas recargadas',
            files: routeFiles,
            results
          })
        })
      })
    })
  }

  // ─── POST (Webhook GitHub) ───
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

  // ─── GET (manual) ───
  app.get('/api/update', (req, res) => {
    runUpdate(res)
  })
}