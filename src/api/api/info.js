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

  // ─── Settings (tolerante a errores) ───
  let settings = {
    version: 'unknown',
    apiSettings: { creator: 'unknown', limit: 0 }
  }

  try {
    const settingsPath = path.resolve(__dirname, '../../settings.json')
    if (fs.existsSync(settingsPath)) {
      settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'))
    }
  } catch {}

  const apiStartTime = Date.now()

  // ─── Conteo real de endpoints desde src/endpoint.json ───
  function countEndpointsFromJson() {
    try {
      const jsonPath = path.resolve(__dirname, '../../src/endpoint.json')
      if (!fs.existsSync(jsonPath)) return { routers: 0, endpoints: 0 }

      const raw = fs.readFileSync(jsonPath, 'utf8')
      const data = JSON.parse(raw)

      // Estructura: { categories: [ { items: [ { path, method } ] } ] }
      let routers = 0
      let endpoints = 0

      if (Array.isArray(data.categories)) {
        for (const cat of data.categories) {
          if (Array.isArray(cat.items)) {
            routers += cat.items.length
            endpoints += cat.items.length
          }
        }
      }

      // Fallback: contar desde cualquier array raíz
      if (routers === 0 && Array.isArray(data.items)) {
        routers = data.items.length
        endpoints = data.items.length
      }

      return { routers, endpoints }
    } catch {
      return { routers: 0, endpoints: 0 }
    }
  }

  // ─── Cache del conteo (30s) ───
  let countCache = null
  let countCacheAt = 0
  const COUNT_TTL = 30 * 1000

  function getCounts() {
    const now = Date.now()
    if (countCache && now - countCacheAt < COUNT_TTL) return countCache

    countCache = countEndpointsFromJson()
    countCacheAt = now
    return countCache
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

  // ─── Info (sin latencia falsa ni delays) ───
  function getApiInfo() {
    const uptimeSeconds = Math.floor((Date.now() - apiStartTime) / 1000)
    const counts = getCounts()

    const mem = process.memoryUsage()
    const cpus = os.cpus()
    const load = os.loadavg()

    // ─── RAM del proceso (sin bug de 93%) ───
    // "usage" real basado en RSS vs total del sistema, o heap vs heapTotal
    // Usamos heapUsed / heapTotal pero corregido
    const heapUsagePercent = mem.heapTotal > 0
      ? ((mem.heapUsed / mem.heapTotal) * 100).toFixed(2)
      : '0.00'

    // Sistema operativo (más preciso que el propio proceso)
    const totalMem = os.totalmem()
    const freeMem = os.freemem()
    const usedMem = totalMem - freeMem

    // ─── Disco (usa statfsSync, con fallback) ───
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
      latency: '0ms', // eliminado el delay artificial — si quieres medirlo, hazlo fuera
      routers: counts.routers,
      endpoints: counts.endpoints,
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
        usage: heapUsagePercent + '%' // ahora es heapUsed / heapTotal real
      },

      disk,

      status: {
        online: true,
        memoryLeak: mem.heapTotal > 0 ? (mem.heapUsed / mem.heapTotal) > 0.9 : false,
        timestamp: Date.now()
      }
    }
  }

  // ─── Handler sin async para máxima velocidad ───
  app.get('/api/info', (req, res) => {
    try {
      const info = getApiInfo()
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

}