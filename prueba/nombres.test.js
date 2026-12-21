const test = require('node:test'), a = require('node:assert/strict');
require('../nombres.js');
test('nombres de Hevy en español: base y material, y lo desconocido se queda igual', () => {
  a.equal(Nombres.es('Bench Press (Barbell)'), 'Press de Banca (Barra)');
  a.equal(Nombres.es('Single Arm Triceps Pushdown (Cable)'), 'Extensión de Tríceps a un Brazo (Cable)');
  a.equal(Nombres.es('Shoulder Press (Machine Plates)'), 'Press de Hombros (Máquina de Discos)');
  a.equal(Nombres.es('Push-Ups'), 'Flexiones'); a.equal(Nombres.es('T Bar Row'), 'Remo en T');
  a.equal(Nombres.es('Curl Martillo (Mancuerna)'), 'Curl Martillo (Mancuerna)', 'ya en español');
  a.equal(Nombres.es('Weird Thing (Barbell)'), 'Weird Thing (Barbell)', 'desconocido'); a.equal(Nombres.es('Bench Press (Rare Gear)'), 'Bench Press (Rare Gear)');
  a.equal(Nombres.es(''), '');
});
