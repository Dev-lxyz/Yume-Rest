import authConfig from './config.js'
import {
  validateUsername,
  validatePassword,
  isValidApiKeyName,
  parsePermissions
} from './helpers.js'

export function validateRegister(data) {
  const errors = []

  if (!data || typeof data !== 'object') {
    return {
      valid: false,
      errors: ['Datos de registro inválidos']
    }
  }

  if (!validateUsername(data.username)) {
    errors.push(
      `El usuario debe tener entre ${authConfig.username.minLength} y ${authConfig.username.maxLength} caracteres y solo puede contener letras, números, puntos, guiones y guiones bajos`
    )
  }

  if (!validatePassword(data.password)) {
    errors.push(
      `La contraseña debe tener entre ${authConfig.password.minLength} y ${authConfig.password.maxLength} caracteres`
    )
  }

  return {
    valid: errors.length === 0,
    errors
  }
}

export function validateLogin(data) {
  const errors = []

  if (!data || typeof data !== 'object') {
    return {
      valid: false,
      errors: ['Datos de inicio de sesión inválidos']
    }
  }

  if (typeof data.username !== 'string' || !data.username.trim()) {
    errors.push('El nombre de usuario es obligatorio')
  }

  if (typeof data.password !== 'string' || !data.password) {
    errors.push('La contraseña es obligatoria')
  }

  return {
    valid: errors.length === 0,
    errors
  }
}

export function validatePasswordChange(data) {
  const errors = []

  if (!data || typeof data !== 'object') {
    return {
      valid: false,
      errors: ['Datos de contraseña inválidos']
    }
  }

  if (typeof data.currentPassword !== 'string' || !data.currentPassword) {
    errors.push('La contraseña actual es obligatoria')
  }

  if (!validatePassword(data.newPassword)) {
    errors.push(
      `La nueva contraseña debe tener entre ${authConfig.password.minLength} y ${authConfig.password.maxLength} caracteres`
    )
  }

  if (data.currentPassword === data.newPassword) {
    errors.push('La nueva contraseña debe ser diferente a la actual')
  }

  return {
    valid: errors.length === 0,
    errors
  }
}

export function validateApiKey(data) {
  const errors = []

  if (!data || typeof data !== 'object') {
    return {
      valid: false,
      errors: ['Datos de API Key inválidos']
    }
  }

  if (!isValidApiKeyName(data.name)) {
    errors.push('El nombre de la API Key debe tener entre 1 y 50 caracteres')
  }

  if (
    data.personality !== undefined &&
    (
      typeof data.personality !== 'string' ||
      data.personality.trim().length < 1 ||
      data.personality.trim().length > 50
    )
  ) {
    errors.push('La personalidad debe tener entre 1 y 50 caracteres')
  }

  if (
    data.permissions !== undefined &&
    !Array.isArray(data.permissions)
  ) {
    errors.push('Los permisos deben enviarse como una lista')
  }

  const permissions = parsePermissions(data.permissions ?? [])

  if (permissions.length > 30) {
    errors.push('No puedes asignar más de 30 permisos')
  }

  return {
    valid: errors.length === 0,
    errors,
    permissions
  }
}

export function validateId(id) {
  const valid =
    (typeof id === 'number' && Number.isInteger(id) && id > 0) ||
    (typeof id === 'string' && /^\d+$/.test(id) && Number(id) > 0)

  return {
    valid,
    errors: valid ? [] : ['ID inválido']
  }
}

export function validateUsernameUpdate(username) {
  const valid = validateUsername(username)

  return {
    valid,
    errors: valid
      ? []
      : ['El nombre de usuario no cumple con el formato permitido']
  }
}
