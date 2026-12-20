// REP RANKS: experiencia, rangos, rachas y misiones semanales. Sin interfaz ni red.
// Entreno: { id, date, routine, exercises: [{ t, title, lift, sets: [{ type, weight_kg, reps, rpe }] }] }
{
  const RANKS = [
    { id: 'iron', name: 'Iron', min: 0, color: '#8b9098', text: 'Has empezado. Cada entreno suma.' },
    { id: 'bronze', name: 'Bronze', min: 500, color: '#d98548', text: 'Ya tienes el hábito en marcha.' },
    { id: 'silver', name: 'Silver', min: 1500, color: '#c3ccd1', text: 'Cumples semana tras semana.' },
    { id: 'gold', name: 'Gold', min: 3500, color: '#f2b632', text: 'Tu constancia ya se nota en las marcas.' },
    { id: 'platinum', name: 'Platinum', min: 7000, color: '#9cc3d1', text: 'Meses de trabajo sin atajos.' },
    { id: 'diamond', name: 'Diamond', min: 12000, color: '#8fb8ff', text: 'Mantener este ritmo tiene mucho mérito.' },
    { id: 'bodybuilder', name: 'Bodybuilder', min: 20000, color: '#b07be8', text: 'Entrenar ya forma parte de ti.' },
    { id: 'coach', name: 'Coach', min: 30000, color: '#ef5548', text: 'Rango máximo: eres el ejemplo a seguir.' },
  ];
  // Todo lo que da XP. Cambia aquí los valores.
  const XP = { routine: 100, free: 60, week: 150, record: 50, streak: 200, mission: 100, recordsPerWeek: 2, streakWeeks: 4, minSets: 3, startWeeks: 6 };
  const LABEL = { routine: 'Entreno de tu rutina', free: 'Entreno libre', week: 'Objetivo semanal', record: 'Récord personal', streak: 'Cuatro semanas seguidas', mission: 'Misión' };
  const { addDays, e1rm } = Motor;
  const monday = d => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
  const working = s => s.type !== 'warmup' && s.reps >= 1;
  const valid = w => w.exercises.reduce((a, x) => a + x.sets.filter(s => s.type !== 'warmup').length, 0) >= XP.minSets;

  function rankOf(xp) {
    const i = RANKS.findLastIndex(r => xp >= r.min), next = RANKS[i + 1];
    return { i, xp, next: next ? i + 1 : null, left: next ? next.min - xp : 0, pct: next ? Math.floor((xp - RANKS[i].min) / (next.min - RANKS[i].min) * 100) : 100 };
  }
  // Un entreno al día como mucho: el primero que cumpla el mínimo de series.
  function days(workouts, from, to) {
    const m = new Map();
    for (const w of workouts) if (w.date >= from && w.date <= to && valid(w) && (!m.has(w.date) || (w.routine && !m.get(w.date).routine))) m.set(w.date, w);
    return [...m.values()].sort((a, b) => a.date < b.date ? -1 : 1);
  }
  // Récords: superar en un 1 % lo mejor de al menos dos días anteriores. Un salto de más del 15 % necesita confirmarse otro día.
  function records(workouts) {
    const seen = new Map(), out = [];
    for (const w of [...workouts].sort((a, b) => a.date < b.date ? -1 : 1)) {
      const today = new Map();
      for (const x of w.exercises) for (const s of x.sets) { const v = e1rm(s); if (v > (today.get(x.t)?.v || 0)) today.set(x.t, { v, s, title: x.title }); }
      for (const [t, m] of today) {
        const h = seen.get(t) || { best: 0, dates: new Set, pending: null };
        if (h.dates.size >= 2 && h.best && m.v >= h.best * 1.01 && !h.dates.has(w.date)) {
          if (m.v <= h.best * 1.15 || (h.pending && h.pending.date !== w.date && m.v >= h.pending.v * .95)) { out.push({ date: w.date, t, title: m.title, kg: m.s.weight_kg, reps: m.s.reps }); h.best = m.v; h.pending = null; }
          else h.pending = { v: m.v, date: w.date };
        } else if (h.dates.size < 2 || m.v <= h.best * 1.15) h.best = Math.max(h.best, m.v);
        h.dates.add(w.date); seen.set(t, h);
      }
    }
    return out;
  }

  // Misiones. Ninguna pide entrenar más días: solo cómo entrenar los que ya haces.
  const heavier = (a, b) => a.reduce((n, s) => n + s.reps, 0) > b.reduce((n, s) => n + s.reps, 0);
  const MISSIONS = {
    rutina: { title: 'Sigue el plan', text: 'Completa dos entrenos desde tus rutinas.', level: 'Fácil', goal: 2, count: c => c.days.filter(w => w.routine).length },
    esfuerzo: { title: 'Escucha el esfuerzo', text: 'Anota el RPE en seis series. Así las recomendaciones aciertan más.', level: 'Fácil', goal: 6, count: c => c.week.flatMap(w => w.exercises).flatMap(x => x.sets).filter(s => working(s) && s.rpe).length },
    basicos: { title: 'Vuelve a lo básico', text: 'Entrena dos de los cinco básicos: sentadilla, banca, peso muerto, militar o remo.', level: 'Media', goal: 2, count: c => new Set(c.week.flatMap(w => w.exercises).map(x => x.lift).filter(Boolean)).size },
    reps: {
      title: 'Una repetición más', text: 'Haz más repeticiones que la última vez, con el mismo peso, en dos ejercicios.', level: 'Media', goal: 2,
      count: c => {
        const done = new Set();
        for (const w of c.week) for (const x of w.exercises) {
          const prev = c.before(w.date, x.t); if (!prev) continue;
          const a = x.sets.filter(s => working(s) && s.weight_kg), kg = Math.max(0, ...a.map(s => s.weight_kg)), b = prev.sets.filter(s => working(s) && s.weight_kg === kg), same = a.filter(s => s.weight_kg === kg);
          if (kg && b.length && same.length <= b.length && heavier(same, b)) done.add(x.t);
        }
        return done.size;
      },
    },
    variedad: { title: 'Cuerpo completo', text: 'Trabaja seis ejercicios distintos en la semana.', level: 'Fácil', goal: 6, count: c => new Set(c.week.flatMap(w => w.exercises).map(x => x.t)).size },
    record: { title: 'A por la marca', text: 'Consigue un récord personal en cualquier ejercicio.', level: 'Difícil', goal: 1, count: c => c.records.filter(r => r.date >= c.from && r.date <= c.to).length },
  };
  const ROTATION = [['rutina', 'reps', 'esfuerzo'], ['basicos', 'record', 'variedad'], ['esfuerzo', 'reps', 'basicos'], ['rutina', 'record', 'esfuerzo']];
  function missions(workouts, from) {
    const to = addDays(from, 6), week = workouts.filter(w => w.date >= from && w.date <= to).sort((a, b) => a.date < b.date ? -1 : 1);
    const sorted = [...workouts].sort((a, b) => a.date < b.date ? 1 : -1);
    const c = { from, to, week, days: days(workouts, from, to), records: records(workouts), before: (d, t) => { for (const w of sorted) if (w.date < d) { const x = w.exercises.find(x => x.t === t); if (x) return x; } return null; } };
    return ROTATION[Math.round(Date.parse(from) / 6048e5) % ROTATION.length].map(id => { const m = MISSIONS[id], n = Math.min(m.goal, m.count(c)); return { id, title: m.title, text: m.text, level: m.level, goal: m.goal, n, done: n >= m.goal, xp: XP.mission, ends: to }; });
  }

  // Calcula todos los premios merecidos. Cada uno lleva una clave única: guardarlo dos veces no suma dos veces.
  // weeks: [{ monday, goal, rest }] con el objetivo que había esa semana; since: desde cuándo cuentan las misiones.
  function awards(workouts, weeks, today, since) {
    const out = [], recs = records(workouts); let run = 0;
    const add = (key, date, kind, detail) => out.push({ key, date, kind, amount: XP[kind], detail });
    for (const k of [...weeks].sort((a, b) => a.monday < b.monday ? -1 : 1)) {
      const end = addDays(k.monday, 6), d = days(workouts, k.monday, end);
      d.slice(0, k.goal).forEach((w, i) => add(`entreno:${k.monday}:${i + 1}`, w.date, w.routine ? 'routine' : 'free', w.title || ''));
      recs.filter(r => r.date >= k.monday && r.date <= end).slice(0, XP.recordsPerWeek).forEach((r, i) => add(`marca:${k.monday}:${i + 1}`, r.date, 'record', r.title));
      if (d.length >= k.goal) {
        const date = d[k.goal - 1].date; add(`semana:${k.monday}`, date, 'week', String(k.goal));
        if (++run % XP.streakWeeks === 0) add(`racha:${k.monday}`, date, 'streak', '');
      } else if (!k.rest && end < today) run = 0; // un descanso planificado no rompe la racha
      if (k.monday >= since) for (const m of missions(workouts, k.monday)) if (m.done) add(`mision:${k.monday}:${m.id}`, today < end ? today : end, 'mission', m.title);
    }
    return { list: out, streak: run };
  }
  globalThis.Rangos = { RANKS, XP, LABEL, monday, rankOf, days, records, missions, awards };
}
