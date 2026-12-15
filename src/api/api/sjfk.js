const { exec } = require('node:child_process')
const { promisify } = require('node:util')
const execAsync = promisify(exec)

module.exports = function (app) {
  app.get('/update', async (req, res) => {
    try {
      const { stdout: before } = await execAsync('git rev-parse --short HEAD')
      const { stdout: pull } = await execAsync('git pull --ff-only')
      const { stdout: after } = await execAsync('git rev-parse --short HEAD')

      return res.json({
        status: true,
        data: {
          before: before.trim(),
          after: after.trim(),
          updated: before.trim() !== after.trim(),
          output: pull.trim(),
        },
      })
    } catch (err) {
      return res.status(500).json({
        status: false,
        message: err.message,
        stderr: err.stderr || null,
      })
    }
  })
}