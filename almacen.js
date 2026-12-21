// Base de datos. El mismo SQL sirve para SQLite (demo y ordenador) y Postgres (Netlify). Los tokens de Hevy se guardan cifrados.
const { randomBytes, createCipheriv, createDecipheriv, createHash } = require('node:crypto');
const hash = s => createHash('sha256').update(s).digest('hex');

// Debe coincidir con netlify/database/migrations (lo comprueba una prueba).
const SCHEMA = [`CREATE TABLE leagues(code TEXT PRIMARY KEY, name TEXT NOT NULL, start TEXT NOT NULL, tz TEXT NOT NULL, last TEXT);
CREATE TABLE users(id TEXT PRIMARY KEY, name TEXT NOT NULL, tokens TEXT NOT NULL, bodyweight DOUBLE PRECISION, tbl TEXT, tz TEXT NOT NULL DEFAULT 'Europe/Madrid', goal INTEGER NOT NULL DEFAULT 3, unit TEXT NOT NULL DEFAULT 'kg', gear TEXT, since TEXT, seen INTEGER NOT NULL DEFAULT -1, routines_ok INTEGER NOT NULL DEFAULT 1, consent_at TEXT, synced TEXT, league TEXT REFERENCES leagues(code), division INTEGER, share_at TEXT);
CREATE TABLE workouts("user" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, id TEXT NOT NULL, date TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY("user",id));
CREATE TABLE routines("user" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, id TEXT NOT NULL, pos INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY("user",id));
CREATE TABLE templates("user" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, id TEXT NOT NULL, type TEXT NOT NULL, equipment TEXT NOT NULL, PRIMARY KEY("user",id));
CREATE TABLE xp(n INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, "user" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, date TEXT NOT NULL, kind TEXT NOT NULL, amount INTEGER NOT NULL, detail TEXT NOT NULL, UNIQUE("user",key));
CREATE TABLE weeks("user" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, monday TEXT NOT NULL, goal INTEGER NOT NULL, rest INTEGER NOT NULL DEFAULT 0, PRIMARY KEY("user",monday));
CREATE TABLE changes(id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, "user" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, at TEXT NOT NULL, routine TEXT NOT NULL, routine_title TEXT NOT NULL, ex INTEGER NOT NULL, t TEXT NOT NULL, title TEXT NOT NULL, before TEXT NOT NULL, after TEXT NOT NULL, updated TEXT NOT NULL, undone INTEGER NOT NULL DEFAULT 0);
CREATE TABLE skips("user" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, PRIMARY KEY("user",key));
CREATE TABLE sessions(hash TEXT PRIMARY KEY, "user" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires BIGINT NOT NULL);
CREATE TABLE locks(key TEXT PRIMARY KEY, token TEXT NOT NULL, until BIGINT NOT NULL);
CREATE INDEX users_league ON users(league);
`, `ALTER TABLE templates ADD COLUMN thumb TEXT;
`, `ALTER TABLE templates ADD COLUMN muscle TEXT;
`, `CREATE TABLE memberships("user" TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, league TEXT NOT NULL REFERENCES leagues(code) ON DELETE CASCADE, share_at TEXT NOT NULL, PRIMARY KEY("user",league));
CREATE INDEX memberships_league ON memberships(league);
INSERT INTO memberships("user",league,share_at) SELECT id,league,COALESCE(share_at,'2026-01-01T00:00:00.000Z') FROM users WHERE league IS NOT NULL;
`];

