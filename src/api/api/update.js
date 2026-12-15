/*
 * API Update
 * Route : GET|POST /api/update
 *
 * Author : I'am Shadow
 */

module.exports = function (app) {
  const { exec } = require('child_process')
  const crypto = require('crypto')

  const SECRET = process.env.GITHUB_WEBHOOK_SECRET || 'tu_secreto'
  const BRANCH = process.env.DEPLOY_BRANCH || 'main'
  const RESTART = process.env.RESTART_CMD || 'pm2 restart all'

  function runUpdate(res) {
    res.json({ status: true, message: 'Actualizando...' })

    exec(`git pull origin ${BRANCH} && ${RESTART}`, (err, out) => {
      if (err) console.error('[UPDATE] Error:', err.message)
      else console.log('[UPDATE] OK:', out)
    })
  }

  // ─── POST (Webhook GitHub) ───
  app.post('/api/update', (req, res) => {
    const sig = req.headers['x-hub-signature-256']
    if (SECRET && sig) {
      const expected = 'sha256=' + crypto
        .createHmac('sha256', SECRET)
        .update(JSON.stringify(req.body))
        .digest('hex')

      if (sig !== expected) {
        return res.status(403).json({ status: false, error: 'Firma inválida' })
      }
    }

    if (req.body?.ref && req.body.ref !== `refs/heads/${BRANCH}`) {
      return res.json({ status: true, message: 'Rama ignorada' })
    }

    runUpdate(res)
  })

  // ─── GET (manual / test) ───
  app.get('/api/update', (req, res) => {
    runUpdate(res)
  })
}