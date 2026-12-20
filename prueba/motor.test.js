const test = require('node:test'), a = require('node:assert/strict');
require('../motor.js'); require('./datos.js');
const S = '2026-11-30', M = Motor;
const W = (date, weight_kg, reps = 1, lift = 'bench', type = 'normal') => ({ id: date, date, exercises: [{ lift, sets: [{ type, weight_kg, reps }] }] });
const P = (workouts, o = {}) => ({ bodyweight: 80, table: 'hombre', workouts, ...o });
const bench = (p, until = '2026-12-27') => M.evaluate(p, S, until).lifts.find(l => l.lift === 'bench');
test('e1RM: formula y series excluidas', () => {
  a.equal(M.e1rm({ type: 'normal', weight_kg: 100, reps: 1 }), 100);
  a.ok(Math.abs(M.e1rm({ type: 'normal', weight_kg: 90, reps: 5 }) - 105) < 1e-9);
  a.equal(M.e1rm({ type: 'warmup', weight_kg: 100, reps: 5 }), 0);
  a.equal(M.e1rm({ type: 'normal', weight_kg: 40, reps: 20 }), 0);
});
test('rango: limites exactos y tope', () => {
  a.equal(M.level(48, 80, 'hombre', 'bench'), 1); a.equal(Math.floor(M.level(47.9, 80, 'hombre', 'bench')), 0);
  a.equal(M.level(500, 80, 'hombre', 'bench'), 5);
});
test('rango general: pide tres ejercicios', () => a.equal(M.evaluate(P([W('2026-11-20', 100)]), S, '2026-12-27').rank, null));
test('salto >15 %: no cuenta hasta confirmarlo otro dia', () => {
  const one = [W('2026-11-20', 100), W('2026-12-01', 102), W('2026-12-08', 125)];
  a.equal(bench(P(one)).best, 102); a.equal(bench(P(one)).review, true);
  const two = bench(P([...one, W('2026-12-15', 122)]));
  a.equal(two.best, 125); a.equal(two.review, false);
  a.equal(bench(P([...one, W('2026-12-08', 125)])).best, 102, 'mismo dia no confirma');
});
test('una errata no borra la marca buena del mismo dia', () => {
  const r = bench(P([W('2026-11-20', 100), W('2026-12-01', 105), W('2026-12-01', 300)]));
  a.equal(r.best, 105); a.equal(r.review, true);
});
test('puntos: tope por ejercicio, sin base no puntua, bajar no resta', () => {
  a.equal(bench(P([W('2026-11-20', 100), W('2026-12-01', 114)])).points, 80);
  a.equal(bench(P([W('2026-12-01', 114)])).points, 0);
  const d = bench(P([W('2026-11-20', 100), W('2026-12-01', 80)])); a.equal(d.points, 0); a.equal(d.best, 100);
});
test('constancia: maximo tres dias por semana', () => {
  const ws = ['01', '02', '03', '04', '05'].map(d => W('2026-12-' + d, 50));
  a.equal(M.evaluate(P(ws), S, '2026-12-27').steady, 15);
});
test('la fecha de corte oculta entrenos futuros', () => a.equal(bench(P([W('2026-11-20', 100), W('2026-12-20', 105)]), '2026-12-13').gain, 0));
test('cierre: gana quien mas puntua; sin rivales o sin puntos no hay ganador', () => {
  a.deepEqual(M.closeSeason([{ id: 'a', points: 2 }, { id: 'b', points: 9 }, { id: 'c', points: 5 }]), { first: 'b' });
  a.equal(M.closeSeason([{ id: 'a', points: 9 }]), null); a.equal(M.closeSeason([{ id: 'a', points: 0 }, { id: 'b', points: 0 }]), null);
});
test('muestra: hay variedad de rangos y la principiante supera a la mas fuerte', () => {
  const r = Object.fromEntries(Datos.people.map(p => [p.id, M.evaluate(p, S, '2026-12-20')]));
  console.log(Object.entries(r).map(([k, v]) => `${k} ${M.RANKS[v.rank]} ${v.level.toFixed(2)} m${v.improve}+c${v.steady} rev:${v.review}`).join('\n'));
  a.ok(new Set(Object.values(r).map(v => v.rank)).size >= 4); a.ok(r.lucia.points > r.noa.points); a.deepEqual(r.dani.review, ['bench']);
});
