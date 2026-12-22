import { authenticateApiKey } from './auth/middleware.js'

export function createApiKeyMiddleware() {
  return authenticateApiKey
}