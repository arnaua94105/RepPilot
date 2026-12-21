const test = require('node:test'), a = require('node:assert/strict');
require('../motor.js'); require('../rangos.js'); require('../piloto.js');
const { addDays } = Motor, T = '2026-12-20'; // domingo
const S = (kg, reps, o = {}) => ({ type: 'normal', weight_kg: kg, reps, ...o });
const W = (date, sets, o = {}) => ({ id: date + (o.t || ''), date, routine: 'r' in o ? o.r : 'R', title: 'Empuje', exercises: [{ t: o.t || 'B', title: 'Press banca', lift: o.lift, sets }] });
const X = (o = {}) => ({ exercise_template_id: 'B', title: 'Press banca', index: 0, sets: [{ type: 'warmup', weight_kg: 40, reps: 10 }, ...[0, 1, 2].map(() => ({ type: 'normal', weight_kg: 75, reps: null, rep_range: { start: 8, end: 12 } }))], ...o });
const R = (workouts, o = {}) => Piloto.recommend({ x: X(), workouts, today: T, type: 'weight_reps', equipment: 'barbell', routine: 'R', ...o });
const three = (kg, r, o) => (Array.isArray(r) ? r : [r, r, r]).map(n => S(kg, n, o));

test('progresion doble: el ejemplo 75x12 pasa a 77,5x8', () => {
  const r = R([W('2026-12-10', three(75, [12, 11, 11])), W('2026-12-17', three(75, 12))]);
  a.equal(r.action, 'up'); a.deepEqual(r.sets, [8, 8, 8].map(reps => ({ kg: 77.5, reps }))); a.equal(r.trend, 'sube');
});
test('sin llegar al maximo se mantiene el peso y sube una repeticion', () => {
  const r = R([W('2026-12-10', three(75, [10, 9, 8])), W('2026-12-17', three(75, [11, 10, 12]))]);
  a.equal(r.action, 'reps'); a.deepEqual(r.sets.map(s => [s.kg, s.reps]), [[75, 12], [75, 11], [75, 12]]);
});
test('no inventa: pocos datos, tiempo o ficha desconocida', () => {
  a.equal(R([]).code, 'few'); a.equal(R([W('2026-12-17', three(75, 12))]).code, 'few');
  const h = [W('2026-12-10', three(75, 12)), W('2026-12-17', three(75, 12))];
  a.equal(R(h, { type: 'duration' }).code, 'type'); a.equal(R(h, { type: undefined }).code, 'type'); a.equal(R([]).sets, null);
});
test('el calentamiento y las series descendentes no cuentan', () => {
  const h = [W('2026-12-10', three(75, 10)), W('2026-12-17', [S(40, 12, { type: 'warmup' }), ...three(75, 12), S(50, 4, { type: 'dropset' })])];
  a.equal(R(h).action, 'up'); a.equal(R(h).sets.length, 3);
});
test('series sin completar, bajada, dos bajadas, estancamiento y parada larga', () => {
  a.equal(R([W('2026-12-10', three(75, 12)), W('2026-12-17', three(75, [12, 12]))]).code, 'sets');
  a.equal(R([W('2026-12-10', three(75, 11)), W('2026-12-17', three(75, [8, 8, 8]))]).code, 'drop');
  const d2 = R([W('2026-12-03', three(80, 11)), W('2026-12-10', three(80, 8)), W('2026-12-17', three(72.5, 8))]); a.equal(d2.code, 'drop2'); a.equal(d2.sets[0].kg, 65);
  const st = R(['2026-11-26', '2026-12-03', '2026-12-10', '2026-12-17'].map(d => W(d, three(75, 9)))); a.equal(st.code, 'stall'); a.equal(st.sets[0].kg, 67.5); a.ok(st.options.length);
  a.equal(R([W('2026-10-01', three(75, 12)), W('2026-10-08', three(75, 12))]).code, 'break');
});
test('RPE al limite: repite una vez y luego sube', () => {
  const h = [W('2026-12-10', three(75, 11)), W('2026-12-17', three(75, 12, { rpe: 10 }))];
  a.equal(R(h).code, 'rpe'); a.equal(R([...h, W('2026-12-19', three(75, 12, { rpe: 10 }))]).action, 'up');
});
test('mancuernas ligeras, ayuda, peso corporal y libras', () => {
  const full = (kg, r = 12) => [W('2026-12-10', three(kg, r)), W('2026-12-17', three(kg, r))];
  a.equal(R(full(10), { equipment: 'dumbbell' }).code, 'bigstep'); a.equal(R(full(10, 14), { equipment: 'dumbbell' }).sets[0].kg, 12);
  a.equal(R(full(20), { type: 'bodyweight_assisted_reps', equipment: 'machine' }).sets[0].kg, 15);
  const bw = R(full(null), { type: 'reps_only', equipment: 'none' }); a.deepEqual(bw.sets[0], { kg: null, reps: 13 });
  const lb = R(full(165 * Piloto.LB), { unit: 'lb' }); a.ok(Math.abs(lb.sets[0].kg / Piloto.LB - 170) < .01);
});
test('solo recomienda pesos que se pueden montar con los discos que hay', () => {
  const full = kg => [W('2026-12-10', three(kg, 12)), W('2026-12-17', three(kg, 12))], big = { bar: 20, plates: [20, 10, 5, 2.5] }, up = (kg, gear) => R(full(kg), { gear, x: X({ sets: [0, 1, 2].map(() => ({ type: 'normal', weight_kg: kg, reps: null, rep_range: { start: 8, end: 12 } })) }) }).sets[0].kg;
  a.equal(up(80), 82.5); a.equal(up(80, big), 85); a.equal(up(77.5, big), 80); a.equal(R(full(80), { gear: big }).step, 5);
  const stall = ['2026-11-26', '2026-12-03', '2026-12-10', '2026-12-17'].map(d => W(d, three(80, 9))); a.equal(R(stall, { gear: big }).sets[0].kg, 70);
  const bar = ['2026-11-26', '2026-12-03', '2026-12-10', '2026-12-17'].map(d => W(d, three(20, 9))); a.equal(R(bar).code, 'floor'); a.equal(R(bar).sets[0].kg, 20);
  a.equal(R(full(50), { gear: { bar: 20, plates: [20, 10] } }).code, 'bigstep', 'un salto de 20 kg es demasiado');
});
test('aciertos: cuenta solo las subidas que tocaban, con lo que se sabia ese dia', () => {
  const day = i => addDays('2026-10-01', i * 4), log = [[75, 12], [75, 12], [77.5, 8], [77.5, 12], [80, 6], [80, 12], [90, 8], [90, 9]], ws = log.map(([kg, n], i) => W(day(i), three(kg, n))), card = () => ({ type: 'weight_reps', equipment: 'barbell' });
  const c = Piloto.check([{ id: 'R', exercises: [X()] }], ws, { unit: 'kg', card }); a.deepEqual(c.list.map(x => [x.kg, x.ok]), [[80, false], [77.5, true]]); a.equal(c.n, 2); a.equal(c.ok, 1);
  a.equal(Piloto.check([{ id: 'R', exercises: [X()] }], ws.slice(0, 2), { unit: 'kg', card }).n, 0);
});
// Rutina con una serie por fila: [kg, reps fijas] o [kg, [mín, máx]].
const RX = rows => X({ sets: rows.map(([kg, r]) => ({ type: 'normal', weight_kg: kg, reps: Array.isArray(r) ? null : r, rep_range: Array.isArray(r) ? { start: r[0], end: r[1] } : null })) });
const KR = r => r.sets.map(s => [s.kg, s.reps]);
test('top set + back-off: cada grupo de peso progresa por su cuenta y con su propio rango', () => {
  const x = RX([[100, [4, 6]], [80, [8, 10]], [80, [8, 10]]]), prev = W('2026-12-10', [S(100, 5), S(80, 9), S(80, 9)]);
  const part = R([prev, W('2026-12-17', [S(100, 6), S(80, 9), S(80, 8)])], { x });
  a.equal(part.code, 'part'); a.deepEqual(KR(part), [[102.5, 4], [80, 10], [80, 9]], 'sube solo el top set; los back-off no se igualan');
  const all = R([prev, W('2026-12-17', [S(100, 6), S(80, 10), S(80, 10)])], { x });
  a.equal(all.action, 'up'); a.deepEqual(KR(all), [[102.5, 4], [82.5, 8], [82.5, 8]], 'cada serie vuelve al mínimo de su propio rango');
  const straight = R([W('2026-12-10', three(75, 10)), W('2026-12-17', three(75, [12, 12, 11]))]);
  a.equal(straight.action, 'reps', 'series iguales: no sube una sola'); a.ok(straight.sets.every(s => s.kg === 75));
});
test('sin saltos bruscos: como mucho un 10 % por serie sobre la rutina', () => {
  const x = RX([[50, 8], [50, 8]]), r = R([W('2026-12-10', [S(65, 7), S(65, 7)]), W('2026-12-17', [S(65, 7), S(65, 7)])], { x });
  a.equal(r.code, 'cap'); a.deepEqual(KR(r), [[55, 8], [55, 8]], 'de 50 a 55, no a 65');
  a.ok(r.sets.every(s => s.kg <= 50 * 1.1 + 1e-9));
});
test('no copia la serie 1 cuando falta la 2: esa se queda como en la rutina', () => {
  const x = RX([[50, 8], [50, 8]]), r = R([W('2026-12-10', [S(50, 8), S(50, 8)]), W('2026-12-17', [S(52.5, 7)])], { x });
  a.equal(r.code, 'sets'); a.deepEqual(KR(r), [[52.5, 8], [50, 8]]);
});
test('un peso nunca queda por debajo de cero', () => { const r = R([W('2026-12-10', three(2.5, 3)), W('2026-12-17', three(2.5, 3))]); a.ok(r.sets.every(s => s.kg > 0)); });
test('siguiente rutina: la que lleva mas tiempo sin hacerse', () => {
  const rs = ['A', 'B', 'C'].map(id => ({ id, exercises: [1] })), ws = [W('2026-12-18', [], { r: 'A' }), W('2026-12-12', [], { r: 'B' }), W('2026-06-01', [], { r: 'C' })];
  a.equal(Piloto.nextRoutine(rs, ws, T), 'B'); a.equal(Piloto.nextRoutine([], ws, T), null);
});
test('fuerza: nivel, siguiente objetivo y marca dudosa', () => {
  const ok = Piloto.strength([W('2026-12-10', [S(80, 1)], { lift: 'bench' })], 80, 'hombre')[0]; a.equal(ok.level, 2); a.equal(ok.next, 96);
  const odd = Piloto.strength([W('2026-12-10', [S(80, 1)], { lift: 'bench' }), W('2026-12-17', [S(300, 1)], { lift: 'bench' })], 80, 'hombre')[0];
  a.equal(odd.best.e1, 80); a.equal(odd.review, true); a.equal(odd.max.kg, 80);
  a.equal(Piloto.strength([W('2026-12-10', [S(20, 15)], { t: 'Z' })], 80, 'hombre')[0].level, undefined);
});