// Cada motor ofrece lo mismo: all (una consulta) y batch (varias, todas o ninguna).
function sqlite(file) {
  const { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(file), all = (q, a = []) => db.prepare(q).all(...a);
  db.exec('PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON; PRAGMA journal_mode=WAL;' + SCHEMA[0].replaceAll('INTEGER GENERATED ALWAYS AS IDENTITY', 'INTEGER').replaceAll('CREATE TABLE', 'CREATE TABLE IF NOT EXISTS').replaceAll('CREATE INDEX', 'CREATE INDEX IF NOT EXISTS'));
  for (const m of SCHEMA.slice(1)) try { db.exec(m); } catch {} // ya aplicada
  return {
    all: async (q, a) => all(q, a), close: () => db.close(),
    async batch(list) { db.exec('BEGIN IMMEDIATE'); try { for (const [q, a] of list) all(q, a); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } },
  };
}
function postgres(pool) {
  const pg = q => { let n = 0; return q.replace(/\?/g, () => '$' + ++n); };
  return {
    all: async (q, a = []) => (await pool.query(pg(q), a)).rows, close: () => pool.end(),
    async batch(list) {
      const c = await pool.connect(); let bad;
      try { await c.query('BEGIN'); for (const [q, a = []] of list) await c.query(pg(q), a); await c.query('COMMIT'); }
      catch (e) { bad = e; await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(bad); }
    },
  };
}
// Un INSERT con muchas filas, para no hacer un viaje a la base de datos por cada una.
function rows(into, list, end) {
  const out = [];
  for (let i = 0; i < list.length; i += 200) { const part = list.slice(i, i + 200); out.push([`INSERT INTO ${into} VALUES ${part.map(r => `(${r.map(() => '?')})`)} ${end}`, part.flat()]); }
  return out;
}

module.exports = function almacen(db, keyHex) {
  db = typeof db === 'string' ? sqlite(db) : postgres(db);
  const key = Buffer.from(keyHex, 'hex'), all = (q, ...a) => db.all(q, a), one = async (q, ...a) => (await db.all(q, a))[0], run = async (q, ...a) => { await db.all(q, a); };
  const batch = list => list.length ? db.batch(list) : undefined;
  const seal = o => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv), d = Buffer.concat([c.update(JSON.stringify(o)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64'); };
  const open = s => { const b = Buffer.from(s, 'base64'), c = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)); c.setAuthTag(b.subarray(12, 28)); return JSON.parse(Buffer.concat([c.update(b.subarray(28)), c.final()])); };
  const pack = t => seal({ access: t.access, refresh: t.refresh, expires: t.expires });
  // Cada persona puede estar en varias ligas (memberships). users.league es la que está mirando ahora.
  const dropEmpty = [['UPDATE users SET league=NULL WHERE league IS NOT NULL AND league NOT IN (SELECT league FROM memberships)'], ['DELETE FROM leagues WHERE code NOT IN (SELECT league FROM memberships)']];
  const putWorkouts = (id, list) => rows('workouts("user",id,date,data)', list.map(w => [id, w.id, w.date, JSON.stringify(w)]), 'ON CONFLICT("user",id) DO UPDATE SET date=excluded.date,data=excluded.data');

  return {
    close: () => db.close(),
    // Candados con caducidad: en Netlify puede haber varias copias de la app a la vez.
    async lock(k, ms) { const t = randomBytes(12).toString('hex'), at = Date.now(); return (await all('INSERT INTO locks(key,token,until) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET token=excluded.token,until=excluded.until WHERE locks.until<? RETURNING token', k, t, at + ms, at)).length ? t : null; },
    unlock: (k, t) => run('DELETE FROM locks WHERE key=? AND token=?', k, t),
    user: id => one('SELECT * FROM users WHERE id=?', id), users: async () => (await all('SELECT id FROM users')).map(u => u.id),
    stale: before => all('SELECT id,league FROM users WHERE bodyweight IS NOT NULL AND (synced IS NULL OR synced<?) ORDER BY synced', before),
    // Si la clave de cifrado ha cambiado, la conexión guardada ya no sirve y hay que volver a entrar.
    tokens: async id => { const u = await one('SELECT tokens FROM users WHERE id=?', id); try { return u && open(u.tokens); } catch { return undefined; } },
    saveTokens: (id, t) => run('UPDATE users SET tokens=? WHERE id=?', pack(t), id),
    connect: t => run('INSERT INTO users(id,name,tokens) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,tokens=excluded.tokens', String(t.user_id), t.username || 'Atleta', pack(t)),
    profile: (id, p) => run('UPDATE users SET bodyweight=?,tbl=?,tz=?,goal=?,unit=?,gear=?,since=COALESCE(since,?),consent_at=COALESCE(consent_at,?) WHERE id=?', p.bodyweight, p.table, p.tz, p.goal, p.unit, p.gear || null, p.since, new Date().toISOString(), id),
    putRoutines: (id, list) => batch([['DELETE FROM routines WHERE "user"=?', [id]], ...rows('routines("user",id,pos,data)', [...new Map(list.map((r, i) => [r.id, [id, r.id, i, JSON.stringify(r)]])).values()], 'ON CONFLICT("user",id) DO UPDATE SET pos=excluded.pos,data=excluded.data'), ['UPDATE users SET routines_ok=1 WHERE id=?', [id]]]),
    putRoutine: (id, r) => run('UPDATE routines SET data=? WHERE "user"=? AND id=?', JSON.stringify(r), id, r.id),
    routines: async id => (await all('SELECT data FROM routines WHERE "user"=? ORDER BY pos', id)).map(r => JSON.parse(r.data)), routinesFailed: id => run('UPDATE users SET routines_ok=0 WHERE id=?', id),
    // La miniatura solo se acepta si es una dirección https normal; '' significa que Hevy no tiene.
    putTemplates: (id, list) => batch(rows('templates("user",id,type,equipment,thumb,muscle)', [...new Map(list.map(t => [t.id, [id, t.id, t.type || '', t.equipment || '', /^https:\/\/[^\s"'<>()\\]{1,500}$/.test(t.thumbnail_url || '') ? t.thumbnail_url : '', String(t.primary_muscle_group || '').slice(0, 40)]])).values()], 'ON CONFLICT("user",id) DO UPDATE SET type=excluded.type,equipment=excluded.equipment,thumb=excluded.thumb,muscle=excluded.muscle')),
    templates: async id => new Map((await all('SELECT id,type,equipment,thumb,muscle FROM templates WHERE "user"=?', id)).map(t => [t.id, t])),
    // Las semanas guardan el objetivo que había entonces, y los premios no se repiten ni se quitan.
    addWeeks: (id, mondays, goal) => batch(rows('weeks("user",monday,goal)', mondays.map(m => [id, m, goal]), 'ON CONFLICT DO NOTHING')), weeks: id => all('SELECT monday,goal,rest FROM weeks WHERE "user"=? ORDER BY monday', id),
    rest: (id, monday) => run('UPDATE weeks SET rest=1-rest WHERE "user"=? AND monday=?', id, monday),
    addXp: (id, list) => batch(rows('xp("user",key,date,kind,amount,detail)', list.map(x => [id, x.key, x.date, x.kind, x.amount, x.detail]), 'ON CONFLICT DO NOTHING')),
    xp: id => all('SELECT key,date,kind,amount,detail FROM xp WHERE "user"=? ORDER BY n', id), totalXp: async id => (await one('SELECT CAST(COALESCE(sum(amount),0) AS INTEGER) n FROM xp WHERE "user"=?', id)).n, seen: (id, n) => run('UPDATE users SET seen=? WHERE id=? AND seen<?', n, id, n),
    addChange: (id, c) => run('INSERT INTO changes("user",at,routine,routine_title,ex,t,title,before,after,updated) VALUES(?,?,?,?,?,?,?,?,?,?)', id, new Date().toISOString(), c.routine, c.routineTitle, c.ex, c.t, c.title, JSON.stringify(c.before), JSON.stringify(c.after), c.updated),
    changes: async id => (await all('SELECT * FROM changes WHERE "user"=? ORDER BY id DESC LIMIT 20', id)).map(c => ({ ...c, before: JSON.parse(c.before), after: JSON.parse(c.after) })), undone: (id, n) => run('UPDATE changes SET undone=1 WHERE "user"=? AND id=?', id, n),
    skip: (id, k) => run('INSERT INTO skips("user",key) VALUES(?,?) ON CONFLICT DO NOTHING', id, k), skips: async id => new Set((await all('SELECT key FROM skips WHERE "user"=?', id)).map(s => s.key)),
    remove: id => batch([['DELETE FROM users WHERE id=?', [id]], ...dropEmpty]),
    synced: (id, at) => run('UPDATE users SET synced=? WHERE id=?', at, id),
    putWorkouts: (id, list) => batch(putWorkouts(id, list)), dropWorkout: (id, w) => run('DELETE FROM workouts WHERE "user"=? AND id=?', id, w),
    // Guarda de una vez todo lo leído de Hevy: cambios, borrados y limpieza de lo antiguo.
    update: (id, put, drop, before, at) => batch([...drop.map(w => ['DELETE FROM workouts WHERE "user"=? AND id=?', [id, w]]), ...putWorkouts(id, put), ['DELETE FROM workouts WHERE "user"=? AND date<?', [id, before]], ['UPDATE users SET synced=? WHERE id=?', [at, id]]]),
    workouts: async id => (await all('SELECT data FROM workouts WHERE "user"=? ORDER BY date,id', id)).map(r => JSON.parse(r.data)),
    async newSession(user) { const t = randomBytes(32).toString('base64url'); await batch([['DELETE FROM sessions WHERE expires<?', [Date.now()]], ['INSERT INTO sessions(hash,"user",expires) VALUES(?,?,?)', [hash(t), user, Date.now() + 30 * 864e5]]]); return t; },
    session: async t => t ? (await one('SELECT "user" FROM sessions WHERE hash=? AND expires>?', hash(t), Date.now()))?.user : undefined,
    endSession: async t => { if (t) await run('DELETE FROM sessions WHERE hash=?', hash(t)); },
    league: c => one('SELECT * FROM leagues WHERE code=?', c), members: c => all('SELECT u.*,m.share_at AS share_at FROM memberships m JOIN users u ON u.id=m."user" WHERE m.league=? ORDER BY m.share_at,u.id', c),
    leaguesOf: id => all('SELECT l.code,l.name FROM memberships m JOIN leagues l ON l.code=m.league WHERE m."user"=? ORDER BY m.share_at,l.code', id),
    codes: async () => (await all('SELECT code FROM leagues')).map(l => l.code),
    pick: (id, code) => run('UPDATE users SET league=? WHERE id=? AND EXISTS(SELECT 1 FROM memberships WHERE "user"=? AND league=?)', code, id, id, code),
    createLeague: l => run('INSERT INTO leagues(code,name,start,tz) VALUES(?,?,?,?)', l.code, l.name, l.start, l.tz),
    join: (id, code) => batch([['INSERT INTO memberships("user",league,share_at) VALUES(?,?,?) ON CONFLICT("user",league) DO NOTHING', [id, code, new Date().toISOString()]], ['UPDATE users SET league=? WHERE id=?', [code, id]]]),
    leave: (id, code) => batch([['DELETE FROM memberships WHERE "user"=? AND league=?', [id, code]], ['UPDATE users SET league=(SELECT league FROM memberships WHERE "user"=? ORDER BY share_at LIMIT 1) WHERE id=? AND league=?', [id, id, code]], ...dropEmpty]),
    // Solo avanza si nadie ha cerrado ya esa temporada.
    nextSeason: (code, from, to, swap, last) => {
      const move = (id, d) => ['UPDATE users SET division=? WHERE id=? AND league=? AND EXISTS(SELECT 1 FROM leagues WHERE code=? AND start=?)', [d, id, code, code, from]];
      return batch([...(swap ? [move(swap.up, 1), move(swap.down, 2)] : []), ['UPDATE leagues SET start=?,last=? WHERE code=? AND start=?', [to, last ? JSON.stringify(last) : null, code, from]]]);
    },
  };
};
module.exports.SCHEMA = SCHEMA;
