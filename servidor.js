// Servidor de REP PILOT. Uso: node servidor.js (lee la configuración de .env)
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { randomBytes, createHash } = require('node:crypto');
require('./motor.js'); require('./rangos.js'); require('./piloto.js');
const almacen = require('./almacen.js'), hevyClient = require('./hevy.js'), { reduce, localDate } = hevyClient, ejemplo = require('./ejemplo.js');
const { addDays, evaluate, closeSeason, RULES } = Motor, { monday, rankOf, XP } = Rangos, KEEP_DAYS = 365;
const FILES = { '/': 'app.html', '/demo': 'app.html', '/privacidad': 'privacidad.html', '/privacy': 'privacy.html', '/motor.js': 0, '/rangos.js': 0, '/estilo.css': 0, '/movimiento.js': 0, '/suelo.svg': 0, '/idioma.js': 0, '/compartir.js': 0, '/portada.jpg': 0, '/app.js': 0 };
const BADGE = new RegExp(`^/insignias/((?:${Rangos.RANKS.map(r => r.id).join('|')})-(?:128|640)\.webp)$`);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const fail = (status, message) => Object.assign(new Error(message), { status });
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// Acepta 64 cifras hexadecimales o cualquier secreto largo, como los que generan los alojamientos.
const secretKey = k => /^[0-9a-f]{64}$/i.test(k || '') ? k : (k || '').length >= 32 ? createHash('sha256').update(k).digest('hex') : '';
function config(e = process.env) {
  const c = { port: +(e.PORT || 4173), host: e.HOST || '127.0.0.1', baseUrl: (e.URL_PUBLICA || e.RENDER_EXTERNAL_URL || '').replace(/\/$/, ''), clientId: e.HEVY_CLIENT_ID, clientSecret: e.HEVY_CLIENT_SECRET, key: secretKey(e.CLAVE_DATOS), db: e.BASE_DATOS || path.join(__dirname, 'liga.db'), contact: e.CONTACTO, badges: e.INSIGNIAS === 'hevy' ? 'insignias-hevy' : 'insignias', hevyWeb: e.HEVY_WEB || 'https://hevy.com', hevyApi: e.HEVY_API || 'https://api.hevyapp.com' };
  const missing = Object.entries({ URL_PUBLICA: c.baseUrl, HEVY_CLIENT_ID: c.clientId, HEVY_CLIENT_SECRET: c.clientSecret, CLAVE_DATOS: c.key, CONTACTO: c.contact }).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) throw new Error('Faltan datos en .env: ' + missing.join(', '));
  if (!/^https:\/\//.test(c.baseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(c.baseUrl)) throw new Error('URL_PUBLICA debe empezar por https://');
  return c;
}

