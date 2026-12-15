'use strict';

const { exec } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const REPO_DIR = path.resolve(process.cwd(), process.env.GIT_REPO_DIR || '');
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const REPO_URL = process.env.GIT_REPO_URL || 'https://github.com/Dev-lxyz/Yume-Rest.git';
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
  console.log('[gitpull] registrando rutas GET/POST /fix');
  console.log('[gitpull] REPO_DIR:', REPO_DIR, '| exists:', fs.existsSync(REPO_DIR));

  const handler = async (req, res) => {
    console.log(`[gitpull] petición recibida (${req.method} ${req.originalUrl})`);
    try {
      if (!fs.existsSync(REPO_DIR)) {
        return res.status(500).json({
          status: false,
          updated: false,
          message: `REPO_DIR no existe: ${REPO_DIR}`
        });
      }

      if (GITHUB_TOKEN && REPO_URL) {
        const authUrl = REPO_URL.replace('https://', `https://${GITHUB_TOKEN}@`);
        await runGit(`git remote set-url origin ${authUrl}`, REPO_DIR);
      }

      const { stdout, stderr } = await runGit(`git pull origin ${BRANCH}`, REPO_DIR);
      const hasChanges = !stdout.includes('Already up to date') && !stdout.includes('Already up-to-date');

      return res.json({
        status: true,
        updated: hasChanges,
        branch: BRANCH,
        repoDir: REPO_DIR,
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

  app.get('/fix', handler);
  app.post('/fix', handler);
};