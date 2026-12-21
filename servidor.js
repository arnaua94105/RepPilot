// Servidor de REP PILOT. Uso: node servidor.js (lee la configuración de .env)
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const { randomBytes, createHash, createHmac, timingSafeEqual } = require('node:crypto');
require('./motor.js'); require('./rangos.js'); require('./piloto.js');
const almacen = require('./almacen.js'), hevyClient = require('./hevy.js'), { reduce, localDate } = hevyClient, ejemplo = require('./ejemplo.js');
const { addDays, evaluate, closeSeason, RULES } = Motor, { monday, rankOf, XP } = Rangos, KEEP_DAYS = 365;
const FILES = { '/': 'app.html', '/demo': 'app.html', '/privacidad': 'privacidad.html', '/privacy': 'privacy.html', '/motor.js': 0, '/rangos.js': 0, '/estilo.css': 0, '/movimiento.js': 0, '/suelo.svg': 0, '/idioma.js': 0, '/compartir.js': 0, '/portada.jpg': 0, '/app.js': 0, '/invitacion.jpg': 0, '/invitar.js': 0, '/invitacion': 'invitacion.html', '/fotos.js': 0, '/nombres.js': 0, '/fuentes/anybody.woff2': 0, '/fuentes/archivo.woff2': 0, '/fuentes/OFL-anybody.txt': 0, '/fuentes/OFL-archivo.txt': 0, '/404.html': 0 };
// Dibujos de ejercicios: solo los que lista fotos.js, nunca otra ruta.
require('./fotos.js'); const PHOTOS = new Set(globalThis.FOTOS.files), photo = p => { const m = p.match(/^\/ejercicios\/([a-z0-9-]+\.webp)$/); return m && PHOTOS.has(m[1]) ? m[1] : null; };
const BADGE = new RegExp(`^/insignias/((?:${Rangos.RANKS.map(r => r.id).join('|')})-(?:128|640)\.webp)$`);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const fail = (status, message) => Object.assign(new Error(message), { status });
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

