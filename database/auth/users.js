import db from './db.js'
import { randomUUID } from 'node:crypto'

// ESTO ES LO QUE TE FALTABA - crea la tabla si no existe
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    active INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )
`)

const queries = {
  create: db.prepare(`
    INSERT INTO users (
      id, username, password, role, active, created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `),

  findById: db.prepare(`
    SELECT id, username, password, role, active, created_at, updated_at
    FROM users
    WHERE id = ?
  `),

  findByUsername: db.prepare(`
    SELECT id, username, password, role, active, created_at, updated_at
    FROM users
    WHERE username = ?
  `),

  list: db.prepare(`
    SELECT id, username, role, active, created_at, updated_at
    FROM users
    ORDER BY created_at DESC
  `),

  update: db.prepare(`
    UPDATE users
    SET username = ?, role = ?, updated_at = ?
    WHERE id = ?
  `),

  updatePassword: db.prepare(`
    UPDATE users
    SET password = ?, updated_at = ?
    WHERE id = ?
  `),

  setActive: db.prepare(`
    UPDATE users
    SET active = ?, updated_at = ?
    WHERE id = ?
  `),

  delete: db.prepare(`
    DELETE FROM users
    WHERE id = ?
  `),

  count: db.prepare(`
    SELECT COUNT(*) AS total FROM users
  `),

  countActive: db.prepare(`
    SELECT COUNT(*) AS total FROM users WHERE active = 1
  `),

  countInactive: db.prepare(`
    SELECT COUNT(*) AS total FROM users WHERE active = 0
  `)
}

function normalizeUsername(username) {
  if (typeof username !== 'string') return null
  const value = username.trim()
  if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(value)) {
    return null
  }
  return value
}

function createUser({ username, password, role = 'user' }) {
  const cleanUsername = normalizeUsername(username)
  if (!cleanUsername) {
    throw new Error('El nombre de usuario debe tener entre 3 y 30 caracteres y solo puede contener letras, números, puntos, guiones y guiones bajos')
  }
  if (typeof password !== 'string' || password.length < 1) {
    throw new Error('La contraseña es obligatoria')
  }
  if (typeof role !== 'string' || !role.trim()) {
    throw new Error('El rol no es válido')
  }
  if (queries.findByUsername.get(cleanUsername)) {
    throw new Error('El nombre de usuario ya está registrado')
  }
  const id = randomUUID()
  const now = Date.now()
  queries.create.run(id, cleanUsername, password, role.trim(), 1, now, now)
  return getUserById(id)
}

function getUserById(id) {
  if (typeof id !== 'string') return null
  return queries.findById.get(id) || null
}

function getUserByUsername(username) {
  const cleanUsername = normalizeUsername(username)
  if (!cleanUsername) return null
  return queries.findByUsername.get(cleanUsername) || null
}

function getAllUsers() {
  return queries.list.all()
}

function updateUser(id, { username, role }) {
  if (typeof id !== 'string') {
    throw new Error('ID de usuario no válido')
  }
  const user = getUserById(id)
  if (!user) {
    throw new Error('Usuario no encontrado')
  }
  const cleanUsername = normalizeUsername(username)
  if (!cleanUsername) {
    throw new Error('El nombre de usuario no es válido')
  }
  if (typeof role !== 'string' || !role.trim()) {
    throw new Error('El rol no es válido')
  }
  const existing = getUserByUsername(cleanUsername)
  if (existing && existing.id !== id) {
    throw new Error('El nombre de usuario ya está en uso')
  }
  queries.update.run(cleanUsername, role.trim(), Date.now(), id)
  return getUserById(id)
}

function updateUserPassword(id, password) {
  if (typeof id !== 'string' || !getUserById(id)) {
    throw new Error('Usuario no encontrado')
  }
  if (typeof password !== 'string' || password.length < 1) {
    throw new Error('La contraseña es obligatoria')
  }
  queries.updatePassword.run(password, Date.now(), id)
  return true
}

function setUserActive(id, active) {
  if (typeof id !== 'string' || !getUserById(id)) {
    throw new Error('Usuario no encontrado')
  }
  if (typeof active !== 'boolean') {
    throw new Error('El estado debe ser booleano')
  }
  queries.setActive.run(active ? 1 : 0, Date.now(), id)
  return getUserById(id)
}

function deleteUser(id) {
  if (typeof id !== 'string') {
    throw new Error('ID de usuario no válido')
  }
  const result = queries.delete.run(id)
  return result.changes > 0
}

function getUsersSummary() {
  return {
    total: queries.count.get().total,
    active: queries.countActive.get().total,
    inactive: queries.countInactive.get().total
  }
}

export {
  createUser,
  getUserById,
  getUserByUsername,
  getAllUsers,
  updateUser,
  updateUserPassword,
  setUserActive,
  deleteUser,
  getUsersSummary
}