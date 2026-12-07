/*
 * API Info
 * Route : GET /api/info
 *
 * Author : febry.is-a.dev
 * GitHub : vandebry10-star
 * * Do not remove the creator's watermark, please respect the creator.
 */

module.exports = function (app) {
  const path = require('path')
  const fs = require('fs')
  const os = require('os')

  // ─── Settings (tolerante) ───
  let settings = {
    version: 'unknown',
    apiSettings: { creator: 'unknown', limit: 0 }
  }

  // Busca settings.json en múltiples ubicaciones
  function findFile(filename) {
    const candidates = [
      path.resolve(__dirname, '../../', filename),       // 2 niveles arriba
      path.resolve(__dirname, '../', filename),          // 1 nivel arriba
      path.resolve(process.cwd(), filename),             // cwd
      path.resolve(process.cwd(), 'src', filename),      // cwd/src
      path.resolve(__dirname, filename),                 // mismo dir
      path.resolve(__dirname, '../../src', filename),    // ../../src/
      path.resolve(__dirname, '../src', filename),       // ../src/
      path.resolve(process.cwd(), '..', filename),       // cwd/../
    ]
    for (const p of candidates) {
      try { if (fs.existsSync(p)) return p } catch {}
    }
    return null
  }

  const settingsPath = findFile('settings.json')
  if (settingsPath) {
    try {
      settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'))
    } catch {}
  }

  const apiStartTime = Date.now()

  // ─── Contar endpoints desde endpoint.json ───
  function countEndpoints() {
    try {
      const jsonPath = findFile('endpoint.json')
      if (!jsonPath) return 0

      const raw = fs.readFileSync(jsonPath, 'utf8')
      const data = JSON.parse(raw)

      let total = 0

      // Estructura: { categories: [ { items: [ { path } ] } ] }
      if (Array.isArray(data.categories)) {
        for (const cat of data.categories) {
          if (Array.isArray(cat.items)) {
            // Cuenta solo los items con path
            for (const item of cat.items) {
              if (item && item.path) total++
            }
          }
        }
      }

      // Fallback: data.items raíz
      if (total === 0 && Array.isArray(data.items)) {
        for (const item of data.items) {
          if (item && item.path) total++
        }
      }

      // Fallback: data.paths o data.routes
      if (total === 0 && Array.isArray(data.paths)) total = data.paths.length
      if (total === 0 && Array.isArray(data.routes)) total = data.routes.length

      return total
    } catch {
      return 0
    }
  }

  // ─── Formateo ───
  function formatUptime(seconds) {
    const d = Math.floor(seconds / 86400)
    seconds %= 86400
    const h = Math.floor(seconds / 3600)
    seconds %= 3600
    const m = Math.floor(seconds / 60)
    const s = Math.floor(seconds % 60)
    return `${d}D ${h}H ${m}M ${s}S`
  }

  function gb(bytes) {
    return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB'
  }

  // ─── Info ───
  function getApiInfo(startTime) {
    const uptimeSeconds = Math.floor((Date.now() - apiStartTime) / 1000)
    const endpoints = countEndpoints()

    const mem = process.memoryUsage()
    const cpus = os.cpus()
    const load = os.loadavg()

    const latencyMs = Number(process.hrtime.bigint() - startTime) / 1e6

    const heapUsagePercent = mem.heapTotal > 0
      ? ((mem.heapUsed / mem.heapTotal) * 100).toFixed(2)
      : '0.00'

    const totalMem = os.totalmem()
    const freeMem = os.freemem()
    const usedMem = totalMem - freeMem

    let disk = {
      total: 'unknown',
      used: 'unknown',
      free: 'unknown',
      usage: 'unknown'
    }

    try {
      if (typeof fs.statfsSync === 'function') {
        const stat = fs.statfsSync(process.cwd())
        const total = stat.blocks * stat.bsize
        const free = stat.bavail * stat.bsize
        const used = total - free
        disk = {
          total: gb(total),
          used: gb(used),
          free: gb(free),
          usage: total > 0 ? ((used / total) * 100).toFixed(2) + '%' : '0%'
        }
      }
    } catch {}

    return {
      creator: settings?.apiSettings?.creator || 'unknown',
      version: settings?.version || 'unknown',
      uptime: formatUptime(uptimeSeconds),
      latency: latencyMs.toFixed(2) + 'ms',
      endpoints,
      limit: settings?.apiSettings?.limit || 0,

      process: {
        pid: process.pid,
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        uptime: `${Math.floor(process.uptime())}s`,
        title: process.title
      },

      system: {
        hostname: os.hostname(),
        platform: os.platform(),
        release: os.release(),
        arch: os.arch(),
        cpus: cpus.length,
        model: cpus[0]?.model || 'unknown',
        load: {
          '1m': load[0]?.toFixed(2) || '0.00',
          '5m': load[1]?.toFixed(2) || '0.00',
          '15m': load[2]?.toFixed(2) || '0.00'
        },
        totalmem: gb(totalMem),
        freemem: gb(freeMem),
        usedmem: gb(usedMem),
        memUsage: totalMem > 0 ? ((usedMem / totalMem) * 100).toFixed(2) + '%' : '0%'
      },

      ram: {
        rss: gb(mem.rss),
        heapTotal: gb(mem.heapTotal),
        heapUsed: gb(mem.heapUsed),
        external: gb(mem.external),
        arrayBuffers: gb(mem.arrayBuffers || 0),
        usage: heapUsagePercent + '%'
      },

      disk,

      status: {
        online: true,
        memoryLeak: mem.heapTotal > 0 ? (mem.heapUsed / mem.heapTotal) > 0.9 : false,
        timestamp: Date.now()
      }
    }
  }

  // ─── Handler ───
  app.get('/api/info', (req, res) => {
    try {
      const start = process.hrtime.bigint()
      const info = getApiInfo(start)
      res.json({
        status: true,
        data: info
      })
    } catch (err) {
      res.status(500).json({
        status: false,
        error: err.message
      })
    }
  })

  // ─── Debug: dónde encontró cada archivo (opcional) ───
  app.get('/api/info/debug', (req, res) => {
    res.json({
      status: true,
      data: {
        __dirname: __dirname,
        cwd: process.cwd(),
        settings: findFile('settings.json'),
        endpoint_json: findFile('endpoint.json'),
        endpoints_count: countEndpoints()
      }
    })
  })

}