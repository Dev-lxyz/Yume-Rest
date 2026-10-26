// Wrapper: permite usar
//   const { createApiKeyMiddleware } = require('./../../middleware.js')
// desde src/api/*/*.js — internamente apunta a database/users.js
module.exports = require('../database/users.js')