function create(cfg, now = () => new Date()) {
  const store = almacen(cfg.db, cfg.key), hevy = hevyClient(cfg, store), secure = cfg.baseUrl.startsWith('https') ? '; Secure' : '', syncing = new Map(), closing = new Map(), writing = new Set();
  const today = tz => localDate(now(), tz);

  function save(u, w) { const r = reduce(w, u.tz); r.date < addDays(today(u.tz), -KEEP_DAYS) ? store.dropWorkout(u.id, r.id) : store.putWorkout(u.id, r); }
  // Trae altas, cambios y borrados desde la última vez. Si la persona se desconectó en Hevy, borra sus datos.
  function sync(id, full = false) {
    if (!syncing.has(id)) syncing.set(id, (async () => {
      const u = store.user(id); if (!u?.bodyweight) return; // sin perfil aceptado no se lee nada
      const at = new Date(now() - 60000).toISOString(), oldest = addDays(today(u.tz), -KEEP_DAYS);
      try {
        const events = await hevy.events(id, full || !u.synced ? oldest + 'T00:00:00Z' : u.synced);
        if (!store.user(id)) return;
        for (const e of events.reverse()) e.type === 'deleted' ? store.dropWorkout(id, e.id) : save(u, e.workout);
        store.prune(id, oldest); store.synced(id, at);
        try {
          const list = await hevy.routines(id), known = store.templates(id), used = new Set([...list.flatMap(r => r.exercises.map(x => x.exercise_template_id))]);
          const need = [...used].filter(t => !known.has(t)); const found = need.length ? await hevy.templates(id, need) : [];
          if (!store.user(id)) return;
          store.putTemplates(id, found); store.putRoutines(id, list);
        } catch (e) { if (e.revoked) throw e; store.routinesFailed(id); } // sin rutinas, el resto de la app sigue funcionando
        settle(id);
      } catch (e) { if (e.revoked) { store.remove(id); throw fail(401, 'Hevy se ha desconectado. Vuelve a entrar.'); } throw e; }
    })().finally(() => syncing.delete(id)));
    return syncing.get(id);
  }
  // Reparte la XP pendiente. Se puede repetir las veces que haga falta: cada premio tiene su clave.
  function settle(id) {
    const u = store.user(id); if (!u?.since) return 0;
    const day = today(u.tz); for (let m = addDays(u.since, -7 * XP.startWeeks); m <= day; m = addDays(m, 7)) store.addWeek(id, m, u.goal);
    const r = Rangos.awards(store.workouts(id), store.weeks(id), day, u.since); store.addXp(id, r.list); return r.streak;
  }
  // Cambia kilos y repeticiones de un ejercicio de una rutina. Antes comprueba que nadie la haya tocado.
  const main = s => s.type !== 'warmup' && s.type !== 'dropset', near = (a, b) => a === b || Math.abs((a ?? -1) - (b ?? -1)) < .01;
  async function writeSets(u, rid, index, t, updated, values) {
    if (writing.has(u.id)) throw fail(409, 'Ya se está guardando otro cambio.');
    writing.add(u.id);
    try {
      const fresh = await hevy.routine(u.id, rid).catch(e => { throw e.status === 404 ? fail(404, 'Esa rutina ya no existe en Hevy.') : e; });
      if (fresh.updated_at !== updated) { store.putRoutine(u.id, fresh); throw fail(409, 'La rutina ha cambiado en Hevy desde que la leímos. Revisa los valores nuevos y vuelve a confirmar.'); }
      const x = fresh.exercises.find(x => x.index === index && x.exercise_template_id === t), sets = x?.sets.filter(main);
      if (!sets || sets.length !== values.length) throw fail(409, 'El ejercicio ya no coincide con la rutina. Actualiza desde Hevy.');
      const before = sets.map(s => ({ kg: s.weight_kg ?? null, reps: s.reps ?? null }));
      // Si la serie tiene un rango de repeticiones, se respeta: solo cambia el peso.
      sets.forEach((s, i) => { s.weight_kg = values[i].kg; if (!s.rep_range) s.reps = values[i].reps; });
      const after = sets.map(s => ({ kg: s.weight_kg, reps: s.reps ?? null }));
      await hevy.putRoutine(u.id, fresh);
      const saved = await hevy.routine(u.id, rid); store.putRoutine(u.id, saved);
      const got = saved.exercises.find(x => x.index === index && x.exercise_template_id === t)?.sets.filter(main) || [];
      if (got.length !== after.length || got.some((s, i) => !near(s.weight_kg ?? null, after[i].kg))) throw fail(502, 'Hevy ha aceptado el cambio, pero la rutina no muestra los valores nuevos. Revísala en Hevy.');
      return { routine: rid, routineTitle: saved.title, ex: index, t, title: x.title, before, after, updated: saved.updated_at };
    } finally { writing.delete(u.id); }
  }
  const gearOf = u => JSON.parse(u.gear || 'null') || Piloto.GEAR[u.unit];
  function advice(u, workouts) {
    const tpl = store.templates(u.id), skips = store.skips(u.id), day = today(u.tz), list = store.routines(u.id);
    const routines = list.map(r => {
      const turns = {};
      return { id: r.id, title: r.title, updated: r.updated_at, last: workouts.reduce((m, w) => w.routine === r.id && w.date > m ? w.date : m, '') || null, recs: r.exercises.map(x => {
        const turn = turns[x.exercise_template_id] = (turns[x.exercise_template_id] ?? -1) + 1, f = tpl.get(x.exercise_template_id);
        const rec = Piloto.recommend({ x, turn, routine: r.id, workouts, today: day, unit: u.unit, gear: gearOf(u), type: f?.type, equipment: f?.equipment }), now = x.sets.filter(main).map(s => ({ kg: s.weight_kg ?? null, reps: s.reps ?? null, range: s.rep_range?.end ? [s.rep_range.start, s.rep_range.end] : null }));
        return { ...rec, now, same: !!rec.sets && rec.sets.every((s, i) => near(s.kg, now[i].kg) && (now[i].range || s.reps === now[i].reps)), skipped: !!rec.last && skips.has(`${r.id}:${x.index}:${rec.last.date}`) };
      }) };
    });
    return { routines, next: Piloto.nextRoutine(list, workouts, day), ok: !!u.routines_ok, check: Piloto.check(list, workouts, { unit: u.unit, gear: gearOf(u), card: t => tpl.get(t) }) };
  }
  const result = (u, start, until) => evaluate({ bodyweight: u.bodyweight, table: u.tbl, workouts: store.workouts(u.id) }, start, until);

  // Un solo cierre en curso por liga, aunque la abran varias personas a la vez.
  function rollover(code) {
    if (!closing.has(code)) closing.set(code, closeDue(code).finally(() => closing.delete(code)));
    return closing.get(code);
  }
  async function closeDue(code) {
    let l = store.league(code), first = true;
    while (l && daysBetween(l.start, today(l.tz)) >= RULES.days) {
      if (first) { first = false; for (const m of store.members(code)) await sync(m.id).catch(() => {}); l = store.league(code); if (!l) return; }
      const end = addDays(l.start, RULES.days - 1), rows = store.members(code).map(m => ({ id: m.id, name: m.name, division: m.division, points: result(m, l.start, end).points }));
      const swap = closeSeason(rows), name = id => rows.find(r => r.id === id).name;
      store.nextSeason(code, l.start, addDays(l.start, RULES.days), swap, swap && { up: name(swap.up), down: name(swap.down) });
      l = store.league(code);
    }
    return l;
  }
  // De los demás solo salen rangos y puntos: nunca kilos, peso corporal ni fechas.
  const publicResult = r => ({ level: r.level, rank: r.rank, improve: r.improve, steady: r.steady, points: r.points, review: r.review, lifts: r.lifts.map(({ lift, rank, level }) => ({ lift, rank, level: level === null ? null : Math.round(level * 20) / 20 })) });
  // over: perfil de prueba de la demo; no se guarda.
  async function state(id, over) {
    const me = { ...store.user(id), ...over }, base = { me: { name: me.name, ready: !!me.bodyweight, bodyweight: me.bodyweight, table: me.tbl, goal: me.goal, unit: me.unit, gear: gearOf(me), synced: me.synced } };
    if (!me.bodyweight) return base;
    const l = me.league ? await rollover(me.league) : null; if (!store.user(id)) throw fail(401, 'Hevy se ha desconectado. Vuelve a entrar.');
    const streak = settle(id), workouts = store.workouts(id), day = today(me.tz), mon = monday(day), log = store.xp(id), wk = store.weeks(id).find(w => w.monday === mon);
    const total = store.totalXp(id), rank = rankOf(total), reached = []; let sum = 0;
    for (const x of log) { const a = rankOf(sum).i; sum += x.amount; for (let i = a + 1; i <= rankOf(sum).i; i++) reached.push({ i, date: x.date }); }
    const out = { ...base, rank: { ...rank, seen: me.seen, log: log.slice(-40).reverse(), reached },
      week: { monday: mon, today: day, goal: wk.goal, nextGoal: me.goal, rest: !!wk.rest, streak, days: Rangos.days(workouts, mon, day).map(w => w.date) },
      missions: Rangos.missions(workouts, mon), plan: advice(me, workouts), strength: Piloto.strength(workouts, me.bodyweight, me.tbl).slice(0, 30),
      last: workouts.reduce((a, w) => !a || w.date > a.date ? w : a, null), changes: store.changes(id).map(({ user, ...c }) => c) };
    out.last &&= { date: out.last.date, title: out.last.title, sets: out.last.exercises.reduce((a, x) => a + x.sets.filter(s => s.type !== 'warmup').length, 0), kilos: Math.round(out.last.exercises.reduce((a, x) => a + x.sets.reduce((b, s) => b + (s.type !== 'warmup' && s.weight_kg && s.reps ? s.weight_kg * s.reps : 0), 0), 0)) };
    if (!l) return out;
    const lday = today(l.tz), week = Math.min(4, Math.max(1, Math.floor(daysBetween(l.start, lday) / 7) + 1));
    const people = store.members(l.code).map((u, i) => ({
      id: 'p' + i, me: u.id === id, name: u.name, division: u.division, badge: rankOf(store.totalXp(u.id)).i,
      weeks: Array.from({ length: week }, (_, w) => publicResult(result(u, l.start, w + 1 === week ? lday : addDays(l.start, w * 7 + 6)))),
    }));
    return { ...out, people, league: { week, code: l.code, name: l.name, ends: addDays(l.start, RULES.days - 1), last: JSON.parse(l.last || 'null'), link: `${cfg.baseUrl}/?unirse=${l.code}` } };
  }

  const text = (v, max) => typeof v === 'string' ? v.replace(/[\p{C}]/gu, '').trim().slice(0, max) : '';
  const ready = u => { if (!u.bodyweight) throw fail(400, 'Completa antes tu perfil.'); };
  function readProfile(b, u) {
      const kg = Number(b.bodyweight);
      if (!(kg >= 30 && kg <= 300)) throw fail(400, 'Escribe un peso corporal entre 30 y 300 kg.');
      if (!Motor.TABLES[b.table]) throw fail(400, 'Elige una tabla de referencia.');
      const goal = Number(b.goal), unit = b.unit === 'lb' ? 'lb' : 'kg'; if (![2, 3, 4, 5].includes(goal)) throw fail(400, 'Elige entre 2 y 5 entrenos por semana.');
      const G = Piloto.GEAR[unit], g = b.gear, good = g && Piloto.BARS[unit].includes(g.bar) && Array.isArray(g.plates) && g.plates.every(p => G.plates.includes(p));
      if (good && !g.plates.length) throw fail(400, 'Marca al menos un tamaño de disco.');
      const gear = good ? JSON.stringify({ bar: g.bar, plates: G.plates.filter(p => g.plates.includes(p)) }) : unit === u.unit ? u.gear : null;
      return { bodyweight: kg, table: b.table, goal, unit, gear };
  }
  const actions = {
    async perfil(u, b) {
      const p = readProfile(b, u);
      if (!u.consent_at && b.consent !== true) throw fail(400, 'Necesitamos tu permiso para usar el peso corporal.');
      let tz = u.tz; try { new Intl.DateTimeFormat('es', { timeZone: b.tz }); tz = b.tz || tz; } catch {}
      store.profile(u.id, { ...p, tz, since: monday(today(tz)) }); await sync(u.id, !u.synced || tz !== u.tz);
    },
    async rutina(u, b) {
      ready(u); if (b.confirm !== true) throw fail(400, 'Confirma el cambio antes de guardarlo.');
      const ok = Array.isArray(b.sets) && b.sets.length && b.sets.length <= 30 && b.sets.every(s => (s?.kg === null || (Number.isFinite(s?.kg) && s.kg >= 0 && s.kg <= 1000)) && Number.isInteger(s?.reps) && s.reps >= 1 && s.reps <= 100);
      if (!ok) throw fail(400, 'Revisa los kilos y las repeticiones.');
      const x = store.routines(u.id).find(r => r.id === b.routine)?.exercises.find(x => x.index === b.index); if (!x) throw fail(404, 'No encontramos ese ejercicio en tus rutinas.');
      store.addChange(u.id, await writeSets(u, b.routine, x.index, x.exercise_template_id, String(b.updated), b.sets.map(s => ({ kg: s.kg, reps: s.reps }))));
    },
    async deshacer(u, b) {
      const c = store.changes(u.id).find(c => c.id === b.id && !c.undone); if (!c) throw fail(404, 'Ese cambio ya no se puede deshacer.');
      await writeSets(u, c.routine, c.ex, c.t, c.updated, c.before); store.undone(u.id, c.id);
    },
    descartar(u, b) { const r = advice(u, store.workouts(u.id)).routines.find(r => r.id === b.routine)?.recs.find(x => x.index === b.index); if (r?.last) store.skip(u.id, `${b.routine}:${b.index}:${r.last.date}`); },
    descanso: u => { ready(u); settle(u.id); store.rest(u.id, monday(today(u.tz))); },
    visto: u => store.seen(u.id, rankOf(store.totalXp(u.id)).i),
    sincronizar: u => sync(u.id),
    liga(u, b) {
      ready(u); const name = text(b.name, 40); if (!name) throw fail(400, 'Ponle nombre a la liga.');
      if (b.share !== true) throw fail(400, 'Acepta compartir tu nombre, tu insignia y tus puntos para entrar en una liga.');
      const code = Array.from(randomBytes(8), x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join('');
      store.createLeague({ code, name, start: monday(today(u.tz)), tz: u.tz }); store.join(u.id, code);
    },
    unirse(u, b) {
      ready(u); const code = text(b.code, 20).toUpperCase();
      if (!store.league(code)) throw fail(404, 'No existe ninguna liga con ese código.');
      if (b.share !== true) throw fail(400, 'Acepta compartir tu nombre, tu insignia y tus puntos para entrar en una liga.');
      if (u.league === code) return;
      if (store.members(code).length >= 20) throw fail(409, 'Esta liga ya tiene 20 personas.');
      store.join(u.id, code);
    },
    'salir-liga': u => store.leave(u.id),
    borrar: u => store.remove(u.id),
  };

  const body = (req, max = 20000) => new Promise((ok, no) => { const c = []; let n = 0; req.on('data', d => { if ((n += d.length) > max) { no(fail(413, 'Demasiados datos.')); req.destroy(); } else c.push(d); }).on('end', () => ok(Buffer.concat(c))).on('error', no); });
  const cookies = req => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
  const cookie = (k, v, age) => `${k}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`;

  async function handle(req, res) {
    const url = new URL(req.url, 'http://x'), p = url.pathname, jar = cookies(req);
    const send = (status, d, h = {}) => { res.writeHead(status, { 'content-type': 'application/json;charset=utf-8', 'cache-control': 'no-store', ...h }); res.end(JSON.stringify(d)); };
    const go = (to, set) => { res.writeHead(302, { location: to, 'cache-control': 'no-store', ...(set && { 'set-cookie': set }) }); res.end(); };
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('content-security-policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    if (secure) res.setHeader('strict-transport-security', 'max-age=31536000');

    if (req.method === 'GET') {
      if (p in FILES) {
        const f = FILES[p] || p.slice(1); let d = fs.readFileSync(path.join(__dirname, f));
        if (f.endsWith('.html')) d = d.toString().replaceAll('{{CONTACTO}}', cfg.contact.replace(/[&<>"]/g, c => `&#${c.charCodeAt()};`)).replaceAll('{{URL}}', cfg.baseUrl);
        res.writeHead(200, { 'content-type': TYPES[path.extname(f)] + (f.endsWith('.jpg') ? '' : ';charset=utf-8'), 'cache-control': 'no-cache' }); return res.end(d);
      }
      const badge = p.match(BADGE);
      if (badge) { res.writeHead(200, { 'content-type': 'image/webp', 'cache-control': 'max-age=3600' }); return res.end(fs.readFileSync(path.join(__dirname, cfg.badges || 'insignias', badge[1]))); }
      if (p === '/salud') { store.league(''); return send(200, { ok: true }); }
      if (p === '/api/demo') return send(200, await demo({}));
      if (p === '/entrar') {
        const s = randomBytes(24).toString('base64url'), inv = (url.searchParams.get('unirse') || '').replace(/[^A-Z0-9]/gi, '').slice(0, 8);
        return go(hevy.authorizeUrl(s), cookie('acceso', s + '.' + inv, 600));
      }
      if (p === '/oauth/callback') {
        const [s, inv] = (jar.acceso || '').split('.'), q = url.searchParams, clear = cookie('acceso', '', 0);
        if (!s || q.get('state') !== s) return go('/?error=sesion', clear);
        if (!q.get('code')) return go('/?error=rechazado', clear);
        let t; try { t = await hevy.exchange(q.get('code')); if (!t.user_id) throw 0; } catch { return go('/?error=hevy', clear); }
        store.connect(t);
        return go(inv ? '/?unirse=' + inv : '/', [clear, cookie('sesion', store.newSession(t.user_id), 30 * 86400)]);
      }
      if (p === '/api/estado') {
        const id = store.session(jar.sesion); if (!id) return send(401, { error: 'Entra con Hevy.' });
        return send(200, await state(id));
      }
    }
    if (req.method === 'POST' && p === '/hevy-webhook') {
      const raw = await body(req); if (!hevy.validSignature(raw, req.headers['hevy-signature'])) return send(401, {});
      const m = JSON.parse(raw); send(200, {}); // responde ya: Hevy espera 5 segundos como máximo
      const u = m.type === 'workout.created' && store.user(String(m.userId));
      if (u?.bodyweight) hevy.workout(u.id, m.workoutId).then(w => { if (store.user(u.id)) { save(u, w); settle(u.id); } }).catch(e => e.revoked ? store.remove(u.id) : console.error('Aviso sin procesar; lo recogerá la próxima sincronización:', e.message));
      return;
    }
    if (req.method === 'POST' && p.startsWith('/api/')) {
      if (req.headers.origin !== new URL(cfg.baseUrl).origin || !(req.headers['content-type'] || '').startsWith('application/json')) throw fail(403, 'Petición no permitida.');
      const json = async () => { let b; try { b = JSON.parse(await body(req)); } catch (e) { throw e.status ? e : fail(400, 'Datos no válidos.'); } return b && typeof b === 'object' ? b : {}; };
      if (p === '/api/demo') return send(200, await demo(await json()));
      const id = store.session(jar.sesion); if (!id) throw fail(401, 'Entra con Hevy.');
      const name = p.slice(5);
      if (name === 'cerrar') { store.endSession(jar.sesion); return send(200, {}, { 'set-cookie': cookie('sesion', '', 0) }); }
      if (!Object.hasOwn(actions, name)) throw fail(404, 'No existe.');
      await actions[name](store.user(id), await json());
      return name === 'borrar' ? send(200, {}, { 'set-cookie': cookie('sesion', '', 0) }) : send(200, await state(id));
    }
    send(404, { error: 'No existe.' });
  }
  // La demo usa una base de datos aparte, en memoria y con personas inventadas.
  // Los cambios de cada visita viven en su navegador: aquí no se guarda nada suyo.
  const samples = {};
  async function demo(b) {
    const day = today('Europe/Madrid'), lang = b.lang === 'en' ? 'en' : 'es'; let sample = samples[lang];
    if (sample?.day !== day) { sample?.app.close(); const app = create({ ...cfg, db: ':memory:' }, now); ejemplo.seed(app.store, day, lang); for (const id of app.store.users()) app.settle(id); app.store.seen('alex', rankOf(app.store.totalXp('alex')).i - 1); sample = samples[lang] = { day, app }; }
    const p = b.profile && typeof b.profile === 'object' ? readProfile(b.profile, sample.app.store.user('alex')) : null;
    return { ...await sample.app.state('alex', p && { bodyweight: p.bodyweight, tbl: p.table, goal: p.goal, unit: p.unit, gear: p.gear }), demo: true };
  }
  const server = http.createServer((req, res) => handle(req, res).catch(e => {
    const known = e.status; if (!known) console.error(e);
    if (!res.headersSent) { res.writeHead(known || 500, { 'content-type': 'application/json;charset=utf-8' }); res.end(JSON.stringify({ error: known ? e.message : 'Algo ha fallado en el servidor.' })); }
  }));
  // Repaso diario: recoge ediciones y borrados, y detecta cuentas desconectadas.
  async function sweep() { for (const id of store.users()) { await sync(id).catch(() => {}); const l = store.user(id)?.league; if (l) await rollover(l).catch(e => console.error(e)); await new Promise(r => setTimeout(r, 1000)); } }
  const timer = setInterval(sweep, 864e5 + Math.random() * 36e5); timer.unref();
  return { server, store, sync, state, settle, close: () => { clearInterval(timer); for (const s of Object.values(samples)) s.app.close(); server.closeAllConnections(); server.close(); store.close(); } };
}
module.exports = { create, config };
if (require.main === module) {
  try { process.loadEnvFile(path.join(__dirname, '.env')); } catch {}
  let c; try { c = config(); } catch (e) { console.error(e.message); process.exit(1); }
  const app = create(c); app.server.listen(c.port, c.host, () => console.log('REP PILOT en ' + c.baseUrl));
  for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => { app.close(); process.exit(0); }); // cierra bien la base de datos al actualizar
}