// Acepta 64 cifras hexadecimales o cualquier secreto largo, como los que generan los alojamientos.
const secretKey = k => /^[0-9a-f]{64}$/i.test(k || '') ? k : (k || '').length >= 32 ? createHash('sha256').update(k).digest('hex') : '';
// Con partial (Netlify), la web arranca sin los datos de Hevy: funciona la demo y la entrada avisa.
function config(e = process.env, partial = false) {
  const c = { port: +(e.PORT || 4173), host: e.HOST || '127.0.0.1', baseUrl: (e.URL_PUBLICA || (partial && e.URL) || '').replace(/\/$/, ''), clientId: e.HEVY_CLIENT_ID, clientSecret: e.HEVY_CLIENT_SECRET, key: e.CLAVE_DATOS ? secretKey(e.CLAVE_DATOS) : e.HEVY_CLIENT_SECRET ? createHash('sha256').update('rep-pilot:' + e.HEVY_CLIENT_SECRET).digest('hex') : '', db: e.BASE_DATOS || path.join(__dirname, 'liga.db'), contact: e.CONTACTO, badges: e.INSIGNIAS === 'hevy' ? 'insignias-hevy' : 'insignias', hevyWeb: e.HEVY_WEB || 'https://hevy.com', hevyApi: e.HEVY_API || 'https://api.hevyapp.com' };
  const missing = Object.entries({ URL_PUBLICA: c.baseUrl, HEVY_CLIENT_ID: c.clientId, HEVY_CLIENT_SECRET: c.clientSecret, 'CLAVE_DATOS (32 letras o más)': c.key, CONTACTO: c.contact }).filter(([, v]) => !v).map(([k]) => k);
  c.ready = !missing.length; if (partial) { c.key ||= '0'.repeat(64); c.contact ||= '—'; }
  if (missing.length && !partial) throw new Error('Faltan datos en .env: ' + missing.join(', '));
  if (c.baseUrl && !/^https:\/\//.test(c.baseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(c.baseUrl)) throw new Error('URL_PUBLICA debe empezar por https://');
  return c;
}

function create(cfg, now = () => new Date()) {
  const store = almacen(cfg.db, cfg.key), hevy = hevyClient(cfg, store), secure = cfg.baseUrl.startsWith('https') ? '; Secure' : '', syncing = new Map();
  const sleep = ms => new Promise(r => setTimeout(r, ms)), each = async (list, n, f) => { for (let i = 0; i < list.length; i += n) await Promise.all(list.slice(i, i + n).map(f)); };
  // Hace algo una sola vez aunque haya varias copias de la app. f recibe true si ha tenido que esperar a otra.
  async function locked(key, ms, f, wait = true) {
    let t, waited = false; const end = Date.now() + ms;
    while (!(t = await store.lock(key, ms))) { if (!wait) throw fail(409, 'Ya se está guardando otro cambio.'); if (Date.now() > end) throw fail(503, 'Aún estamos actualizando tus datos. Prueba en unos segundos.'); waited = true; await sleep(200); }
    try { return await f(waited); } finally { await store.unlock(key, t).catch(() => {}); }
  }
  const today = tz => localDate(now(), tz);

  const oldest = u => addDays(today(u.tz), -KEEP_DAYS);
  async function save(u, w) { const r = reduce(w, u.tz); await (r.date < oldest(u) ? store.dropWorkout(u.id, r.id) : store.putWorkouts(u.id, [r])); }
  // Trae altas, cambios y borrados desde la última vez. Si la persona se desconectó en Hevy, borra sus datos.
  function sync(id, full = false) {
    if (!syncing.has(id)) syncing.set(id, locked('datos:' + id, 58000, async waited => {
      const u = await store.user(id); if (!u?.bodyweight || (waited && !full)) return; // sin perfil aceptado no se lee nada
      const at = new Date(now() - 60000).toISOString(), since = oldest(u);
      try {
        const [events, list] = await Promise.all([hevy.events(id, full || !u.synced ? since + 'T00:00:00Z' : u.synced), readRoutines(id)]);
        if (!await store.user(id)) return;
        const last = new Map(), put = [], drop = [];
        for (const e of events.reverse()) { const k = e.type === 'deleted' ? e.id : e.workout.id; last.set(k, e); }
        for (const [k, e] of last) { const r = e.type !== 'deleted' && reduce(e.workout, u.tz); r && r.date >= since ? put.push(r) : drop.push(k); }
        await store.update(id, put, drop, since, at);
        if (list) await store.putRoutines(id, list); else await store.routinesFailed(id);
        await readTemplates(id, list || []);
        await settle(id);
      } catch (e) { if (e.revoked) { await store.remove(id); throw fail(401, 'Hevy se ha desconectado. Vuelve a entrar.'); } throw e; }
    }).finally(() => syncing.delete(id)));
    return syncing.get(id);
  }
  // Sin rutinas, el resto de la app sigue funcionando.
  const readRoutines = id => hevy.routines(id).catch(e => { if (e.revoked) throw e; return null; });
  // Fichas de los ejercicios de las rutinas y del historial: tipo, material y miniatura. Solo pide las que faltan.
  async function readTemplates(id, list) {
    const known = await store.templates(id), used = new Set([...list.flatMap(r => r.exercises.map(x => x.exercise_template_id)), ...(await store.workouts(id)).flatMap(w => w.exercises.map(x => x.t))]);
    const need = [...used].filter(t => t && known.get(t)?.muscle == null);
    if (need.length) await store.putTemplates(id, await hevy.templates(id, need).catch(e => { if (e.revoked) throw e; return []; }));
  }
  // Reparte la XP pendiente. Se puede repetir las veces que haga falta: cada premio tiene su clave.
  async function settle(id, u, workouts) {
    u ||= await store.user(id); if (!u?.since) return 0;
    const day = today(u.tz), [list, weeks, log] = await Promise.all([workouts || store.workouts(id), store.weeks(id), store.xp(id)]), have = new Set(weeks.map(w => w.monday)), fresh = [];
    for (let m = addDays(u.since, -7 * XP.startWeeks); m <= day; m = addDays(m, 7)) if (!have.has(m)) fresh.push(m);
    await store.addWeeks(id, fresh, u.goal);
    const r = Rangos.awards(list, fresh.length ? await store.weeks(id) : weeks, day, u.since), paid = new Set(log.map(x => x.key)); await store.addXp(id, r.list.filter(x => !paid.has(x.key))); return r.streak;
  }
  // Cambia kilos y repeticiones de un ejercicio de una rutina. Antes comprueba que nadie la haya tocado.
  const main = s => s.type !== 'warmup' && s.type !== 'dropset', near = (a, b) => a === b || Math.abs((a ?? -1) - (b ?? -1)) < .01;
  // Varios ejercicios de la misma rutina se guardan en una sola escritura. Cada uno queda como un cambio que se puede deshacer.
  // Con updated, la rutina no puede haber cambiado desde que se leyó; con expect (al deshacer), basta con que ese ejercicio siga como lo dejamos.
  const writeMany = (u, rid, updated, items) => locked('rutina:' + u.id, 60000, async () => {
      const fresh = await hevy.routine(u.id, rid).catch(e => { throw e.status === 404 ? fail(404, 'Esa rutina ya no existe en Hevy.') : e; });
      if (updated !== null && fresh.updated_at !== updated) { await store.putRoutine(u.id, fresh); throw fail(409, 'La rutina ha cambiado en Hevy desde que la leímos. Revisa los valores nuevos y vuelve a confirmar.'); }
      const done = items.map(({ index, t, values, expect }) => {
        const x = fresh.exercises.find(x => x.index === index && x.exercise_template_id === t), sets = x?.sets.filter(main);
        if (!sets || sets.length !== values.length) throw fail(409, 'El ejercicio ya no coincide con la rutina. Actualiza desde Hevy.');
        if (expect && sets.some((s, i) => !near(s.weight_kg ?? null, expect[i].kg) || (!s.rep_range && (s.reps ?? null) !== expect[i].reps))) throw fail(409, 'Ese ejercicio se ha cambiado después en Hevy. Revísalo allí.');
        const before = sets.map(s => ({ kg: s.weight_kg ?? null, reps: s.reps ?? null }));
        // Si la serie tiene un rango de repeticiones, se respeta: solo cambia el peso.
        sets.forEach((s, i) => { s.weight_kg = values[i].kg; if (!s.rep_range) s.reps = values[i].reps; });
        return { ex: index, t, title: x.title, before, after: sets.map(s => ({ kg: s.weight_kg, reps: s.reps ?? null })) };
      });
      await hevy.putRoutine(u.id, fresh);
      const saved = await hevy.routine(u.id, rid); await store.putRoutine(u.id, saved);
      for (const c of done) {
        const got = saved.exercises.find(x => x.index === c.ex && x.exercise_template_id === c.t)?.sets.filter(main) || [];
        if (got.length !== c.after.length || got.some((s, i) => !near(s.weight_kg ?? null, c.after[i].kg))) throw fail(502, 'Hevy ha aceptado el cambio, pero la rutina no muestra los valores nuevos. Revísala en Hevy.');
      }
      return done.map(c => ({ ...c, routine: rid, routineTitle: saved.title, updated: saved.updated_at }));
  }, false);
  const writeSets = async (u, rid, index, t, updated, values, expect) => (await writeMany(u, rid, updated, [{ index, t, values, expect }]))[0];
  const gearOf = u => JSON.parse(u.gear || 'null') || Piloto.GEAR[u.unit];
  async function advice(u, workouts) {
    const day = today(u.tz), [tpl, skips, list] = await Promise.all([store.templates(u.id), store.skips(u.id), store.routines(u.id)]);
    const routines = list.map(r => {
      const turns = {};
      return { id: r.id, title: r.title, updated: r.updated_at, last: workouts.reduce((m, w) => w.routine === r.id && w.date > m ? w.date : m, '') || null, recs: r.exercises.map(x => {
        const turn = turns[x.exercise_template_id] = (turns[x.exercise_template_id] ?? -1) + 1, f = tpl.get(x.exercise_template_id);
        const rec = Piloto.recommend({ x, turn, routine: r.id, workouts, today: day, unit: u.unit, gear: gearOf(u), type: f?.type, equipment: f?.equipment }), now = x.sets.filter(main).map(s => ({ kg: s.weight_kg ?? null, reps: s.reps ?? null, range: s.rep_range?.end ? [s.rep_range.start, s.rep_range.end] : null }));
        return { ...rec, t: x.exercise_template_id, now, warm: x.sets.filter(s => s.type === 'warmup').length, same: !!rec.sets && rec.sets.every((s, i) => near(s.kg, now[i].kg) && (now[i].range || s.reps === now[i].reps)), skipped: !!rec.last && skips.has(`${r.id}:${x.index}:${rec.last.date}`) };
      }) };
    });
    return { routines, thumbs: Object.fromEntries([...tpl].filter(([, f]) => f.thumb).map(([k, f]) => [k, f.thumb])), kinds: Object.fromEntries([...tpl].map(([k, f]) => [k, [f.equipment || '', f.muscle || '']])), next: Piloto.nextRoutine(list, workouts, day), ok: !!u.routines_ok, check: Piloto.check(list, workouts, { unit: u.unit, gear: gearOf(u), card: t => tpl.get(t) }) };
  }
  const result = (u, workouts, start, until) => evaluate({ bodyweight: u.bodyweight, table: u.tbl, workouts }, start, until);

  const MAX_LEAGUES = 10;
  // Un solo cierre en curso por liga, aunque la abran varias personas a la vez.
  const due = l => l && daysBetween(l.start, today(l.tz)) >= RULES.days;
  async function rollover(code) { const l = await store.league(code); return due(l) ? locked('liga:' + code, 58000, () => closeDue(code)) : l; }
  async function closeDue(code) {
    let l = await store.league(code); if (!due(l)) return l;
    await each(await store.members(code), 5, m => sync(m.id).catch(() => {}));
    while (due(l = await store.league(code))) {
      const end = addDays(l.start, RULES.days - 1), list = await Promise.all((await store.members(code)).map(async m => ({ id: m.id, name: m.name, points: result(m, await store.workouts(m.id), l.start, end).points })));
      const win = closeSeason(list);
      await store.nextSeason(code, l.start, addDays(l.start, RULES.days), null, win && { first: list.find(r => r.id === win.first).name });
    }
    return l;
  }
  // De los demás solo salen rangos y puntos: nunca kilos, peso corporal ni fechas.
  const publicResult = r => ({ level: r.level, rank: r.rank, improve: r.improve, steady: r.steady, points: r.points, review: r.review, lifts: r.lifts.map(({ lift, rank, level }) => ({ lift, rank, level: level === null ? null : Math.round(level * 20) / 20 })) });
  // over: perfil de prueba de la demo; no se guarda.
  async function state(id, over, pick) {
    const me = { ...await store.user(id), ...over }, base = { me: { name: me.name, ready: !!me.bodyweight, bodyweight: me.bodyweight, table: me.tbl, goal: me.goal, unit: me.unit, gear: gearOf(me), synced: me.synced } };
    if (!me.bodyweight) return base;
    const mine = await store.leaguesOf(id), want = mine.some(x => x.code === pick) ? pick : me.league, code = mine.some(x => x.code === want) ? want : mine[0]?.code ?? null;
    const l = code ? await rollover(code) : null; if (code && !await store.user(id)) throw fail(401, 'Hevy se ha desconectado. Vuelve a entrar.');
    const workouts = await store.workouts(id), streak = await settle(id, me, workouts), day = today(me.tz), mon = monday(day);
    const [log, weeks, plan, changes] = await Promise.all([store.xp(id), store.weeks(id), advice(me, workouts), store.changes(id)]), wk = weeks.find(w => w.monday === mon);
    const total = log.reduce((a, x) => a + x.amount, 0), rank = rankOf(total), reached = []; let sum = 0;
    for (const x of log) { const a = rankOf(sum).i; sum += x.amount; for (let i = a + 1; i <= rankOf(sum).i; i++) reached.push({ i, date: x.date }); }
    const out = { ...base, rank: { ...rank, seen: me.seen, log: log.slice(-40).reverse().map(({ key, ...x }) => x), reached },
      week: { monday: mon, today: day, goal: wk.goal, nextGoal: me.goal, rest: !!wk.rest, streak, days: Rangos.days(workouts, mon, day).map(w => w.date) },
      missions: Rangos.missions(workouts, mon), plan, strength: Piloto.strength(workouts, me.bodyweight, me.tbl).slice(0, 30),
      last: workouts.reduce((a, w) => !a || w.date > a.date ? w : a, null), changes: changes.map(({ user, ...c }) => c) };
    out.last &&= { date: out.last.date, title: out.last.title, sets: out.last.exercises.reduce((a, x) => a + x.sets.filter(s => s.type !== 'warmup').length, 0), kilos: Math.round(out.last.exercises.reduce((a, x) => a + x.sets.reduce((b, s) => b + (s.type !== 'warmup' && s.weight_kg && s.reps ? s.weight_kg * s.reps : 0), 0), 0)) };
    if (!l) return out;
    const lday = today(l.tz), week = Math.min(4, Math.max(1, Math.floor(daysBetween(l.start, lday) / 7) + 1));
    const people = await Promise.all((await store.members(l.code)).map(async (u, i) => { const [list, xp] = await Promise.all([u.id === id ? workouts : store.workouts(u.id), store.totalXp(u.id)]); return {
      id: 'p' + i, me: u.id === id, name: u.name, badge: rankOf(xp).i,
      weeks: Array.from({ length: week }, (_, w) => publicResult(result(u, list, l.start, w + 1 === week ? lday : addDays(l.start, w * 7 + 6)))),
    }; }));
    return { ...out, people, leagues: mine, league: { week, code: l.code, name: l.name, ends: addDays(l.start, RULES.days - 1), last: JSON.parse(l.last || 'null'), link: `${cfg.baseUrl}/unirse/${l.code}` } };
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
      await store.profile(u.id, { ...p, tz, since: monday(today(tz)) }); await sync(u.id, !u.synced || tz !== u.tz);
    },
    async rutina(u, b) {
      ready(u); if (b.confirm !== true) throw fail(400, 'Confirma el cambio antes de guardarlo.');
      const ok = Array.isArray(b.sets) && b.sets.length && b.sets.length <= 30 && b.sets.every(s => (s?.kg === null || (Number.isFinite(s?.kg) && s.kg >= 0 && s.kg <= 1000)) && Number.isInteger(s?.reps) && s.reps >= 1 && s.reps <= 100);
      if (!ok) throw fail(400, 'Revisa los kilos y las repeticiones.');
      const x = (await store.routines(u.id)).find(r => r.id === b.routine)?.exercises.find(x => x.index === b.index); if (!x) throw fail(404, 'No encontramos ese ejercicio en tus rutinas.');
      await store.addChange(u.id, await writeSets(u, b.routine, x.index, x.exercise_template_id, String(b.updated), b.sets.map(s => ({ kg: s.kg, reps: s.reps }))));
    },
    async deshacer(u, b) {
      const c = (await store.changes(u.id)).find(c => c.id === b.id && !c.undone); if (!c) throw fail(404, 'Ese cambio ya no se puede deshacer.');
      await writeSets(u, c.routine, c.ex, c.t, null, c.before, c.after); await store.undone(u.id, c.id);
    },
    // Aplica de una vez todas las recomendaciones pendientes que la persona ha visto y confirmado.
    async todo(u, b) {
      ready(u); if (b.confirm !== true) throw fail(400, 'Confirma el cambio antes de guardarlo.');
      if (!Array.isArray(b.index) || !b.index.length || b.index.length > 40 || !b.index.every(Number.isInteger)) throw fail(400, 'No hay cambios que aplicar.');
      const r = (await advice(u, await store.workouts(u.id))).routines.find(r => r.id === b.routine); if (!r) throw fail(404, 'No encontramos esa rutina.');
      if (r.updated !== String(b.updated)) throw fail(409, 'La rutina ha cambiado en Hevy desde que la leímos. Revisa los valores nuevos y vuelve a confirmar.');
      const recs = b.index.map(i => r.recs.find(x => x.index === i));
      if (recs.some(x => !x?.sets || x.same || x.skipped)) throw fail(409, 'Las recomendaciones han cambiado. Revisa la lista y vuelve a confirmar.');
      for (const c of await writeMany(u, r.id, r.updated, recs.map(x => ({ index: x.index, t: x.t, values: x.sets.map(s => ({ kg: s.kg, reps: s.reps })) })))) await store.addChange(u.id, c);
    },
    async descartar(u, b) { const r = (await advice(u, await store.workouts(u.id))).routines.find(r => r.id === b.routine)?.recs.find(x => x.index === b.index); if (r?.last) await store.skip(u.id, `${b.routine}:${b.index}:${r.last.date}`); },
    descanso: async u => { ready(u); await settle(u.id); await store.rest(u.id, monday(today(u.tz))); },
    visto: async u => store.seen(u.id, rankOf(await store.totalXp(u.id)).i),
    sincronizar: u => sync(u.id),
    async liga(u, b) {
      ready(u); const name = text(b.name, 40); if (!name) throw fail(400, 'Ponle nombre a la liga.');
      if (b.share !== true) throw fail(400, 'Acepta compartir tu nombre, tu insignia y tus puntos para entrar en una liga.');
      if ((await store.leaguesOf(u.id)).length >= MAX_LEAGUES) throw fail(409, 'Ya estás en 10 ligas. Sal de alguna para crear otra.');
      const code = Array.from(randomBytes(8), x => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[x % 32]).join('');
      await store.createLeague({ code, name, start: monday(today(u.tz)), tz: u.tz }); await store.join(u.id, code);
    },
    async unirse(u, b) {
      ready(u); const code = text(b.code, 20).toUpperCase();
      if (!await store.league(code)) throw fail(404, 'No existe ninguna liga con ese código.');
      if (b.share !== true) throw fail(400, 'Acepta compartir tu nombre, tu insignia y tus puntos para entrar en una liga.');
      const mine = await store.leaguesOf(u.id); if (mine.some(x => x.code === code)) return store.pick(u.id, code);
      if (mine.length >= MAX_LEAGUES) throw fail(409, 'Ya estás en 10 ligas. Sal de alguna para unirte a otra.');
      if ((await store.members(code)).length >= 20) throw fail(409, 'Esta liga ya tiene 20 personas.');
      await store.join(u.id, code);
    },
    'salir-liga': (u, b) => store.leave(u.id, typeof b.code === 'string' ? b.code : u.league),
    async 'ver-liga'(u, b) { const code = text(b.code, 20).toUpperCase(); if (!(await store.leaguesOf(u.id)).some(x => x.code === code)) throw fail(404, 'No estás en esa liga.'); await store.pick(u.id, code); },
    borrar: u => store.remove(u.id),
  };

  const cookies = req => Object.fromEntries((req.headers.cookie || '').split(/;\s*/).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)]; }));
  const cookie = (k, v, age) => `${k}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`;
  // Vales firmados y con caducidad: «s» para el state de Hevy, «t» para confirmar la entrada. Así no dependen solo de la cookie,
  // que se pierde si Hevy (por ejemplo, su app en iPhone) devuelve a otro navegador distinto del que empezó.
  const sign = b => createHmac('sha256', Buffer.from(cfg.key, 'hex')).update('rep-pilot-oauth:' + b).digest('base64url');
  const voucher = (...p) => { const b = [...p, Date.now().toString(36)].join('.'); return b + '.' + sign(b); };
  const redeem = (v, kind, ms = 600000) => {
    const i = (v = String(v || '')).lastIndexOf('.'), b = v.slice(0, i), h = Buffer.from(v.slice(i + 1)), ok = Buffer.from(sign(b)), p = b.split('.'), at = parseInt(p.at(-1), 36);
    return i > 0 && h.length === ok.length && timingSafeEqual(h, ok) && p[0] === kind && Date.now() - at <= ms && at - Date.now() < 60000 ? p.slice(1, -1) : null;
  };
  const html = d => d.replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
  const WORDS = {
    es: { t: 'Confirma tu cuenta', h: n => `Vas a entrar como <b>${n}</b>`, p: 'Has vuelto de Hevy en otro navegador. Comprueba que este es tu nombre de Hevy antes de seguir.', y: 'Sí, entrar', n: 'No soy yo' },
    en: { t: 'Confirm your account', h: n => `You’re signing in as <b>${n}</b>`, p: 'You came back from Hevy in a different browser. Check this is your Hevy name before you continue.', y: 'Yes, sign in', n: 'That’s not me' },
  };
  const confirmPage = (name, v, lang) => { const w = WORDS[lang]; return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${w.t} · REP PILOT</title>
<style>@font-face{font-family:Archivo;src:url(/fuentes/archivo.woff2) format("woff2");font-weight:400 700}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#080b0a;color:#f5f7f6;font:17px/1.5 Archivo,system-ui,sans-serif;padding:24px;box-sizing:border-box}main{max-width:420px;width:100%}.brand{font-weight:700;letter-spacing:.02em;color:#c2ccc7;margin:0 0 28px}h1{font-size:28px;line-height:1.2;margin:0 0 12px;font-weight:600}h1 b{color:#00e887}p{color:#c2ccc7;margin:0 0 28px}form{display:flex;flex-wrap:wrap;gap:12px}button,a{font:inherit;font-weight:700;border-radius:12px;padding:14px 22px;text-decoration:none;cursor:pointer}button{background:#00e887;color:#04140c;border:0}a{color:#f5f7f6;border:1px solid #24302b}</style></head>
<body><main><p class="brand">REP PILOT</p><h1>${w.h(html(name))}</h1><p>${w.p}</p><form method="post" action="/oauth/continuar"><input type="hidden" name="v" value="${html(v)}"><button>${w.y}</button><a href="/">${w.n}</a></form></main></body></html>`; };

  // Recibe { method, url, headers, body() } y devuelve { status, headers, body }. Lo usan el servidor de este archivo y Netlify.
  async function route(req) {
    const url = new URL(req.url, 'http://x'), p = url.pathname, jar = cookies(req);
    const send = (status, d, h = {}) => ({ status, headers: { 'content-type': 'application/json;charset=utf-8', 'cache-control': 'no-store', ...h }, body: JSON.stringify(d) });
    const go = (to, set) => ({ status: 302, headers: { location: to, 'cache-control': 'no-store', ...(set && { 'set-cookie': set }) }, body: '' });
    if (req.method === 'GET') {
      if (p === '/salud') { await store.league(''); return send(200, { ok: true }); }
      if (p === '/api/demo') return send(200, await demo({}));
      if (p === '/entrar') {
        if (cfg.ready === false) return go('/?error=pendiente');
        const inv = (url.searchParams.get('unirse') || '').replace(/[^A-Z0-9]/gi, '').slice(0, 8), s = voucher('s', randomBytes(18).toString('base64url'), inv);
        return go(hevy.authorizeUrl(s), cookie('acceso', s, 600));
      }
      if (p === '/oauth/callback') {
        const q = url.searchParams, st = q.get('state') || '', ok = redeem(st, 's'), clear = cookie('acceso', '', 0), inv = ok?.[1] || '';
        if (!ok) return go('/?error=sesion', clear);
        if (!q.get('code')) return go('/?error=rechazado', clear);
        let t; try { t = await hevy.exchange(q.get('code')); if (!t.user_id) throw 0; } catch { return go('/?error=hevy', clear); }
        await store.connect(t);
        // Vuelve al mismo navegador: entra directamente. Si no, pide confirmar viendo el nombre de Hevy, para que nadie
        // pueda colarte en su cuenta con un enlace preparado.
        if (jar.acceso !== st) { const lang = /^es\b/i.test(req.headers['accept-language'] || '') ? 'es' : 'en';
          return { status: 200, headers: { 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-store', 'set-cookie': clear }, body: confirmPage(t.username || 'Hevy', voucher('t', String(t.user_id), inv), lang) }; }
        return go(inv ? '/?unirse=' + inv : '/', [clear, cookie('sesion', await store.newSession(String(t.user_id)), 30 * 86400)]);
      }
      if (p === '/api/estado') {
        const id = await store.session(jar.sesion); if (!id) return send(401, { error: 'Entra con Hevy.' });
        return send(200, await state(id));
      }
    }
    if (req.method === 'POST' && p === '/hevy-webhook') {
      const raw = await req.body(); if (cfg.ready === false || !hevy.validSignature(raw, req.headers['hevy-signature'])) return send(401, {});
      let m; try { m = JSON.parse(raw); } catch { return send(400, {}); }
      // Responde ya (Hevy espera 5 segundos como máximo) y sigue después.
      req.later(newWorkout(m).catch(e => console.error('Aviso sin procesar; lo recogerá la próxima sincronización:', e.message)));
      return send(200, {});
    }
    if (req.method === 'POST' && p === '/oauth/continuar') {
      if (req.headers.origin !== new URL(cfg.baseUrl).origin) throw fail(403, 'Petición no permitida.');
      const ok = redeem(new URLSearchParams((await req.body()).toString()).get('v'), 't'), id = ok?.[0], inv = ok?.[1] || '';
      if (!ok || !await store.user(id)) return go('/?error=sesion');
      return { ...go(inv ? '/?unirse=' + inv : '/', cookie('sesion', await store.newSession(id), 30 * 86400)), status: 303 };
    }
    if (req.method === 'POST' && p.startsWith('/api/')) {
      if (req.headers.origin !== new URL(cfg.baseUrl).origin || !(req.headers['content-type'] || '').startsWith('application/json')) throw fail(403, 'Petición no permitida.');
      const json = async () => { let b; try { b = JSON.parse(await req.body()); } catch (e) { throw e.status ? e : fail(400, 'Datos no válidos.'); } return b && typeof b === 'object' ? b : {}; };
      if (p === '/api/demo') return send(200, await demo(await json()));
      const id = await store.session(jar.sesion); if (!id) throw fail(401, 'Entra con Hevy.');
      const name = p.slice(5);
      if (name === 'cerrar') { await store.endSession(jar.sesion); return send(200, {}, { 'set-cookie': cookie('sesion', '', 0) }); }
      if (!Object.hasOwn(actions, name)) throw fail(404, 'No existe.');
      await actions[name](await store.user(id), await json());
      return name === 'borrar' ? send(200, {}, { 'set-cookie': cookie('sesion', '', 0) }) : send(200, await state(id));
    }
    return send(404, { error: 'No existe.' });
  }
  async function newWorkout(m) {
    const u = m.type === 'workout.created' && await store.user(String(m.userId)); if (!u?.bodyweight) return;
    try { const w = await hevy.workout(u.id, m.workoutId); if (await store.user(u.id)) { await save(u, w); await settle(u.id); } } catch (e) { if (!e.revoked) throw e; await store.remove(u.id); }
  }
  async function handle(req) {
    let r; try { r = await route(req); } catch (e) { if (!e.status) console.error(e); r = { status: e.status || 500, headers: { 'content-type': 'application/json;charset=utf-8', 'cache-control': 'no-store' }, body: JSON.stringify({ error: e.status ? e.message : 'Algo ha fallado en el servidor.' }) }; }
    return { ...r, headers: { ...headers(cfg.baseUrl), ...r.headers } };
  }
  // La demo usa una base de datos aparte, en memoria y con personas inventadas.
  // Los cambios de cada visita viven en su navegador: aquí no se guarda nada suyo.
  const samples = {}, opened = [];
  async function sampleFor(lang, day) {
    const app = create({ ...cfg, db: ':memory:', ready: true }, now); opened.push(app); await ejemplo.seed(app.store, day, lang);
    for (const id of await app.store.users()) await app.settle(id);
    await app.store.seen('alex', rankOf(await app.store.totalXp('alex')).i - 1); return app;
  }
  async function demo(b) {
    const day = today('Europe/Madrid'), lang = b.lang === 'en' ? 'en' : 'es';
    if (samples[lang]?.day !== day) samples[lang] = { day, app: sampleFor(lang, day).catch(e => { delete samples[lang]; throw e; }) };
    const app = await samples[lang].app, p = b.profile && typeof b.profile === 'object' ? readProfile(b.profile, await app.store.user('alex')) : null;
    return { ...await app.state('alex', p && { bodyweight: p.bodyweight, tbl: p.table, goal: p.goal, unit: p.unit, gear: p.gear }, typeof b.liga === 'string' ? b.liga : null), demo: true };
  }
  // Repaso diario, los más atrasados primero: recoge ediciones y borrados, y detecta cuentas desconectadas.
  async function sweep(ms = Infinity) {
    const end = Date.now() + ms, leagues = new Set();
    await each(await store.stale(new Date(now() - 20 * 36e5).toISOString()), 5, async u => { if (Date.now() > end) return; await sync(u.id).catch(() => {}); });
    for (const l of await store.codes()) if (Date.now() < end) await rollover(l).catch(e => console.error(e));
  }
  return { store, sync, state, settle, handle, sweep, close: () => { for (const a of opened) a.close(); return store.close(); } };
}

const headers = base => ({
  'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin',
  'content-security-policy': "default-src 'self'; img-src 'self' https: data: blob:; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()', 'cross-origin-opener-policy': 'same-origin', 'x-frame-options': 'DENY',
  ...(base.startsWith('https') && { 'strict-transport-security': 'max-age=31536000' }),
});
const page = (f, cfg) => { const d = fs.readFileSync(path.join(__dirname, f)); return f.endsWith('.html') ? d.toString().replaceAll('{{CONTACTO}}', cfg.contact.replace(/[&<>"]/g, c => `&#${c.charCodeAt()};`)).replaceAll('{{URL}}', cfg.baseUrl) : d; };

// Servidor para el ordenador o un alojamiento siempre encendido. En Netlify, esto lo hacen netlify/functions y construir.js.
function serve(cfg, now) {
  const app = create(cfg, now), body = (req, max = 20000) => new Promise((ok, no) => { const c = []; let n = 0; req.on('data', d => { if ((n += d.length) > max) { no(fail(413, 'Demasiados datos.')); req.destroy(); } else c.push(d); }).on('end', () => ok(Buffer.concat(c))).on('error', no); });
  const file = p => {
    const f = Object.hasOwn(FILES, p) ? FILES[p] || p.slice(1) : /^\/unirse\/[A-Z0-9]{1,8}$/i.test(p) ? 'invitacion.html' : null, badge = p.match(BADGE), pic = photo(p);
    if (pic) return [TYPES[path.extname(pic)], fs.readFileSync(path.join(__dirname, 'ejercicios', pic))];
    return f ? [TYPES[path.extname(f)] + (/\.(jpg|woff2)$/.test(f) ? '' : ';charset=utf-8'), page(f, cfg)] : badge && ['image/webp', fs.readFileSync(path.join(__dirname, cfg.badges || 'insignias', badge[1]))];
  };
  const server = http.createServer(async (req, res) => {
    try {
      const f = req.method === 'GET' && file(new URL(req.url, 'http://x').pathname);
      const r = f ? { status: 200, headers: { ...headers(cfg.baseUrl), 'content-type': f[0], 'cache-control': 'no-cache' }, body: f[1] } : await app.handle({ method: req.method, url: req.url, headers: req.headers, body: () => body(req), later: () => {} });
      // Página 404 propia para lo que no existe; la API sigue respondiendo con JSON.
      if (r.status === 404 && req.method === 'GET' && !req.url.startsWith('/api/')) Object.assign(r, { headers: { ...headers(cfg.baseUrl), 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-cache' }, body: page('404.html', cfg) });
      res.writeHead(r.status, r.headers); res.end(r.body);
    } catch (e) { console.error(e); if (!res.headersSent) res.writeHead(400); res.end(); }
  });
  const timer = setInterval(() => app.sweep().catch(e => console.error(e)), 864e5); timer.unref();
  return { ...app, server, close: () => { clearInterval(timer); server.closeAllConnections(); server.close(); return app.close(); } };
}
module.exports = { create, serve, config, headers, page, FILES };
if (require.main === module) {
  try { process.loadEnvFile(path.join(__dirname, '.env')); } catch {}
  let c; try { c = config(); } catch (e) { console.error(e.message); process.exit(1); }
  const app = serve(c); app.server.listen(c.port, c.host, () => console.log('REP PILOT en ' + c.baseUrl));
  for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => { app.close(); process.exit(0); }); // cierra bien la base de datos al actualizar
}
