const DEFAULT_PERMISSIONS = [
  'api:read',
  'api:use',
  'profile:read',
  'profile:update',
  'keys:read',
  'keys:create',
  'keys:update',
  'keys:revoke',
  'keys:delete'
]

const ADMIN_PERMISSIONS = ['*']

export function getDefaultPermissions() {
  return [...DEFAULT_PERMISSIONS]
}

export function getAdminPermissions() {
  return [...ADMIN_PERMISSIONS]
}

export function normalizePermissions(permissions = []) {
  if (!Array.isArray(permissions)) return []

  return [...new Set(
    permissions.filter(permission =>
      typeof permission === 'string' &&
      permission.trim().length > 0
    ).map(permission => permission.trim())
  )]
}

export function hasPermission(userPermissions, requiredPermission) {
  const permissions = normalizePermissions(userPermissions)

  if (permissions.includes('*')) return true
  if (permissions.includes(requiredPermission)) return true

  const [category] = requiredPermission.split(':')

  return permissions.includes(`${category}:*`)
}

export function hasAllPermissions(userPermissions, requiredPermissions = []) {
  return requiredPermissions.every(permission =>
    hasPermission(userPermissions, permission)
  )
}

export function hasAnyPermission(userPermissions, requiredPermissions = []) {
  return requiredPermissions.some(permission =>
    hasPermission(userPermissions, permission)
  )
}

export function canAccessAdmin(user) {
  return Boolean(user && user.role === 'admin' && user.active)
}

export function getUserPermissions(user) {
  if (!user || !user.active) return []

  if (user.role === 'admin') {
    return getAdminPermissions()
  }

  return getDefaultPermissions()
}

export function checkApiKeyPermission(apiKey, requiredPermission) {
  if (!apiKey || !apiKey.active) return false

  return hasPermission(
    apiKey.permissions,
    requiredPermission
  )
}

export function requirePermission(permission) {
  return function (req, res, next) {
    const user = req.user

    if (!user || !user.active) {
      return res.status(401).json({
        status: false,
        message: 'No has iniciado sesión'
      })
    }

    const permissions = user.permissions || getUserPermissions(user)

    if (!hasPermission(permissions, permission)) {
      return res.status(403).json({
        status: false,
        message: 'No tienes permiso para realizar esta acción',
        required: permission
      })
    }

    next()
  }
}

export function requireRole(role) {
  return function (req, res, next) {
    if (!req.user || !req.user.active) {
      return res.status(401).json({
        status: false,
        message: 'No has iniciado sesión'
      })
    }

    if (req.user.role !== role && req.user.role !== 'admin') {
      return res.status(403).json({
        status: false,
        message: 'No tienes permisos suficientes'
      })
    }

    next()
  }
}

export function requireAdmin(req, res, next) {
  if (!canAccessAdmin(req.user)) {
    return res.status(403).json({
      status: false,
      message: 'Acceso exclusivo para administradores'
    })
  }

  next()
}
