'use strict';

const { exec } = require('node:child_process');
const path = require('node:path');

// Configuración: se puede sobrescribir con variables de entorno
const REPO_DIR = "Yume-Rest";
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || ''; // ghp_xxx
const REPO_URL = process.env.GIT_REPO_URL || 'https://github.com/Dev-lxyz/Yume-Rest.git';     // https://github.com/user/repo.git
const BRANCH = process.env.GIT_BRANCH || 'main';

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
  app.get('/owner/gitpull', async (req, res) => {
    try {
      // 1️⃣ Si hay token y URL, configurar remote con autenticación
      if (GITHUB_TOKEN && REPO_URL) {
        const authUrl = REPO_URL.replace(
          'https://',
          `https://${GITHUB_TOKEN}@`
        );
        await runGit(`git remote set-url origin ${authUrl}`, REPO_DIR);
      }

      // 2️⃣ Ejecutar git pull
      const { stdout, stderr } = await runGit(`git pull origin ${BRANCH}`, REPO_DIR);

      // 3️⃣ Detectar si hubo cambios
      const hasChanges = !stdout.includes('Already up to date') &&
                         !stdout.includes('Already up-to-date');

      return res.json({
        status: true,
        updated: hasChanges,
        branch: BRANCH,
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
  });
};