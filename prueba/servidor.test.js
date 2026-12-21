const test = require('node:test'), a = require('node:assert/strict'), { once } = require('node:events');
const { serve, create } = require('../servidor.js'), falso = require('./hevy-falso.js'), { addDays } = Motor;

// Con MOTOR=postgres, las mismas pruebas usan Postgres de verdad (PGlite) en vez de SQLite.
async function base_datos(t) {
  if (process.env.MOTOR !== 'postgres') return ':memory:';
  const { PGlite } = require('@electric-sql/pglite'), db = new PGlite(); for (const m of require('../almacen.js').SCHEMA) await db.exec(m);
  t.after(() => db.close());
  // PGlite tiene una sola conexión: se reparte por turnos, como haría un grupo de conexiones de tamaño 1.
  let tail = Promise.resolve(); const turn = () => { let free; const prev = tail; tail = new Promise(r => { free = r; }); return prev.then(() => free); };
  const connect = async () => { const free = await turn(); return { query: (q, a) => db.query(q, a), release: free }; };
  return { connect, end: async () => {}, query: async (q, a) => { const c = await connect(); try { return await c.query(q, a); } finally { c.release(); } } };
}
async function setup(t) {
  let clock = new Date(); const f = falso(); f.server.listen(0, '127.0.0.1'); await once(f.server, 'listening');
  const hv = 'http://127.0.0.1:' + f.server.address().port;
  const cfg = { baseUrl: '', clientId: 'id', clientSecret: 'secreto', key: 'ab'.repeat(32), db: await base_datos(t), contact: 'x', hevyWeb: hv, hevyApi: hv };
  // La dirección pública tiene que conocerse antes de crear la app: reserva un puerto libre.
  const probe = require('node:net').createServer().listen(0, '127.0.0.1'); await once(probe, 'listening'); const port = probe.address().port; probe.close(); await once(probe, 'close');
  const base = cfg.baseUrl = 'http://127.0.0.1:' + port, app = serve(cfg, () => clock);
  app.server.listen(port, '127.0.0.1'); await once(app.server, 'listening');
  t.after(() => { app.close(); f.server.closeAllConnections(); f.server.close(); });
  const login = async (id, inv = '') => {
    const r = await fetch(base + '/entrar?unirse=' + inv, { redirect: 'manual' }), jar = r.headers.get('set-cookie').split(';')[0];
    const href = (await (await fetch(r.headers.get('location'))).text()).match(new RegExp(`href="([^"]*code=c-${id}[^"]*)"`))[1];
    const c = await fetch(href, { redirect: 'manual', headers: { cookie: jar } }), s = c.headers.getSetCookie().find(x => x.startsWith('sesion=')).split(';')[0];
    const call = async (n, b, h = {}) => { const r = await fetch(base + '/api/' + n, b ? { method: 'POST', headers: { cookie: s, origin: base, 'content-type': 'application/json', ...h }, body: JSON.stringify(b) } : { headers: { cookie: s } }); return { status: r.status, d: await r.json() }; };
    const p = f.list.find(p => p.id === id);
    return Object.assign(call, { to: c.headers.get('location'), setup: () => call('perfil', { bodyweight: p.bodyweight, table: p.table, tz: 'Europe/Madrid', goal: 3, consent: true }) });
  };
  return { f, app, cfg, base, login, tick: d => { clock = new Date(+clock + d * 864e5); } };
}
const squat = r => r.d.strength.find(x => x.lift === 'squat').best.e1, bench = r => r.d.plan.routines[0].recs[0];
const until = async f => { for (let i = 0; i < 300; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 10)); } throw Error('no llegó'); };

