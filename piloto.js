// REP INTELLIGENCE y REP STRENGTH. Reglas fijas: con los mismos entrenos sale siempre lo mismo.
{
  const { e1rm, level, TABLES, msg: m } = Motor, LB = 0.45359237;
  const STEP = { kg: { barbell: 2.5, dumbbell: 2, kettlebell: 4, machine: 5 }, lb: { barbell: 5, dumbbell: 5, kettlebell: 10, machine: 10 } };
  // Barra y discos de cada gimnasio. La persona puede quitar los que no tenga.
  const GEAR = { kg: { bar: 20, plates: [25, 20, 15, 10, 5, 2.5, 1.25] }, lb: { bar: 45, plates: [45, 35, 25, 10, 5, 2.5] } }, BARS = { kg: [20, 15, 10], lb: [45, 35, 25] };
  const RULES = { minSessions: 2, stall: 3, drop: .9, deload: .9, longBreak: 28, bigStep: .1, hardRpe: 9.5, range: [8, 12], history: 8 };
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const sum = a => a.reduce((x, y) => x + y, 0), main = s => s.type !== 'warmup' && s.type !== 'dropset';
  const round = (v, step) => Math.round(v / step) * step, clean = v => Math.round(v * 1000) / 1000;

  // Sesiones de un ejercicio, de la más reciente a la más antigua. Si se repite en la rutina, respeta su turno.
  function sessions(workouts, t, turn = 0, routine) {
    const all = workouts.map(w => { const x = w.exercises.filter(x => x.t === t)[turn]; const sets = x ? x.sets.filter(s => main(s) && s.reps >= 1) : []; return sets.length ? { date: w.date, routine: w.routine, sets } : null; }).filter(Boolean).sort((a, b) => a.date < b.date ? 1 : -1);
    const own = all.filter(s => s.routine === routine);
    return routine && own.length >= RULES.minSessions ? own : all;
  }
  const top = s => Math.max(0, ...s.sets.map(x => x.weight_kg || 0)), reps = s => sum(s.sets.map(x => x.reps));
  // Compara dos sesiones en las mismas series: 1 mejor, 0 igual, -1 claramente peor.
  function compare(a, b) {
    const n = Math.min(a.sets.length, b.sets.length), A = { sets: a.sets.slice(0, n) }, B = { sets: b.sets.slice(0, n) };
    if (!top(a) || !top(b)) return reps(A) > reps(B) ? 1 : reps(A) < reps(B) * RULES.drop ? -1 : 0;
    const score = x => sum(x.sets.map(s => (s.weight_kg || 0) * (1 + s.reps / 30))), r = score(A) / score(B);
    return r > 1.002 ? 1 : r < .95 ? -1 : 0;
  }

  // x: ejercicio de la rutina; type y equipment vienen de la ficha del ejercicio en Hevy.
  function recommend({ x, turn = 0, routine, workouts, today, unit = 'kg', type, equipment, gear, hist = sessions(workouts, x.exercise_template_id, turn, routine) }) {
    const plan = x.sets.map((s, i) => ({ ...s, i })).filter(main), n = plan.length, base = { t: x.exercise_template_id, title: x.title, index: x.index, equipment: equipment || null };
    const none = (code, why) => ({ ...base, action: 'none', code, why, sets: null, last: hist[0] || null, trend: null, confidence: null });
    if (!n) return none('empty', m`Esta rutina no tiene series de trabajo para este ejercicio.`);
    if (/duration|distance/.test(type || '') || plan.some(s => s.duration_seconds || s.distance_meters)) return none('type', m`Se mide por tiempo o distancia, y de momento solo analizamos peso y repeticiones.`);
    if (!type) return none('type', m`Hevy no nos ha dado la ficha de este ejercicio, así que no sabemos cómo progresa.`);
    if (hist.length < RULES.minSessions) return none('few', hist.length ? m`Solo hay un entreno de este ejercicio. Con uno más ya podremos recomendar.` : m`Todavía no hay entrenos de este ejercicio.`);

    const last = hist[0], ranged = plan.find(s => s.rep_range?.start && s.rep_range?.end)?.rep_range, fixed = plan.find(s => s.reps)?.reps;
    const [lo, hi] = ranged ? [ranged.start, ranged.end] : fixed ? [fixed, fixed] : RULES.range;
    const assisted = /assisted/.test(type), loaded = top(last) > 0, u = unit === 'lb' ? LB : 1;
    const U = unit === 'lb' ? 'lb' : 'kg', least = STEP[U][equipment] || (U === 'lb' ? 5 : 2.5), onBar = equipment === 'barbell', { bar, plates } = gear || GEAR[U];
    const jump = onBar ? Math.max(least, 2 * Math.min(...plates)) : least, step = jump * u;
    // Con barra, solo pesos que se puedan montar con los discos que hay.
    const fit = (k, up) => { const n = (k / u - bar) / jump; return !onBar || n < 0 ? k : (bar + jump * (up ? Math.ceil(n - .02) : Math.floor(n + .02))) * u; };
    const down = (k, v) => onBar && k / u >= bar - .02 ? Math.max(bar * u, fit(v, false)) : v, next = k => fit(k + least * u, true);
    // Cada serie se compara con la misma serie del último entreno. Si no se hizo, no se inventa: se queda lo que pone la rutina.
    const got = i => last.sets[i], miss = i => !got(i), kgNow = plan.map((p, i) => got(i) ? got(i).weight_kg ?? null : p.weight_kg ?? null);
    const rng = i => { const p = plan[i]; return p.rep_range?.start && p.rep_range?.end ? [p.rep_range.start, p.rep_range.end] : p.reps ? [p.reps, p.reps] : [lo, hi]; }, L = i => rng(i)[0], H = i => rng(i)[1];
    const reached = i => !miss(i) && got(i).reps >= H(i);
    const gap = daysBetween(last.date, today), cmp = compare(last, hist[1]), trend = cmp > 0 ? 'sube' : cmp < 0 ? 'baja' : 'igual';
    const recent = hist.filter(s => daysBetween(s.date, today) <= 56).length;
    const confidence = recent >= 5 && gap <= 14 ? 'alta' : recent >= 3 && gap <= 21 ? 'media' : 'baja';
    const done = last.sets.length >= n, full = done && plan.every((_, i) => reached(i)), low = sum(plan.map((_, i) => miss(i) ? 0 : got(i).reps - L(i))) / Math.min(n, last.sets.length) < -.5;
    const rpe = last.sets.map(s => s.rpe).filter(Boolean), hard = rpe.length && sum(rpe) / rpe.length >= RULES.hardRpe, wasFull = hist[1].sets.length >= n && hist[1].sets.slice(0, n).every(s => s.reps >= hi) && top(hist[1]) === top(last);
    const tail = hist.slice(0, RULES.stall), before = hist[RULES.stall], stuck = !!before && tail.every(s => top(s) === top(before) && compare(s, before) <= 0);
    const change = f => kgNow.map((k, i) => k === null || miss(i) ? k : clean(Math.max(0, f(k))));
    // Con muy poco peso ya no se puede bajar un escalón: se mantiene.
    const ease = k => assisted ? k + step : k <= step ? k : down(k, Math.max(step, Math.min(k - step, round(k * RULES.deload, step)))), less = k => assisted ? k + step : k <= step ? k : down(k, k - step), target = i => miss(i) ? L(i) : Math.min(H(i), Math.max(L(i), got(i).reps + 1));
    const limit = w => Math.max(next(w), onBar ? fit(w * (1 + RULES.bigStep), false) : Math.floor(w * (1 + RULES.bigStep) / (least * u) + 1e-9) * least * u);
    const out = (action, code, why, kg, rp, options) => {
      let capped = 0; const sets = plan.map((p, i) => {
        const w = p.weight_kg, r = miss(i) ? p.reps ?? L(i) : typeof rp === 'function' ? rp(i) : rp;
        if (!assisted && w > 0 && kg[i] > w + .01 && kg[i] > limit(w) + .01) { capped++; return { kg: clean(limit(w)), reps: L(i) }; }
        return { kg: kg[i], reps: r };
      });
      if (capped) [action, code, why] = ['up', 'cap', m`Tu último entreno fue bastante más pesado que lo que pone tu rutina. Para no dar un salto brusco, cada serie sube como mucho un 10 %: la técnica primero.`];
      return { ...base, action, code, why, options: options || null, range: [lo, hi], guessed: !ranged && !fixed, sets, last, trend, confidence, step: clean(step), history: hist.slice(0, RULES.history).map(s => ({ date: s.date, kg: top(s), reps: reps(s) })) };
    };

    const floor = onBar && loaded && Math.abs(Math.max(...kgNow) / u - bar) < .05, empty = () => out('hold', 'floor', m`Tocaría bajar el peso, pero ya estás con la barra vacía. Repite con menos repeticiones y cuida la técnica.`, kgNow, L);
    if (gap > RULES.longBreak) return loaded && !floor ? out('down', 'break', m`Han pasado ${Math.floor(gap / 7)} semanas desde la última vez. Vuelve con algo menos de carga y recupera el ritmo.`, change(ease), L) : out('hold', 'break', m`Han pasado ${Math.floor(gap / 7)} semanas desde la última vez. Empieza por el mínimo del rango.`, kgNow, L);
    if (!done) return out('hold', 'sets', m`La última vez hiciste ${last.sets.length} de ${n} series. Repite las que hiciste; en las que faltan dejamos lo que pone tu rutina. Completa todas antes de subir.`, kgNow, target);
    if (full && loaded) {
      if (hard && !wasFull) return out('hold', 'rpe', m`Llegaste a ${hi} repeticiones en todas las series, pero casi al límite (RPE ${Math.round(sum(rpe) / rpe.length * 10) / 10}). Repítelo una vez y después sube.`, kgNow, H);
      const heavy = Math.max(...kgNow), tooBig = !/^bodyweight/.test(type) && (assisted ? step : next(heavy) - heavy) / heavy > RULES.bigStep, extra = plan.every((_, i) => got(i).reps >= H(i) + 2);
      if (tooBig && !extra) return out('reps', 'bigstep', m`El siguiente salto de peso es mayor del 10 %. Llega antes a ${hi + 2} repeticiones en todas las series.`, kgNow, i => H(i) + 2);
      return out('up', 'full', assisted ? m`Completaste las ${n} series con ${hi} repeticiones o más. Toca quitar ayuda y empezar en ${lo}.` : lo < hi ? m`Completaste las ${n} series con ${hi} repeticiones o más. Toca subir el peso y volver a ${lo}.` : m`Completaste las ${n} series con ${hi} repeticiones o más. Toca subir el peso.`, change(k => assisted ? k - step : next(k)), L);
    }
    if (full) return out('reps', 'bodyweight', m`Completaste las ${n} series con ${hi} repeticiones. Sin peso que subir, busca una repetición más en cada una.`, kgNow, i => got(i).reps + 1);
    if (cmp < 0 && hist[2] && compare(hist[1], hist[2]) < 0 && loaded) return floor ? empty() : out('down', 'drop2', m`Llevas dos entrenos seguidos bajando. Quita un 10 % y recupera desde ahí.`, change(ease), H);
    // Un mal día: mismo peso y, como objetivo, volver a las repeticiones del entreno anterior si fue con ese mismo peso.
    const was = i => { const s = hist[1].sets[i], g = got(i); return !g ? L(i) : s && Math.abs((s.weight_kg || 0) - (g.weight_kg || 0)) < .01 ? Math.max(s.reps, g.reps) : g.reps; };
    if (cmp < 0) return out('hold', 'drop', m`Rendiste menos que la vez anterior. Un mal día es normal: repite el peso e intenta volver a las repeticiones de antes.`, kgNow, i => Math.max(L(i), Math.min(H(i), was(i))));
    const groups = new Map(); plan.forEach((_, i) => { if (!miss(i) && kgNow[i] > 0) { const k = String(kgNow[i]); groups.set(k, [...(groups.get(k) || []), i]); } });
    const ups = done && loaded && !assisted && !hard ? [...groups.values()].filter(g => g.every(reached) && (next(kgNow[g[0]]) - kgNow[g[0]]) / kgNow[g[0]] <= RULES.bigStep).flat() : [];
    if (ups.length) return out('up', 'part', m`Subes el peso solo en ${ups.length} de ${n} series: las que llegaron al máximo de repeticiones con ese peso. En las demás, mantén el peso y suma una repetición.`, kgNow.map((k, i) => ups.includes(i) ? clean(next(k)) : k), i => ups.includes(i) ? L(i) : target(i));
    if (stuck && loaded) return floor ? empty() : out('down', 'stall', m`Llevas ${RULES.stall + 1} entrenos sin mejorar con este peso. Baja un 10 % y vuelve a subir.`, change(ease), H, ['Añadir una serie con el mismo peso', 'Cambiar el rango de repeticiones unas semanas', 'Descansar más entre series']);
    if (low && loaded) return floor ? empty() : out('down', 'low', m`Te quedaste por debajo de ${lo} repeticiones. Con un poco menos de peso trabajarás dentro del rango.`, change(less), L);
    return out('reps', 'double', lo < hi ? m`Aún no llegas a ${hi} repeticiones en todas las series. Mantén el peso y suma una donde puedas.` : m`Aún no completas ${hi} repeticiones en todas las series. Mantén el peso hasta lograrlo.`, kgNow, target);
  }

  // Comprueba las reglas con el propio historial: las veces que tocaba subir y la persona subió, ¿aguantó el peso nuevo?
  // Cada recomendación pasada se calcula solo con lo que se sabía ese día.
  function check(routines, workouts, { unit, gear, card }) {
    const seen = new Set(), out = [];
    for (const r of routines) {
      const turns = {};
      for (const x of r.exercises) {
        const t = x.exercise_template_id, turn = turns[t] = (turns[t] ?? -1) + 1, f = card(t), n = x.sets.filter(main).length, all = sessions(workouts, t, turn, r.id);
        if (!n || !f?.type || /assisted/.test(f.type)) continue;
        for (let i = 0; i + RULES.minSessions < all.length; i++) {
          const s = all[i], key = t + s.date; if (seen.has(key)) continue;
          const rec = recommend({ x, hist: all.slice(i + 1), today: s.date, unit, gear, type: f.type, equipment: f.equipment }); if (rec.action !== 'up') continue;
          const want = Math.max(...rec.sets.map(s => s.kg)), kg = top(s); if (kg <= top(all[i + 1]) + .1 || kg > want + .3) continue; // no subió, o subió más de lo que tocaba
          seen.add(key); out.push({ date: s.date, title: x.title, kg, reps: s.sets.map(s => s.reps), ok: s.sets.length >= n && s.sets.slice(0, n).every(s => s.reps >= rec.range[0]) });
        }
      }
    }
    const list = out.sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 10);
    return { n: list.length, ok: list.filter(x => x.ok).length, list };
  }

  // Hevy no tiene calendario. La siguiente rutina es la que lleva más tiempo sin hacerse entre las que usas.
  function nextRoutine(routines, workouts, today) {
    const last = id => workouts.reduce((m, w) => w.routine === id && w.date > m ? w.date : m, ''), list = routines.filter(r => r.exercises.length).map(r => ({ id: r.id, last: last(r.id) }));
    const active = list.filter(r => r.last && daysBetween(r.last, today) <= 42).sort((a, b) => a.last < b.last ? -1 : 1);
    return (active[0] || list.sort((a, b) => a.last > b.last ? -1 : 1)[0])?.id || null;
  }

  // Ficha de cada ejercicio. Solo los cinco básicos tienen nivel; el resto muestra su evolución.
  function strength(workouts, bodyweight, table) {
    const by = new Map();
    for (const w of [...workouts].sort((a, b) => a.date < b.date ? -1 : 1)) for (const x of w.exercises) {
      const s = x.sets.filter(s => s.type !== 'warmup' && s.weight_kg > 0 && s.reps >= 1); if (!s.length) continue;
      const e = by.get(x.t) || { t: x.t, title: x.title, lift: x.lift || null, points: [] }; e.title = x.title; by.set(x.t, e);
      const best = s.reduce((a, b) => e1rm(b) > e1rm(a) ? b : a), heavy = s.reduce((a, b) => b.weight_kg > a.weight_kg ? b : a), old = e.points.at(-1), p = { date: w.date, e1: clean(e1rm(best)), kg: heavy.weight_kg, reps: heavy.reps, bkg: best.weight_kg, breps: best.reps };
      if (old?.date === w.date) { if (p.e1 > old.e1) e.points[e.points.length - 1] = p; } else e.points.push(p);
    }
    return [...by.values()].map(e => {
      // Una marca un 15 % mejor que todas las de otros días se queda en revisión hasta repetirla.
      const marks = e.points.filter(p => p.e1).sort((a, b) => b.e1 - a.e1), i0 = marks.findIndex((m, i) => !marks[i + 1] || m.e1 <= marks[i + 1].e1 * Motor.RULES.suspicious), best = marks[i0] || null, review = i0 > 0, odd = new Set(marks.slice(0, Math.max(0, i0)));
      const r = { ...e, best, review, max: e.points.reduce((a, p) => !odd.has(p) && (!a || p.kg > a.kg || (p.kg === a.kg && p.reps > a.reps)) ? p : a, null), count: e.points.length };
      if (!e.lift || !best) return r;
      const lv = level(best.e1, bodyweight, table, e.lift), i = Math.floor(lv);
      return { ...r, level: i, pct: i < 5 ? Math.floor((lv - i) * 100) : 100, ratio: best.e1 / bodyweight, next: i < 5 ? TABLES[table][e.lift][i] * bodyweight : null };
    }).sort((a, b) => !!b.lift - !!a.lift || b.count - a.count);
  }
  globalThis.Piloto = { RULES, STEP, LB, GEAR, BARS, recommend, check, nextRoutine, strength, sessions };
}
