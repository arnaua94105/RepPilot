// Cliente de Hevy: acceso OAuth, renovación de tokens y lectura de entrenos y rutinas, y cambio de rutinas.
const { createHmac, timingSafeEqual } = require('node:crypto');
// Identificadores de la biblioteca de Hevy (github.com/hevyapp/hevy-gpt).
const LIFT_IDS = { D04AC939: 'squat', '79D0BB3A': 'bench', C6272009: 'deadlift', '7B8D84E8': 'press', '55E6546F': 'row' };

class HevyError extends Error { constructor(message, status, revoked = false) { super(message); this.status = status; this.revoked = revoked; } }

function localDate(iso, tz) { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)); }

// Se queda con lo que la app usa: fecha, rutina y series. Ni notas, ni fotos, ni descripciones.
function reduce(w, tz) {
  return {
    id: w.id, date: localDate(w.start_time, tz), routine: w.routine_id || null, title: String(w.title || '').slice(0, 80),
    exercises: (w.exercises || []).map(x => ({
      t: x.exercise_template_id, title: String(x.title || 'Ejercicio').slice(0, 80), ...(LIFT_IDS[x.exercise_template_id] && { lift: LIFT_IDS[x.exercise_template_id] }),
      sets: (x.sets || []).filter(s => s.reps >= 1 || s.duration_seconds || s.distance_meters).map(s => ({ type: s.type, weight_kg: s.weight_kg ?? null, reps: s.reps ?? null, ...(s.rpe && { rpe: s.rpe }) })),
    })).filter(x => x.sets.length),
  };
}
// El cuerpo que pide Hevy para guardar una rutina: lo mismo que había, sin los campos que solo son de lectura.
function routineBody(r) {
  return { routine: { title: r.title, folder_id: r.folder_id ?? null, exercises: r.exercises.map(x => ({
    exercise_template_id: x.exercise_template_id, superset_id: x.superset_id ?? null, rest_seconds: x.rest_seconds ?? null,
    ...(x.pinned_notes ? { pinned_notes: x.pinned_notes.map(n => ({ content: n.content })) } : { notes: x.notes ?? null }),
    sets: x.sets.map(s => ({ type: s.type, weight_kg: s.weight_kg ?? null, reps: s.reps ?? null, distance_meters: s.distance_meters ?? null, duration_seconds: s.duration_seconds ?? null, custom_metric: s.custom_metric ?? null, ...(s.rep_range && { rep_range: { start: s.rep_range.start, end: s.rep_range.end } }) })),
  })) } };
}

module.exports = function hevy(cfg, store) {
  const redirect_uri = cfg.baseUrl + '/oauth/callback';
  const call = (url, o = {}) => fetch(url, { ...o, signal: AbortSignal.timeout(15000) }).catch(() => { throw new HevyError('No se puede conectar con Hevy.', 502); });

  async function token(params) {
    const r = await call(cfg.hevyWeb + '/api/token', { method: 'POST', body: new URLSearchParams({ ...params, client_id: cfg.clientId, client_secret: cfg.clientSecret }) });
    const d = await r.json().catch(() => ({}));
    // Solo "invalid_grant" significa que el usuario se desconectó. Un fallo de claves no debe borrar a nadie.
    if (!r.ok || !d.access_token || !d.refresh_token) throw new HevyError('Hevy no ha aceptado la conexión.', 502, d.error === 'invalid_grant');
    return { access: d.access_token, refresh: d.refresh_token, expires: Date.now() + d.expires_in * 1000, user_id: d.user_id, username: d.username };
  }
  // Cada token de renovación sirve una vez: una sola renovación a la vez por persona, aunque haya varias copias de la app.
  async function refresh(id, used) {
    const key = 'token:' + id, end = Date.now() + 25000; let lock;
    while (!(lock = await store.lock(key, 20000))) { if (Date.now() > end) throw new HevyError('No se puede conectar con Hevy.', 502); await new Promise(r => setTimeout(r, 150)); }
    try {
      const t = await store.tokens(id); if (!t) throw new HevyError('Cuenta desconectada.', 401);
      if (t.refresh !== used.refresh) return t.access; // otra copia ya la ha renovado
      try { const n = await token({ grant_type: 'refresh_token', refresh_token: t.refresh }); await store.saveTokens(id, n); return n.access; }
      catch (e) { const n = e.revoked && await store.tokens(id); if (n && n.refresh !== t.refresh) return n.access; throw e; } // la persona ha vuelto a entrar mientras tanto
    } finally { await store.unlock(key, lock).catch(() => {}); }
  }
  // Pide la primera página y después las demás de cuatro en cuatro, en orden.
  async function pages(ask) {
    const first = await ask(1), all = [first];
    for (let p = 2; p <= first.page_count; p += 4) all.push(...await Promise.all(Array.from({ length: Math.min(4, first.page_count - p + 1) }, (_, i) => ask(p + i))));
    return all;
  }
  async function get(id, path, o = {}) {
    const t = await store.tokens(id);
    if (!t) throw new HevyError('Cuenta desconectada.', 401);
    const ask = a => call(cfg.hevyApi + path, { ...o, headers: { Authorization: 'Bearer ' + a, ...o.headers } });
    let r = await ask(t.expires < Date.now() + 60000 ? await refresh(id, t) : t.access);
    if (r.status === 401) r = await ask(await refresh(id, t));
    if (r.status === 429) throw new HevyError('Hevy ha recibido demasiadas peticiones. Prueba dentro de 5 minutos.', 503);
    if (!r.ok) throw new HevyError('Hevy no ha respondido bien.', r.status === 404 ? 404 : 502);
    return r.json();
  }
  return {
    authorizeUrl: state => `${cfg.hevyWeb}/oauth/authorize?` + new URLSearchParams({ client_id: cfg.clientId, redirect_uri, state }),
    exchange: code => token({ grant_type: 'authorization_code', code, redirect_uri }),
    workout: (id, workoutId) => get(id, '/v1/workouts/' + encodeURIComponent(workoutId)),
    routine: async (id, rid) => (await get(id, '/v1/routines/' + encodeURIComponent(rid))).routine,
    putRoutine: (id, r) => get(id, '/v1/routines/' + encodeURIComponent(r.id), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(routineBody(r)) }),
    routines: async id => (await pages(page => get(id, '/v1/routines?' + new URLSearchParams({ page, pageSize: 10 })))).flatMap(d => d.routines),
    // Busca solo las fichas que faltan y para en cuanto las tiene.
    async templates(id, wanted) {
      const left = new Set(wanted), found = [];
      for (let page = 1, pages = 1; page <= pages && left.size; page++) { const d = await get(id, '/v1/exercise_templates?' + new URLSearchParams({ page, pageSize: 100 })); for (const t of d.exercise_templates) if (left.delete(t.id)) found.push(t); pages = d.page_count; }
      return [...found, ...[...left].map(id => ({ id, type: '', equipment: '', thumbnail_url: '', primary_muscle_group: '' }))];
    },
    events: async (id, since) => (await pages(page => get(id, '/v1/workouts/events?' + new URLSearchParams({ page, pageSize: 10, since })))).flatMap(d => d.events),
    validSignature(raw, header = '') {
      const want = Buffer.from('sha256=' + createHmac('sha256', cfg.clientSecret).update(raw).digest('hex')), got = Buffer.from(header);
      return got.length === want.length && timingSafeEqual(got, want);
    },
  };
};
Object.assign(module.exports, { HevyError, reduce, localDate, LIFT_IDS });
