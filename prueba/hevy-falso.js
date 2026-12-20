// Imitación de Hevy para probar sin cuentas reales.
const http = require('node:http'), { createHmac } = require('node:crypto');
require('../motor.js'); require('../rangos.js');
const ejemplo = require('../ejemplo.js'), { LIFT_IDS } = require('../hevy.js'), ids = Object.fromEntries(Object.entries(LIFT_IDS).map(([a, b]) => [b, a]));
module.exports = function falso({ day = new Date().toISOString().slice(0, 10), secret = 'secreto' } = {}) {
  const list = ejemplo.people(day), codes = new Map(), access = new Map(), refresh = new Map(), st = { refreshes: 0, ttl: 3600, revoked: new Set(), puts: [], paths: [] };
  let n = 0;
  const people = Object.fromEntries(list.map(p => [p.id, p.workouts])), routines = Object.fromEntries(list.map(p => [p.id, p.routines])), deleted = {};
  const issue = u => { const a = 'a' + ++n, r = 'r' + n; access.set(a, u); refresh.set(r, u); return { access_token: a, refresh_token: r, token_type: 'Bearer', expires_in: st.ttl }; };
  const server = http.createServer(async (q, r) => {
    const u = new URL(q.url, 'http://x'), j = (s, d) => { r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(d)); };
    if (u.pathname === '/oauth/authorize') {
      r.writeHead(200, { 'content-type': 'text/html;charset=utf-8' });
      return r.end('<h1>Hevy simulado</h1>' + list.map(p => { codes.set('c-' + p.id, p.id); return `<p><a href="${u.searchParams.get('redirect_uri')}?code=c-${p.id}&state=${u.searchParams.get('state')}">Entrar como ${p.name}</a></p>`; }).join(''));
    }
    let b = ''; for await (const c of q) b += c;
    if (u.pathname === '/api/token') {
      b = new URLSearchParams(b);
      if (st.badClient || b.get('client_secret') !== secret) return j(401, { error: 'invalid_client' });
      const g = b.get('grant_type') === 'refresh_token', m = g ? refresh : codes, k = b.get(g ? 'refresh_token' : 'code'), id = m.get(k); m.delete(k);
      if (!id || st.revoked.has(id)) return j(400, { error: 'invalid_grant' });
      if (g) { st.refreshes++; return j(200, issue(id)); }
      return j(200, { ...issue(id), user_id: 'uid-' + id, username: list.find(p => p.id === id).name });
    }
    const id = access.get((q.headers.authorization || '').slice(7)); if (!id || st.revoked.has(id)) return j(401, {});
    const page = +(u.searchParams.get('page') || 1), size = +(u.searchParams.get('pageSize') || 10), cut = a => a.slice(page * size - size, page * size), count = a => Math.max(1, Math.ceil(a.length / size)); st.paths.push(q.method + ' ' + u.pathname);
    if (u.pathname === '/v1/workouts/events') {
      const since = u.searchParams.get('since'); if (size > 10) return j(400, {});
      const ev = [...people[id].filter(w => Date.parse(w.updated_at) >= Date.parse(since) && Date.parse(w.start_time) < Date.now()).map(workout => ({ type: 'updated', workout, t: workout.updated_at })), ...(deleted[id] || []).map(d => ({ type: 'deleted', id: d, t: '9' }))].sort((a, b) => a.t < b.t ? 1 : -1);
      return j(200, { page, page_count: count(ev), events: cut(ev) });
    }
    if (u.pathname === '/v1/exercise_templates') return size > 100 ? j(400, {}) : j(200, { page, page_count: count(ejemplo.templates), exercise_templates: cut(ejemplo.templates.map(t => ({ ...t, thumbnail_url: t.id === ids.bench ? 'https://img.example/banca.png' : t.id === ids.row ? 'javascript:alert(1)' : null }))) });
    if (st.noRoutines && u.pathname.startsWith('/v1/routines')) return j(403, {});
    if (u.pathname === '/v1/routines') return size > 10 ? j(400, {}) : j(200, { page, page_count: count(routines[id]), routines: cut(routines[id]) });
    const rt = routines[id].find(x => u.pathname === '/v1/routines/' + x.id);
    if (rt && q.method === 'PUT') {
      const d = JSON.parse(b).routine; st.puts.push(d);
      rt.title = d.title; rt.updated_at = new Date(Date.now() + ++n).toISOString();
      rt.exercises = d.exercises.map((x, index) => ({ index, title: ejemplo.templates.find(t => t.id === x.exercise_template_id).title, ...x, pinned_notes: x.pinned_notes.map((c, i) => ({ id: 'n' + ++n + i, ...c })), sets: x.sets.map((s, index) => ({ index, rep_range: null, ...s })) }));
      return j(200, { routine: rt });
    }
    if (rt) return j(200, { routine: rt });
    const w = people[id].find(w => u.pathname === '/v1/workouts/' + w.id); return w ? j(200, w) : j(404, {});
  });
  return { server, st, list, people, routines, deleted, ids, sign: b => 'sha256=' + createHmac('sha256', secret).update(b).digest('hex'), expire: () => access.clear() };
};
