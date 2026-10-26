const database = require('../database/db.js')

/**
 * Handler de salud para endpoints
 * Devuelve { healthy, status, ... } según el estado del database
 */
function getEndpointHealth(endpointStats, options = {}) {
  const { tolerance = 0 } = options
  const entries = Object.entries(endpointStats || {})

  if (entries.length === 0) {
    return {
      healthy: true,
      status: 200,
      message: 'No endpoints registered yet',
      total_requests: 0,
      total_errors: 0,
      endpoints_with_errors: 0,
      error_ratio: 0
    }
  }

  let totalErrors = 0
  let totalRequests = 0
  let endpointsWithErrors = 0

  for (const [, s] of entries) {
    totalErrors += s.errors || 0
    totalRequests += s.count || 0
    if ((s.errors || 0) > 0) endpointsWithErrors++
  }

  const errorRatio = totalRequests > 0 ? totalErrors / totalRequests : 0
  const healthy = errorRatio <= tolerance

  return {
    healthy,
    status: healthy ? 200 : 500,
    message: healthy
      ? 'All endpoints operational'
      : `${endpointsWithErrors} endpoint(s) reporting errors`,
    total_requests: totalRequests,
    total_errors: totalErrors,
    endpoints_with_errors: endpointsWithErrors,
    error_ratio: parseFloat((errorRatio * 100).toFixed(2))
  }
}

/**
 * Resumen de IPs (top N) — usa db.getTopIps()
 */
function getTopIpsSummary(limit = 5) {
  const ips = database.getTopIps(limit)
  return {
    total_unique_ips: database.getUniqueIps(),
    showing: ips.length,
    top_ips: ips
  }
}

module.exports = { getEndpointHealth, getTopIpsSummary }