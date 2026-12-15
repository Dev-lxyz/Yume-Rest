'use strict';

const { spawn } = require('node:child_process');
const path = require('node:path');

module.exports = function (app) {
  app.get('/owner/restart', async (req, res) => {
    try {
      // Responder antes de salir para que el cliente reciba el OK
      res.json({
        status: true,
        message: 'Reiniciando el servidor... espera a que la api se reinicie.'
      });

      // Dar tiempo a que la respuesta se envíe
      setTimeout(() => {
        const child = spawn(process.argv[0], process.argv.slice(1), {
          detached: true,
          stdio: 'inherit',
          cwd: process.cwd()
        });
        child.unref();
        process.exit(0);
      }, 1000);
    } catch (error) {
      return res.status(500).json({
        status: false,
        message: error.message || 'Se ha producido un problema.'
      });
    }
  });
};