const { exec } = require('child_process');

app.get('/fix', (req, res) => {
  // para que nadie más lo use, ponle una clave
  if (req.query.key !== 'nexus123') {
    return res.status(403).json({ error: 'sin permiso pe' });
  }

  console.log('🔄 Haciendo git pull...');

  exec('git pull origin main', (error, stdout, stderr) => {
    console.log(stdout);
    console.log(stderr);

    if (error) {
      return res.json({ ok: false, error: error.message, out: stdout, err: stderr });
    }

    res.json({ ok: true, msg: 'Cambios traidos de GitHub', out: stdout });

    // reinicia solo para que agarre el codigo nuevo
    setTimeout(() => {
      console.log('🔁 Reiniciando para aplicar cambios...');
      process.exit(0);
    }, 1000);
  });
});