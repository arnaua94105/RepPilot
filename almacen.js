// Base de datos SQLite. Los tokens de Hevy se guardan cifrados.
const { DatabaseSync } = require('node:sqlite');
const { randomBytes, createCipheriv, createDecipheriv, createHash } = require('node:crypto');
const hash = s => createHash('sha256').update(s).digest('hex');

module.exports = function almacen(file, keyHex) {
  const key = Buffer.from(keyHex, 'hex'), db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS leagues(code TEXT PRIMARY KEY, name TEXT NOT NULL, start TEXT NOT NULL, tz TEXT NOT NULL, last TEXT);
  CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, name TEXT NOT NULL, tokens TEXT NOT NULL, bodyweight REAL, tbl TEXT, tz TEXT NOT NULL DEFAULT 'Europe/Madrid', goal INTEGER NOT NULL DEFAULT 3, unit TEXT NOT NULL DEFAULT 'kg', gear TEXT, since TEXT, seen INTEGER NOT NULL DEFAULT -1, routines_ok INTEGER NOT NULL DEFAULT 1, consent_at TEXT, synced TEXT, league TEXT REFERENCES leagues(code), division INTEGER, share_at TEXT);
  CREATE TABLE IF NOT EXISTS workouts(user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, id TEXT NOT NULL, date TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY(user,id));
  CREATE TABLE IF NOT EXISTS routines(user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, id TEXT NOT NULL, pos INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(user,id));
  CREATE TABLE IF NOT EXISTS templates(user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, id TEXT NOT NULL, type TEXT NOT NULL, equipment TEXT NOT NULL, PRIMARY KEY(user,id));
  CREATE TABLE IF NOT EXISTS xp(n INTEGER PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, date TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, detail TEXT NOT NULL, UNIQUE(user,key));
  CREATE TABLE IF NOT EXISTS weeks(user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, monday TEXT NOT NULL, goal INTEGER NOT NULL, rest INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user,monday));
  CREATE TABLE IF NOT EXISTS changes(id INTEGER PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at TEXT NOT NULL, routine TEXT NOT NULL, routine_title TEXT NOT NULL, ex INTEGER NOT NULL, t TEXT NOT NULL, title TEXT NOT NULL, before TEXT NOT NULL, after TEXT NOT NULL, updated TEXT NOT NULL, undone INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS skips(user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, PRIMARY KEY(user,key));
  CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);`);
  if (!db.prepare('PRAGMA table_info(users)').all().some(c => c.name === 'gear')) db.exec('ALTER TABLE users ADD COLUMN gear TEXT');
  const run = (q, ...a) => db.prepare(q).run(...a), one = (q, ...a) => db.prepare(q).get(...a), all = (q, ...a) => db.prepare(q).all(...a);
  const tx = f => { db.exec('BEGIN IMMEDIATE'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
  const seal = o => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv), d = Buffer.concat([c.update(JSON.stringify(o)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64'); };
  const open = s => { const b = Buffer.from(s, 'base64'), c = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); c.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([c.update(b.subarray(28)), c.final()])); };
  const pack = t => seal({ access: t.access, refresh: t.refresh, expires: t.expires });
  const dropEmpty = () => run('DELETE FROM leagues WHERE code NOT IN (SELECT league FROM users WHERE league IS NOT NULL)');

  return {
    close: () => db.close(),
    user: id => one('SELECT * FROM users WHERE id=?', id), users: () => all('SELECT id FROM users').map(u => u.id),
    tokens: id => { const u = one('SELECT tokens FROM users WHERE id=?', id); return u && open(u.tokens); },
    saveTokens: (id, t) => run('UPDATE users SET tokens=? WHERE id=?', pack(t), id),
    connect: t => run('INSERT INTO users(id,name,tokens) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,tokens=excluded.tokens', t.user_id, t.username || 'Atleta', pack(t)),
    profile: (id, p) => run('UPDATE users SET bodyweight=?,tbl=?,tz=?,goal=?,unit=?,gear=?,since=COALESCE(since,?),consent_at=COALESCE(consent_at,?) WHERE id=?', p.bodyweight, p.table, p.tz, p.goal, p.unit, p.gear || null, p.since, new Date().toISOString(), id),
    putRoutines: (id, list) => tx(() => { run('DELETE FROM routines WHERE user=?', id); list.forEach((r, i) => run('INSERT OR REPLACE INTO routines VALUES(?,?,?,?)', id, r.id, i, JSON.stringify(r))); run('UPDATE users SET routines_ok=1 WHERE id=?', id); }),
    putRoutine: (id, r) => run('UPDATE routines SET data=? WHERE user=? AND id=?', JSON.stringify(r), id, r.id),
    routines: id => all('SELECT data FROM routines WHERE user=? ORDER BY pos', id).map(r => JSON.parse(r.data)), routinesFailed: id => run('UPDATE users SET routines_ok=0 WHERE id=?', id),
    putTemplates: (id, list) => list.forEach(t => run('INSERT OR REPLACE INTO templates VALUES(?,?,?,?)', id, t.id, t.type || '', t.equipment || '')), templates: id => new Map(all('SELECT * FROM templates WHERE user=?', id).map(t => [t.id, t])),
    // Las semanas guardan el objetivo que había entonces, y los premios no se repiten ni se quitan.
    addWeek: (id, monday, goal) => run('INSERT OR IGNORE INTO weeks(user,monday,goal) VALUES(?,?,?)', id, monday, goal), weeks: id => all('SELECT monday,goal,rest FROM weeks WHERE user=? ORDER BY monday', id),
    rest: (id, monday) => run('UPDATE weeks SET rest=1-rest WHERE user=? AND monday=?', id, monday),
    addXp: (id, list) => tx(() => { for (const x of list) run('INSERT OR IGNORE INTO xp(user,key,date,kind,amount,detail) VALUES(?,?,?,?,?,?)', id, x.key, x.date, x.kind, x.amount, x.detail); }),
    xp: id => all('SELECT date,kind,amount,detail FROM xp WHERE user=? ORDER BY n', id), totalXp: id => one('SELECT COALESCE(sum(amount),0) n FROM xp WHERE user=?', id).n, seen: (id, n) => run('UPDATE users SET seen=MAX(seen,?) WHERE id=?', n, id),
    addChange: (id, c) => run('INSERT INTO changes(user,at,routine,routine_title,ex,t,title,before,after,updated) VALUES(?,?,?,?,?,?,?,?,?,?)', id, new Date().toISOString(), c.routine, c.routineTitle, c.ex, c.t, c.title, JSON.stringify(c.before), JSON.stringify(c.after), c.updated),
    changes: id => all('SELECT * FROM changes WHERE user=? ORDER BY id DESC LIMIT 20', id).map(c => ({ ...c, before: JSON.parse(c.before), after: JSON.parse(c.after) })), undone: (id, n) => run('UPDATE changes SET undone=1 WHERE user=? AND id=?', id, n),
    skip: (id, k) => run('INSERT OR IGNORE INTO skips VALUES(?,?)', id, k), skips: id => new Set(all('SELECT key FROM skips WHERE user=?', id).map(s => s.key)),
    remove: id => tx(() => { run('DELETE FROM users WHERE id=?', id); dropEmpty(); }),
    synced: (id, at) => run('UPDATE users SET synced=? WHERE id=?', at, id),
    putWorkout: (id, w) => run('INSERT INTO workouts VALUES(?,?,?,?) ON CONFLICT(user,id) DO UPDATE SET date=excluded.date,data=excluded.data', id, w.id, w.date, JSON.stringify(w)),
    dropWorkout: (id, w) => run('DELETE FROM workouts WHERE user=? AND id=?', id, w), prune: (id, before) => run('DELETE FROM workouts WHERE user=? AND date<?', id, before),
    workouts: id => all('SELECT data FROM workouts WHERE user=?', id).map(r => JSON.parse(r.data)),
    newSession(user) { const t = randomBytes(32).toString('base64url'); run('DELETE FROM sessions WHERE expires<?', Date.now()); run('INSERT INTO sessions VALUES(?,?,?)', hash(t), user, Date.now() + 30 * 864e5); return t; },
    session: t => t ? one('SELECT user FROM sessions WHERE hash=? AND expires>?', hash(t), Date.now())?.user : undefined,
    endSession: t => t && run('DELETE FROM sessions WHERE hash=?', hash(t)),
    league: c => one('SELECT * FROM leagues WHERE code=?', c), members: c => all('SELECT * FROM users WHERE league=?', c),
    createLeague: l => run('INSERT INTO leagues(code,name,start,tz) VALUES(?,?,?,?)', l.code, l.name, l.start, l.tz),
    join: (id, code) => tx(() => {
      const n = d => one('SELECT count(*) n FROM users WHERE league=? AND division=? AND id<>?', code, d, id).n, a = n(1), b = n(2);
      run('UPDATE users SET league=?,division=?,share_at=? WHERE id=?', code, a < 3 || a <= b ? 1 : 2, new Date().toISOString(), id); dropEmpty();
    }),
    leave: id => tx(() => { run('UPDATE users SET league=NULL,division=NULL,share_at=NULL WHERE id=?', id); dropEmpty(); }),
    // Solo avanza si nadie ha cerrado ya esa temporada.
    nextSeason: (code, from, to, swap, last) => tx(() => {
      if (!run('UPDATE leagues SET start=?,last=? WHERE code=? AND start=?', to, last ? JSON.stringify(last) : null, code, from).changes) return;
      if (swap) { run('UPDATE users SET division=1 WHERE id=? AND league=?', swap.up, code); run('UPDATE users SET division=2 WHERE id=? AND league=?', swap.down, code); }
    }),
  };
};