test('acceso, perfil y rango desde Hevy', async t => {
  const { login, app } = await setup(t), x = await login('alex');
  a.equal((await x('estado')).d.me.ready, false);
  a.equal((await x('perfil', { bodyweight: 78, table: 'hombre' })).status, 400, 'sin consentimiento');
  a.equal((await app.store.workouts('uid-alex')).length, 0, 'no lee nada antes del permiso');
  const r = await x.setup(); a.equal(r.status, 200); a.equal(r.d.strength.filter(x => x.lift).length, 5); a.ok(squat(r) > 100); a.ok(r.d.rank.xp > 1000); a.equal(r.d.people, undefined);
});
test('liga: dos personas, sin filtrar datos privados', async t => {
  const { login } = await setup(t), x = await login('alex'); await x.setup();
  a.equal((await x('liga', { name: 'Garaje' })).status, 400, 'sin permiso de compartir');
  const { league } = (await x('liga', { name: 'Garaje', share: true })).d, y = await login('marta', league.code), inv = await fetch(league.link);
  a.match(league.link, /\/unirse\/[A-Z0-9]{8}$/); a.equal(inv.status, 200); a.match(await inv.text(), /og:image" content="http[^"]+\/invitacion\.jpg"/);
  a.equal(y.to, '/?unirse=' + league.code); await y.setup();
  const r = await y('unirse', { code: league.code.toLowerCase(), share: true }); a.equal(r.d.people.length, 2);
  const other = r.d.people.find(p => !p.me), s = JSON.stringify(other); a.equal(other.name, 'Álex');
  for (const k of ['best', 'base', 'next', 'gain', 'bodyweight', 'uid-', 'date']) a.ok(!s.includes(k), k);
  await x('salir-liga', {}); a.equal((await y('estado')).d.people.length, 1);
});
test('varias ligas: crear dos, cambiar entre ellas y salir de una sin perder la otra', async t => {
  const { login } = await setup(t), x = await login('alex'); await x.setup();
  const A = (await x('liga', { name: 'Garaje', share: true })).d.league, r2 = await x('liga', { name: 'Oficina', share: true }), B = r2.d.league;
  a.notEqual(A.code, B.code); a.equal(r2.d.league.name, 'Oficina', 'al crear, se mira la nueva'); a.deepEqual(r2.d.leagues.map(l => l.name), ['Garaje', 'Oficina']);
  const v = await x('ver-liga', { code: A.code }); a.equal(v.status, 200); a.equal(v.d.league.code, A.code); a.equal((await x('estado')).d.league.code, A.code, 'se recuerda');
  a.equal((await x('ver-liga', { code: 'NOEXISTE' })).status, 404);
  const y = await login('marta'); await y.setup(); await y('unirse', { code: B.code, share: true }); const yA = await y('unirse', { code: A.code, share: true });
  a.equal(yA.d.leagues.length, 2); a.equal(yA.d.people.length, 2);
  const l = await x('salir-liga', { code: A.code }); a.equal(l.d.league.code, B.code, 'pasa a la otra'); a.deepEqual(l.d.leagues.map(x => x.code), [B.code]);
  a.equal((await y('ver-liga', { code: A.code })).d.people.length, 1, 'la otra persona sigue en la primera');
  await x('salir-liga', { code: B.code }); const e = (await x('estado')).d; a.equal(e.league, undefined); a.equal(e.leagues, undefined);
});
test('aviso de entreno nuevo: exige firma, actualiza y respeta borrados', async t => {
  const { f, base, login, app } = await setup(t), x = await login('alex'); await x.setup(); const before = squat(await x('estado'));
  const now = new Date().toISOString();
  f.people.alex.push({ id: 'nuevo', start_time: now, updated_at: now, exercises: [{ exercise_template_id: f.ids.squat, sets: [{ type: 'normal', weight_kg: 125, reps: 5 }] }] });
  const raw = JSON.stringify({ type: 'workout.created', workoutId: 'nuevo', userId: 'uid-alex' }), post = s => fetch(base + '/hevy-webhook', { method: 'POST', body: raw, headers: { 'hevy-signature': s } });
  a.equal((await post('sha256=00')).status, 401); a.equal((await post(f.sign(raw))).status, 200); a.equal((await post(f.sign(raw))).status, 200);
  await until(async () => (await app.store.workouts('uid-alex')).some(w => w.id === 'nuevo'));
  a.ok(squat(await x('estado')) > before);
  f.deleted.alex = ['nuevo']; f.people.alex.pop(); await x('sincronizar', {}); a.equal(squat(await x('estado')), before);
});
test('token caducado: una sola renovacion aunque haya peticiones a la vez', async t => {
  const { f, login, app } = await setup(t), x = await login('alex'); await x.setup(); f.expire();
  const id = f.people.alex[0].id, raw = JSON.stringify({ type: 'workout.created', workoutId: id, userId: 'uid-alex' });
  await app.store.dropWorkout('uid-alex', id);
  const old = await app.store.tokens('uid-alex'); await app.store.saveTokens('uid-alex', { ...old, expires: 0 });
  const r = await Promise.all([x('sincronizar', {}), fetch(app.server && `http://127.0.0.1:${app.server.address().port}/hevy-webhook`, { method: 'POST', body: raw, headers: { 'hevy-signature': f.sign(raw) } })]);
  a.equal(r[0].status, 200); await until(async () => (await app.store.workouts('uid-alex')).some(w => w.id === id)); a.equal(f.st.refreshes, 1);
});
test('desconectar en Hevy borra los datos', async t => {
  const { f, login, app } = await setup(t), x = await login('alex'); await x.setup(); f.st.revoked.add('alex');
  a.equal((await x('sincronizar', {})).status, 401); a.equal(await app.store.user('uid-alex'), undefined); a.equal((await app.store.workouts('uid-alex')).length, 0);
});
test('un fallo de claves no borra a nadie', async t => {
  const { f, login, app } = await setup(t), x = await login('alex'); await x.setup(); f.expire(); f.st.badClient = true;
  a.equal((await x('sincronizar', {})).status, 502); a.ok(await app.store.user('uid-alex'));
});
test('cierre automatico de temporada con ganador y una sola clasificacion', async t => {
  const { f, login, tick } = await setup(t); let code, x;
  for (const p of f.list) { const c = await login(p.id); await c.setup(); if (!code) { x = c; code = (await c('liga', { name: 'L', share: true })).d.league.code; } else await c('unirse', { code, share: true }); }
  const d = (await x('estado')).d; a.equal(d.people.length, f.list.length); a.ok(d.people.every(p => !('division' in p)));
  tick(28); const [r, s] = (await Promise.all([x('estado'), x('estado')])).map(v => v.d);
  a.equal(r.league.ends, addDays(d.league.ends, 28));
  a.ok(r.league.last === null || f.list.some(p => p.name === r.league.last.first), 'sin puntos no hay ganador; si lo hay, es de la liga'); a.deepEqual(s.league, r.league);
});
test('iPhone: si Hevy vuelve a otro navegador, se confirma la cuenta y se entra sin la cookie', async t => {
  const { f, base, tick } = await setup(t), start = await fetch(base + '/entrar?unirse=ABC234', { redirect: 'manual' });
  const href = (await (await fetch(start.headers.get('location'))).text()).match(/href="([^"]*code=c-marta[^"]*)"/)[1].replaceAll('&amp;', '&');
  const back = await fetch(href, { redirect: 'manual', headers: { 'accept-language': 'es-ES,es;q=0.9' } }); // sin la cookie «acceso»
  a.equal(back.status, 200); const page = await back.text(); a.match(page, /Vas a entrar como <b>Marta<\/b>/); a.ok(!back.headers.getSetCookie().some(c => c.startsWith('sesion=')), 'no entra sin confirmar');
  const v = page.match(/name="v" value="([^"]+)"/)[1], post = (val, origin = base) => fetch(base + '/oauth/continuar', { method: 'POST', redirect: 'manual', headers: { origin, 'content-type': 'application/x-www-form-urlencoded' }, body: 'v=' + encodeURIComponent(val) });
  a.equal((await post(v, 'https://malo.example')).status, 403, 'otra web no puede enviar el formulario');
  a.match((await post(v.slice(0, -2) + 'xx')).headers.get('location'), /error=sesion/, 'vale manipulado');
  a.match((await post(v.replace(/^t\./, 's.'))).headers.get('location'), /error=sesion/, 'un state no sirve como vale de entrada');
  const ok = await post(v); a.equal(ok.status, 303); a.equal(ok.headers.get('location'), '/?unirse=ABC234'); const ses = ok.headers.getSetCookie().find(c => c.startsWith('sesion=')).split(';')[0];
  a.equal((await fetch(base + '/api/estado', { headers: { cookie: ses } })).status, 200);
  a.match((await fetch(base + '/oauth/callback?code=c-marta&state=' + encodeURIComponent(v), { redirect: 'manual' })).headers.get('location'), /error=sesion/, 'un vale de entrada no sirve como state');
  const old = Date.now; Date.now = () => old() + 11 * 60000; try { a.match((await post(v)).headers.get('location'), /error=sesion/, 'caduca a los 10 minutos'); } finally { Date.now = old; }
  const en = await fetch(href.replace('c-marta', 'c-alex'), { redirect: 'manual', headers: { 'accept-language': 'en-US' } }); a.match(await en.text(), /signing in as <b>Álex<\/b>/);
});
test('seguridad: origen, sesion, estado OAuth, archivos y borrado', async t => {
  const { login, base, app } = await setup(t), x = await login('alex'); await x.setup();
  a.equal((await x('borrar', {}, { origin: 'https://malo.example' })).status, 403); a.equal((await fetch(base + '/api/estado')).status, 401);
  a.match((await fetch(base + '/oauth/callback?code=c-alex&state=otro', { redirect: 'manual', headers: { cookie: 'acceso=bueno.' } })).headers.get('location'), /error=sesion/);
  for (const f of ['/.env', '/liga.db', '/servidor.js', '/ejemplo.js', '/insignias/../.env', '/package.json', '/render.yaml', '/insignias/x-640.webp', '/unirse/../.env', '/unirse/a/b', '/ejercicios/no-existe.webp', '/ejercicios/../servidor.js', '/ejercicios/bench-press.webp.js', '/../.env', '/constructor']) a.equal((await fetch(base + f)).status, 404, f);
  for (const f of ['/', '/demo', '/privacidad', '/app.js', '/estilo.css', '/movimiento.js', '/suelo.svg', '/idioma.js', '/compartir.js', '/privacy', '/salud', '/portada.jpg', '/insignias/coach-640.webp', '/insignias/iron-128.webp', '/api/demo', '/invitacion.jpg', '/invitar.js', '/unirse/ABC234', '/fotos.js', '/ejercicios/bench-press.webp', '/fuentes/anybody.woff2', '/fuentes/archivo.woff2', '/fuentes/OFL-anybody.txt', '/404.html']) a.equal((await fetch(base + f)).status, 200, f);
  // Lo que no existe tiene su página propia; la API sigue respondiendo con JSON. Las fuentes son propias y la seguridad no se relaja.
  const miss = await fetch(base + '/no-existe'), body = await miss.text(); a.equal(miss.status, 404); a.match(miss.headers.get('content-type'), /text\/html/); a.match(body, /Esta página no existe/); a.doesNotMatch(body, /\{\{/);
  const api = await fetch(base + '/api/no-existe'); a.equal(api.status, 404); a.match(api.headers.get('content-type'), /json/);
  a.equal((await fetch(base + '/fuentes/anybody.woff2')).headers.get('content-type'), 'font/woff2');
  const h = (await fetch(base + '/')).headers, csp = h.get('content-security-policy'); a.match(csp, /font-src 'self'/); a.match(csp, /script-src 'self'/); a.doesNotMatch(csp, /googleapis|gstatic|unsafe-eval/); a.match(csp, /object-src 'none'/);
  a.equal(h.get('x-frame-options'), 'DENY'); a.equal(h.get('cross-origin-opener-policy'), 'same-origin'); a.match(h.get('permissions-policy'), /camera=\(\)/);
  a.equal((await x('borrar', {})).status, 200); a.equal(await app.store.user('uid-alex'), undefined); a.equal((await x('estado')).status, 401);
});

test('recomendacion: solo cambia la rutina al confirmar, y respeta todo lo demas', async t => {
  const { f, login } = await setup(t), x = await login('alex'), r0 = await x.setup(), rec = bench(r0), R = f.routines.alex[0], old = structuredClone(R);
  a.equal(rec.action, 'up'); a.deepEqual(rec.sets[0], { kg: 80, reps: 6 }); a.equal(r0.d.plan.next, R.id); a.equal(f.st.puts.length, 0, 'leer no escribe');
  const b = { routine: R.id, index: 0, updated: r0.d.plan.routines[0].updated, sets: rec.sets };
  a.equal((await x('rutina', b)).status, 400); a.equal((await x('rutina', { ...b, confirm: true, sets: [{ kg: 5000, reps: 6 }] })).status, 400); a.equal((await x('rutina', { ...b, confirm: true, sets: rec.sets.slice(1) })).status, 409); a.equal(f.st.puts.length, 0);
  const r = await x('rutina', { ...b, confirm: true }); a.equal(r.status, 200); a.equal(f.st.puts.length, 1); a.equal(bench(r).same, true); a.equal(r.d.changes.length, 1);
  const clean = y => JSON.stringify(y.exercises.map(e => ({ ...e, pinned_notes: e.pinned_notes.map(n => n.content) }))), want = structuredClone(old); want.exercises[0].sets.filter(s => s.type === 'normal').forEach(s => { s.weight_kg = 80; });
  a.deepEqual(JSON.parse(clean(R)), JSON.parse(clean(want))); a.equal(f.st.puts[0].folder_id, 7); a.equal(R.title, old.title);
  const u = await x('deshacer', { id: r.d.changes[0].id }); a.equal(u.status, 200); a.deepEqual(JSON.parse(clean(R)), JSON.parse(clean(old))); a.equal((await x('deshacer', { id: r.d.changes[0].id })).status, 404);
});
test('si la rutina cambio en Hevy, no la pisa', async t => {
  const { f, login } = await setup(t), x = await login('alex'), r = await x.setup(), p = r.d.plan.routines[0]; f.routines.alex[0].updated_at = new Date().toISOString();
  const b = { routine: p.id, index: 0, updated: p.updated, sets: p.recs[0].sets, confirm: true }; a.equal((await x('rutina', b)).status, 409); a.equal(f.st.puts.length, 0);
  a.equal((await x('rutina', { ...b, updated: (await x('estado')).d.plan.routines[0].updated })).status, 200);
});
test('descartar una recomendacion y no tocar rutinas ajenas', async t => {
  const { f, login } = await setup(t), x = await login('alex'), r = await x.setup(), p = r.d.plan.routines[0];
  a.equal(bench(await x('descartar', { routine: p.id, index: 0 })).skipped, true); a.equal(f.st.puts.length, 0);
  a.equal((await x('rutina', { routine: f.routines.marta[0].id, index: 0, updated: 'x', sets: [{ kg: 1, reps: 1 }], confirm: true })).status, 404);
});
test('sin permiso de rutinas, lo demas funciona', async t => {
  const { f, login } = await setup(t); f.st.noRoutines = true; const r = await (await login('alex')).setup(); a.equal(r.status, 200); a.equal(r.d.plan.ok, false); a.ok(r.d.rank.xp > 0);
});
test('XP: sincronizar no la duplica, borrar un entreno no baja el rango y el objetivo nuevo no es retroactivo', async t => {
  const { f, login } = await setup(t), x = await login('alex'), one = (await x.setup()).d.rank; await x('sincronizar', {}); a.equal((await x('sincronizar', {})).d.rank.xp, one.xp);
  f.deleted.alex = f.people.alex.splice(-6).map(w => w.id); const two = (await x('sincronizar', {})).d; a.equal(two.rank.xp, one.xp); a.ok(two.last.date < new Date().toISOString());
  const p = f.list[0], r = await x('perfil', { bodyweight: p.bodyweight, table: p.table, goal: 2 }); a.equal(r.d.rank.xp, one.xp); a.equal(r.d.week.goal, 3); a.equal(r.d.week.nextGoal, 2);
});
test('subida de rango vista y descanso planificado', async t => {
  const { login } = await setup(t), x = await login('alex'), r = (await x.setup()).d; a.equal(r.rank.seen, -1); a.equal((await x('visto', {})).d.rank.seen, r.rank.i);
  a.equal((await x('descanso', {})).d.week.rest, true); a.equal((await x('descanso', {})).d.week.rest, false);
});
test('discos del gimnasio: se guardan, se validan y cambian el salto', async t => {
  const { login } = await setup(t), x = await login('alex'); await x.setup(); const p = { bodyweight: 78, table: 'hombre', goal: 3, unit: 'kg' };
  a.deepEqual((await x('estado')).d.me.gear, Piloto.GEAR.kg); a.equal((await x('perfil', { ...p, gear: { bar: 20, plates: [] } })).status, 400);
  const r = await x('perfil', { ...p, gear: { bar: 20, plates: [10, 20, 5] } }); a.deepEqual(r.d.me.gear, { bar: 20, plates: [20, 10, 5] }); a.equal(bench(r).sets[0].kg % 10, 0, 'solo pesos que se pueden montar');
  a.deepEqual((await x('perfil', { ...p, gear: { bar: 999, plates: [3] } })).d.me.gear.plates, [20, 10, 5], 'lo que no vale se ignora'); a.deepEqual((await x('perfil', { ...p, unit: 'lb' })).d.me.gear, Piloto.GEAR.lb);
});
test('demo: perfil de prueba e idioma sin guardar nada', async t => {
  const { f, base } = await setup(t), ask = async (b, origin = base) => { const r = await fetch(base + '/api/demo', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, d: await r.json() }; };
  const en = (await ask({ lang: 'en' })).d; a.match(en.plan.routines[0].title, /Push/); a.ok(en.plan.check.n >= 8 && en.plan.check.ok < en.plan.check.n);
  const lb = (await ask({ lang: 'en', profile: { bodyweight: 90, table: 'hombre', goal: 4, unit: 'lb' } })).d; a.equal(lb.me.unit, 'lb'); a.equal(lb.me.bodyweight, 90); a.equal((await ask({ lang: 'en' })).d.me.bodyweight, 78);
  a.equal((await ask({ profile: { bodyweight: 5 } })).status, 400); a.equal((await ask({}, 'https://malo.example')).status, 403); a.equal(f.st.paths.length, 0);
});
test('configuracion para publicar', () => {
  const { config } = require('../servidor.js'), e = { URL_PUBLICA: 'https://x.example', HEVY_CLIENT_ID: 'a', HEVY_CLIENT_SECRET: 'b', CONTACTO: 'c', CLAVE_DATOS: 'x'.repeat(44) };
  const c = config(e); a.match(c.key, /^[0-9a-f]{64}$/); a.equal(c.baseUrl, 'https://x.example'); a.equal(config(e).key, c.key); a.equal(config({ ...e, CLAVE_DATOS: 'ab'.repeat(32) }).key, 'ab'.repeat(32));
  a.throws(() => config({ ...e, CLAVE_DATOS: 'corta' }), /CLAVE_DATOS/); a.throws(() => config({ ...e, URL_PUBLICA: 'http://x.example' }), /https/);
  const { CLAVE_DATOS, ...sin } = e; a.match(config(sin).key, /^[0-9a-f]{64}$/); a.notEqual(config(sin).key, config({ ...sin, HEVY_CLIENT_SECRET: 'otro' }).key);
  a.equal(config({ ...e, CLAVE_DATOS: 'corta' }, true).ready, false); a.equal(config({ URL: 'https://n.example' }, true).ready, false); a.throws(() => config({ URL: 'https://n.example' }), /HEVY_CLIENT_ID/); a.equal(config({ ...e, URL_PUBLICA: '', URL: 'https://n.example/' }, true).baseUrl, 'https://n.example');
});
test('sin datos de Hevy: la demo funciona y la entrada avisa, sin tocar la base de datos', async () => {
  const { config } = require('../servidor.js'), pool = { query: () => { throw Error('base de datos'); }, connect: () => { throw Error('base de datos'); }, end: async () => {} }, app = create({ ...config({ URL: 'https://n.example' }, true), db: pool });
  const ask = (method, url, b = '{}') => app.handle({ method, url, headers: { origin: 'https://n.example', 'content-type': 'application/json' }, body: async () => Buffer.from(b), later: () => {} });
  a.equal((await ask('GET', '/entrar')).headers.location, '/?error=pendiente'); a.equal((await ask('POST', '/hevy-webhook')).status, 401); a.equal((await ask('GET', '/api/estado')).status, 401);
  const d = await ask('POST', '/api/demo'); a.equal(d.status, 200); a.equal(JSON.parse(d.body).people.length, 6); app.close();
});
test('dos copias de la app a la vez: una sola renovacion y nadie pierde su cuenta', async t => {
  const { f, login, app, cfg } = await setup(t), x = await login('alex'); await x.setup(); f.expire();
  // Las dos comparten los datos, como dos copias de una función.
  const twin = require('../hevy.js')(cfg, app.store), mine = require('../hevy.js')(cfg, app.store);
  await Promise.all([twin, mine, twin].map(h => h.events('uid-alex', '2000-01-01T00:00:00Z'))); a.equal(f.st.refreshes, 1); a.ok(await app.store.user('uid-alex'));
  a.ok(await app.store.lock('k', 50)); a.equal(await app.store.lock('k', 50), null); await new Promise(r => setTimeout(r, 70)); const l = await app.store.lock('k', 5000); a.ok(l, 'un candado olvidado caduca'); await app.store.unlock('k', 'otro'); a.equal(await app.store.lock('k', 50), null); await app.store.unlock('k', l); a.ok(await app.store.lock('k', 50));
});
test('repaso diario: pone al dia a los atrasados y borra a quien se desconecto', async t => {
  const { f, login, app, tick } = await setup(t); for (const id of ['alex', 'marta']) await (await login(id)).setup();
  f.deleted.alex = [f.people.alex.at(-1).id]; f.people.alex.pop(); const n = (await app.store.workouts('uid-alex')).length; await app.sweep(); a.equal((await app.store.workouts('uid-alex')).length, n, 'aun no toca');
  f.st.revoked.add('marta'); tick(1); await app.sweep(); a.equal((await app.store.workouts('uid-alex')).length, n - 1); a.equal(await app.store.user('uid-marta'), undefined);
});
test('historial largo: muchas paginas, sin perder ni repetir entrenos', async t => {
  const { f, login, app } = await setup(t), w = f.people.alex[0], day = Date.now() - 864e5 * 200; f.people.alex.length = 0;
  for (let i = 0; i < 437; i++) { const at = new Date(day + i * 36e5).toISOString(); f.people.alex.push({ ...w, id: 'w' + i, start_time: at, updated_at: at }); }
  await (await login('alex')).setup(); const l = await app.store.workouts('uid-alex'); a.equal(l.length, 437); a.equal(new Set(l.map(w => w.id)).size, 437);
});
test('las migraciones de Netlify son el mismo esquema que usa la app', () => {
  const dir = require('node:path').join(__dirname, '../netlify/database/migrations'), fs = require('node:fs');
  a.deepEqual(fs.readdirSync(dir).sort().map(f => fs.readFileSync(require('node:path').join(dir, f), 'utf8').replace(/\r\n/g, '\n')), require('../almacen.js').SCHEMA);
});
test('miniaturas: solo direcciones https de Hevy, y en las recomendaciones', async t => {
  const { f, login } = await setup(t), d = (await (await login('alex')).setup()).d, th = d.plan.thumbs;
  a.deepEqual(Object.values(th), ['https://img.example/banca.png']); a.deepEqual(d.plan.kinds[f.ids.bench], ['barbell', 'chest']); a.deepEqual(d.plan.kinds[f.ids.row], ['barbell', 'upper_back']); a.equal(th[f.ids.bench], 'https://img.example/banca.png'); a.equal(bench({ d }).t, f.ids.bench);
});
test('demo: completa, inventada y sin tocar Hevy', async t => {
  const { f, base } = await setup(t), d = await (await fetch(base + '/api/demo')).json(); a.equal(d.demo, true); a.equal(d.missions.length, 3); a.equal(d.people.length, 6); a.equal(f.st.paths.length, 0);
  a.deepEqual([...new Set(d.plan.routines.flatMap(r => r.recs).map(r => r.action))].sort(), ['down', 'none', 'reps', 'up']);
});

test('aplicar todos: una sola escritura, un cambio por ejercicio, y cada uno se deshace aunque haya otros despues', async t => {
  const { f, login } = await setup(t), x = await login('alex'), r0 = await x.setup(), R = f.routines.alex[0], old = structuredClone(R), p = r0.d.plan.routines.find(r => r.id === R.id);
  const list = p.recs.filter(y => y.sets && !y.same && !y.skipped).map(y => y.index), b = { routine: R.id, index: list, updated: p.updated };
  a.ok(list.length >= 1, 'hay cambios pendientes');
  a.equal((await x('todo', b)).status, 400); a.equal((await x('todo', { ...b, confirm: true, updated: 'otra' })).status, 409); a.equal((await x('todo', { ...b, confirm: true, index: [999] })).status, 409); a.equal(f.st.puts.length, 0);
  const r = await x('todo', { ...b, confirm: true }); a.equal(r.status, 200); a.equal(f.st.puts.length, 1); a.equal(r.d.changes.length, list.length);
  a.ok(r.d.plan.routines.find(y => y.id === R.id).recs.filter(y => list.includes(y.index)).every(y => y.same), 'la rutina queda como se recomendo');
  for (const c of r.d.changes) a.equal((await x('deshacer', { id: c.id })).status, 200);
  const clean = y => JSON.stringify(y.exercises.map(e => ({ ...e, pinned_notes: e.pinned_notes.map(n => n.content) })));
  a.deepEqual(JSON.parse(clean(R)), JSON.parse(clean(old)));
});
