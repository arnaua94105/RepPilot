// Motor de rangos y puntos. Sin interfaz: recibe entrenos y devuelve resultados.
// Entreno: { id, date: 'AAAA-MM-DD', exercises: [{ lift, sets: [{ type, weight_kg, reps }] }] }
{
  const RANKS = ['Rookie', 'Trained', 'Strong', 'Advanced', 'Elite', 'Legendary']; // niveles de REP STRENGTH
  const LIFTS = { squat: 'Sentadilla', bench: 'Press banca', deadlift: 'Peso muerto', press: 'Press militar', row: 'Remo con barra' };
  // Veces el peso corporal para llegar a Trained, Strong, Advanced, Elite y Legendary.
  // Escala propia y orientativa. No es un percentil ni compara con otras personas.
  const TABLES = {
    hombre: { squat: [.8, 1.2, 1.6, 2.1, 2.6], bench: [.6, .9, 1.2, 1.55, 1.9], deadlift: [1, 1.5, 2, 2.5, 3], press: [.4, .55, .75, .95, 1.2], row: [.55, .8, 1.05, 1.35, 1.65] },
    mujer: { squat: [.55, .9, 1.25, 1.7, 2.1], bench: [.35, .55, .8, 1.05, 1.35], deadlift: [.7, 1.1, 1.5, 2, 2.5], press: [.25, .4, .55, .7, .9], row: [.35, .55, .75, 1, 1.25] },
  };
  const RULES = {
    days: 28, minLifts: 3, maxReps: 10,
    pointsPerPercent: 10, rankBonus: [1, 1.15, 1.3, 1.5, 1.75, 2], maxPerLift: 80,
    pointsPerSession: 5, sessionsPerWeek: 3,
    suspicious: 1.15, confirm: .95,
  };
  // Frase con huecos: viaja como { k, a } y la interfaz la escribe en el idioma de cada persona.
  const msg = (s, ...a) => ({ k: s.reduce((x, y, i) => x + `{${i - 1}}` + y), a });
  const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const dayDiff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

  // Repetición máxima estimada (Epley). Las series largas o de calentamiento no cuentan.
  function e1rm(s) {
    if (s.type === 'warmup' || !(s.weight_kg > 0) || !(s.reps >= 1 && s.reps <= RULES.maxReps)) return 0;
    return s.reps === 1 ? s.weight_kg : s.weight_kg * (1 + s.reps / 30);
  }
  // Todas las marcas de un ejercicio, con su fecha.
  function marksOf(workouts, lift, from, to) {
    const m = [];
    for (const w of workouts) if (w.date >= from && w.date <= to)
      for (const x of w.exercises) if (x.lift === lift)
        for (const s of x.sets) { const v = e1rm(s); if (v) m.push({ date: w.date, v }); }
    return m;
  }
  // Un salto mayor del 15 % necesita otro día con una marca parecida.
  function credible(marks, base) {
    const sorted = [...marks].sort((a, b) => b.v - a.v);
    if (!base) return { best: sorted[0]?.v || 0, review: false };
    let review = false;
    for (const m of sorted) {
      const confirmed = sorted.some(o => o.date !== m.date && o.v >= m.v * RULES.confirm);
      if (m.v <= base * RULES.suspicious || confirmed) return { best: m.v, review };
      review = true;
    }
    return { best: 0, review };
  }
  function level(value, bodyweight, table, lift) {
    const t = [0, ...TABLES[table][lift]], r = value / bodyweight;
    if (r >= t[5]) return 5;
    const i = t.findLastIndex(x => r >= x);
    return i + (r - t[i]) / (t[i + 1] - t[i]);
  }
  function evaluate(p, start, until) {
    const baseEnd = addDays(start, -1), baseStart = addDays(start, -RULES.days);
    const lifts = Object.keys(LIFTS).map(lift => {
      const base = Math.max(0, ...marksOf(p.workouts, lift, baseStart, baseEnd).map(m => m.v));
      const now = credible(marksOf(p.workouts, lift, start, until), base);
      const best = Math.max(base, now.best);
      if (!best) return { lift, best: 0, level: null, rank: null, gain: 0, points: 0, review: now.review };
      const lv = level(best, p.bodyweight, p.table, lift), rank = Math.floor(lv);
      const gain = base ? Math.max(0, now.best / base - 1) * 100 : 0;
      const bonus = base ? RULES.rankBonus[Math.floor(level(base, p.bodyweight, p.table, lift))] : 1;
      const next = rank < 5 ? TABLES[p.table][lift][rank] * p.bodyweight : null;
      return { lift, base, best, level: lv, rank, gain, next, review: now.review, points: Math.min(RULES.maxPerLift, gain * RULES.pointsPerPercent * bonus) };
    });
    const ranked = lifts.filter(l => l.level !== null), based = lifts.filter(l => l.base);
    const lv = ranked.length >= RULES.minLifts ? ranked.reduce((a, l) => a + l.level, 0) / ranked.length : null;
    const weeks = [new Set, new Set, new Set, new Set];
    for (const w of p.workouts) if (w.date >= start && w.date <= until) weeks[Math.floor(dayDiff(start, w.date) / 7)]?.add(w.date);
    const sessions = weeks.reduce((a, s) => a + Math.min(RULES.sessionsPerWeek, s.size), 0);
    const improve = based.length ? Math.round(based.reduce((a, l) => a + l.points, 0) / based.length) : 0;
    const steady = sessions * RULES.pointsPerSession;
    return { lifts, level: lv, rank: lv === null ? null : Math.floor(lv), improve, steady, sessions, points: improve + steady, review: lifts.filter(l => l.review).map(l => l.lift) };
  }
  // El último de Primera y el mejor de Segunda cambian de división.
  function closeSeason(rows) {
    const d = n => rows.filter(r => r.division === n).sort((a, b) => b.points - a.points);
    const down = d(1).at(-1), up = d(2)[0];
    return down && up ? { up: up.id, down: down.id } : null;
  }
  globalThis.Motor = { RANKS, LIFTS, TABLES, RULES, msg, addDays, e1rm, credible, level, evaluate, closeSeason };
}