const { RANKS, XP, rankOf, awards, missions, records } = Rangos, MON = '2026-11-23';
const weeks = (n, goal = 3, rest = []) => Array.from({ length: n }, (_, i) => ({ monday: addDays(MON, i * 7), goal, rest: rest.includes(i) ? 1 : 0 }));
const train = (n, per = 3, skip = []) => Array.from({ length: n }, (_, i) => skip.includes(i) ? [] : Array.from({ length: per }, (_, d) => W(addDays(MON, i * 7 + d), three(50, 10)))).flat();
const total = (w, k, today = '2027-03-01') => awards(w, k, today, '2099-01-01').list;
test('rangos: limites exactos', () => {
  a.deepEqual([0, 499, 500, 1499, 1500, 3500, 7000, 12000, 20000, 29999, 30000, 99999].map(x => RANKS[rankOf(x).i].id), ['iron', 'iron', 'bronze', 'bronze', 'silver', 'gold', 'platinum', 'diamond', 'bodybuilder', 'bodybuilder', 'coach', 'coach']);
  a.equal(rankOf(1000).pct, 50); a.equal(rankOf(1000).left, 500); a.equal(rankOf(30000).pct, 100);
});
test('XP: entrenar todos los dias no da mas que cumplir el objetivo', () => {
  const s = l => l.reduce((x, y) => x + y.amount, 0); a.equal(s(total(train(1, 7), weeks(1))), s(total(train(1, 3), weeks(1)))); a.equal(s(total(train(1, 3), weeks(1))), 450);
});
test('XP: mismo dia repetido y entrenos vacios no suman', () => {
  const w = W(MON, three(50, 10)); a.equal(total([w, { ...w, id: 'copia' }], weeks(1)).length, 1); a.equal(total([W(MON, [S(50, 10)])], weeks(1)).length, 0);
});
test('racha: cada cuatro semanas, el descanso planificado no la rompe', () => {
  const streaks = l => l.filter(x => x.kind === 'streak').length;
  a.equal(streaks(total(train(8), weeks(8)).filter(Boolean)), 2); a.equal(streaks(total(train(5, 3, [2]), weeks(5))), 0); a.equal(streaks(total(train(5, 3, [2]), weeks(5, 3, [2]))), 1);
});
test('claves unicas y mismo resultado siempre', () => { const l = total(train(8), weeks(8)); a.equal(new Set(l.map(x => x.key)).size, l.length); a.deepEqual(l, total(train(8).reverse(), weeks(8))); });
test('records: hace falta historial y un salto raro se confirma', () => {
  const d = i => addDays(MON, i * 3), r = kgs => records(kgs.map((k, i) => W(d(i), [S(k, 5)]))).length;
  a.equal(r([50, 60]), 0); a.equal(r([50, 50, 52.5]), 1); a.equal(r([50, 50, 50.2]), 0); a.equal(r([50, 50, 90]), 0); a.equal(r([50, 50, 90, 90]), 1); a.equal(r([50, 50, 90, 50, 52.5]), 1);
});
test('misiones: tres por semana y ninguna pide mas dias que dos', () => {
  for (let i = 0; i < 4; i++) { const m = missions(train(6), addDays(MON, i * 7)); a.equal(m.length, 3); a.ok(m.every(x => x.n <= x.goal)); }
});
