import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual
} from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCallback)

const KEY_LENGTH = 64
const SALT_LENGTH = 16

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('La contraseña debe tener al menos 8 caracteres')
  }

  const salt = randomBytes(SALT_LENGTH).toString('hex')

  const derivedKey = await scrypt(
    password,
    salt,
    KEY_LENGTH
  )

  return `${salt}:${derivedKey.toString('hex')}`
}

export async function verifyPassword(password, storedHash) {
  if (
    typeof password !== 'string' ||
    typeof storedHash !== 'string'
  ) {
    return false
  }

  const parts = storedHash.split(':')

  if (parts.length !== 2) return false

  const [salt, key] = parts

  if (!/^[a-f0-9]{32}$/i.test(salt)) return false
  if (!/^[a-f0-9]{128}$/i.test(key)) return false

  try {
    const storedKey = Buffer.from(key, 'hex')

    const derivedKey = await scrypt(
      password,
      salt,
      KEY_LENGTH
    )

    return timingSafeEqual(storedKey, derivedKey)
  } catch {
    return false
  }
}

export async function changePassword(password) {
  return hashPassword(password)
}
