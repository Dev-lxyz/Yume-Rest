'use strict';

const { exec } = require('node:child_process');

function runGit(cmd, cwd) {
  return new Promise((resolve, reject) => {
    exec(cmd, { cwd, timeout: 60000 }, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        return reject(err);
      }
      resolve({ stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

module.exports = function (app) {
  console.log('[gitpull] registrando rutas GET/POST /fix');
  console.log('[gitpull] cwd =', process.cwd());

  const controller = async (req, res) => {
    console.log(`[gitpull] petición recibida (${req.method} ${req.originalUrl})`);
    try {
      const { stdout, stderr } = await runGit('git pull', process.cwd());
      const hasChanges = !stdout.includes('Already up to date') && !stdout.includes('Already up-to-date');

      return res.json({
        status: true,
        updated: hasChanges,
        output: stdout,
        ...(stderr ? { detail: stderr } : {})
      });
    } catch (err) {
      return res.status(500).json({
        status: false,
        updated: false,
        message: err.message || 'Error al ejecutar git pull',
        output: err.stdout || '',
        detail: err.stderr || ''
      });
    }
  };

  // Rutas (endpoints) de la API
  app.get('/fix', controller);
  app.post('/fix', controller);
};