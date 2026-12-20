// Repite las pruebas del servidor con Postgres, la base de datos que usa Netlify.
const r = require('node:child_process').spawnSync(process.execPath, ['--test', require('node:path').join(__dirname, 'servidor.test.js')], { stdio: 'inherit', env: { ...process.env, MOTOR: 'postgres' } });
process.exit(r.status ?? 1);
