import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const authConfig = {
  session: {
    duration: 7 * 24 * 60 * 60 * 1000,
    cookieName: 'nexu_session',
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    sameSite: 'lax'
  },

  password: {
    minLength: 8,
    maxLength: 128
  },

  username: {
    minLength: 3,
    maxLength: 30,
    pattern: /^[a-zA-Z0-9_.-]+$/
  },

  apiKeys: {
    prefix: 'nxl_',
    defaultPersonality: 'default',
    maxPerUser: 20
  },

  security: {
    loginMaxAttempts: 5,
    loginWindow: 15 * 60 * 1000
  },

  paths: {
    root: path.resolve(__dirname, '../../'),
    database: path.resolve(__dirname, '../../database/auth/auth.sqlite')
  }
}

export default authConfig
