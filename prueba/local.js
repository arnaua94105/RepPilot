// Prueba todo en tu ordenador con un Hevy simulado: node prueba/local.js
const { create } = require('../servidor.js'), falso = require('./hevy-falso.js');
falso().server.listen(4180, '127.0.0.1');
create({ baseUrl: 'http://localhost:4173', clientId: 'id', clientSecret: 'secreto', key: 'ab'.repeat(32), db: ':memory:', contact: 'prueba@example.com', badges: process.env.INSIGNIAS === 'hevy' ? 'insignias-hevy' : 'insignias', hevyWeb: 'http://127.0.0.1:4180', hevyApi: 'http://127.0.0.1:4180' })
  .server.listen(4173, 'localhost', () => console.log('http://localhost:4173'));
