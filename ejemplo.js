// Datos inventados para la demo y las pruebas, con la misma forma que devuelve Hevy. Nunca se mezclan con los reales.
const { addDays } = Motor, { monday } = Rangos, { reduce } = require('./hevy.js');
const EX = {
  bench: ['79D0BB3A', 'Press de banca (barra)', 'weight_reps', 'barbell', 2.5, 'chest'], press: ['7B8D84E8', 'Press militar (barra)', 'weight_reps', 'barbell', 2.5, 'shoulders'],
  deadlift: ['C6272009', 'Peso muerto (barra)', 'weight_reps', 'barbell', 2.5, 'lower_back'], row: ['55E6546F', 'Remo con barra', 'weight_reps', 'barbell', 2.5, 'upper_back'], squat: ['D04AC939', 'Sentadilla (barra)', 'weight_reps', 'barbell', 2.5, 'quadriceps'],
  incline: ['EJ-INCLI', 'Press inclinado (mancuernas)', 'weight_reps', 'dumbbell', 2, 'chest'], dips: ['EJ-FONDO', 'Fondos en paralelas', 'reps_only', 'none', 0, 'triceps'], triceps: ['EJ-TRICE', 'Extensión de tríceps (polea)', 'weight_reps', 'machine', 5, 'triceps'],
  pull: ['EJ-DOMIN', 'Dominadas', 'reps_only', 'none', 0, 'lats'], curl: ['EJ-CURLB', 'Curl de bíceps (mancuernas)', 'weight_reps', 'dumbbell', 2, 'biceps'], legpress: ['EJ-PRENS', 'Prensa de piernas', 'weight_reps', 'machine', 5, 'quadriceps'], legcurl: ['EJ-FEMOR', 'Curl femoral (máquina)', 'weight_reps', 'machine', 5, 'hamstrings'], plank: ['EJ-PLANC', 'Plancha', 'duration', 'none', 0, 'abdominals'],
};
// [ejercicio, kilos de la última vez, rango, sesiones hasta completar el rango, en cuál va ahora, estancado]
const ALEX = [
  ['Empuje', [['bench', 77.5, [6, 10], 5, 5], ['press', 45, [6, 10], 6, 3], ['incline', 26, [8, 12], 5, 5], ['dips', null, [8, 12], 8, 5], ['triceps', 25, [10, 15], 5, 5]]],
  ['Tirón', [['deadlift', 130, [5, 8], 5, 2], ['row', 70, [6, 10], 5, 4], ['pull', null, [6, 10], 9, 4], ['curl', 14, [8, 12], 5, 2, true]]],
  ['Pierna', [['squat', 107.5, [5, 8], 4, 4], ['legpress', 160, [10, 12], 4, 1], ['legcurl', 45, [10, 12], 5, 3], ['plank', null, [0, 0], 1, 0]]],
];
const EN = { 'La oficina': 'The office', 'Press de banca (barra)': 'Bench Press (Barbell)', 'Press militar (barra)': 'Overhead Press (Barbell)', 'Peso muerto (barra)': 'Deadlift (Barbell)', 'Remo con barra': 'Bent Over Row (Barbell)', 'Sentadilla (barra)': 'Squat (Barbell)', 'Press inclinado (mancuernas)': 'Incline Bench Press (Dumbbell)', 'Fondos en paralelas': 'Triceps Dip', 'Extensión de tríceps (polea)': 'Triceps Pushdown (Cable)', 'Dominadas': 'Pull Up', 'Curl de bíceps (mancuernas)': 'Bicep Curl (Dumbbell)', 'Prensa de piernas': 'Leg Press', 'Curl femoral (máquina)': 'Lying Leg Curl (Machine)', 'Plancha': 'Plank', 'Empuje': 'Push', 'Tirón': 'Pull', 'Pierna': 'Legs', 'Los del garaje': 'The Garage Crew', 'Álex': 'Alex', 'Lucía': 'Lucia' };
const AMIGOS = [['marta', 'Marta', 'mujer', 62, [95, 57.5, 115, 37.5, 55], 3], ['dani', 'Dani', 'hombre', 92, [172.5, 130, 205, 80, 112.5], 7], ['lucia', 'Lucía', 'mujer', 58, [42.5, 25, 55, 17.5, 25], 2], ['iker', 'Iker', 'hombre', 70, [70, 50, 90, 32.5, 47.5], 2], ['noa', 'Noa', 'mujer', 66, [132.5, 80, 155, 55, 75], 8]];
const FIVE = ['squat', 'bench', 'deadlift', 'press', 'row'];
const amigo = ([, , , , kg, pace]) => [['A', [0, 1, 4]], ['B', [2, 3, 1]]].map(([t, i]) => [t, i.map(k => [FIVE[k], kg[k], [5, 8], pace, pace - 1])]);

function build(id, name, table, bodyweight, program, offsets, weeks, day, skipWeeks = []) {
  const start = monday(day), dates = [];
  for (let w = -weeks; w <= 0; w++) if (!skipWeeks.includes(w)) for (const o of offsets) { const d = addDays(start, w * 7 + o); if (d < day) dates.push(d); }
  const total = program.map((_, i) => dates.filter((_, k) => k % program.length === i).length), made = program.map(() => 0);
  const workouts = dates.map((d, k) => {
    const p = k % program.length, back = total[p] - 1 - made[p]++;
    return {
      id: `${id}-${d}`, routine_id: `${id}-r${p}`, title: program[p][0], start_time: d + 'T17:00:00Z', end_time: d + 'T18:05:00Z', updated_at: d + 'T18:05:00Z',
      exercises: program[p][1].map(([e, kg, [lo, hi], pace, at, flat], index) => {
        const [t, title, type, , step] = EX[e], pos = flat && back < 5 ? at : at - (flat ? back - 4 : back), cycle = Math.floor(pos / (pace + 1)), phase = pos - cycle * (pace + 1);
        if (type === 'duration') return { index, title, exercise_template_id: t, sets: [60, 60, 45].map((duration_seconds, i) => ({ index: i, type: 'normal', weight_kg: null, reps: null, duration_seconds })) };
        const w = kg === null ? null : Math.max(step, kg + cycle * step), r = kg === null ? Math.max(3, lo + Math.floor((hi - lo) * at / pace) - Math.floor(back / 3)) : lo + Math.floor((hi - lo) * phase / pace);
        const slip = phase === 0 && ((e === 'row' && cycle === 0) || (e === 'squat' && cycle === -1)); // alguna subida sale mal
        const sets = [r, r, kg !== null && phase < pace ? (slip ? lo - 2 : Math.max(lo, r - 1)) : r].map((reps, i) => ({ index: i, type: 'normal', weight_kg: w, reps, rpe: i === 2 ? 8 : null }));
        return { index, title, exercise_template_id: t, sets: FIVE.includes(e) ? [{ index: 0, type: 'warmup', weight_kg: Math.round(w * .5 / 2.5) * 2.5, reps: 10 }, ...sets] : sets };
      }),
    };
  });
  const routines = program.map(([title, list], p) => ({
    id: `${id}-r${p}`, title, folder_id: 7, updated_at: addDays(day, -30) + 'T10:00:00Z', created_at: addDays(day, -200) + 'T10:00:00Z',
    exercises: list.map(([e, kg, [lo, hi]], index) => {
      const [t, title, type] = EX[e], set = type === 'duration' ? { type: 'normal', duration_seconds: 60 } : { type: 'normal', weight_kg: kg, reps: null, rep_range: { start: lo, end: hi } };
      return { index, title, rest_seconds: 120, exercise_template_id: t, superset_id: null, pinned_notes: index ? [] : [{ id: 'n1', content: 'Pausa abajo.', created_at: addDays(day, -60) + 'T10:00:00Z' }], sets: [...(FIVE.includes(e) ? [{ type: 'warmup', weight_kg: 20, reps: 10 }] : []), set, set, set].map((s, i) => ({ index: i, weight_kg: null, reps: null, rep_range: null, distance_meters: null, duration_seconds: null, custom_metric: null, ...s })) };
    }),
  }));
  return { id, name, table, bodyweight, workouts, routines };
}
const templates = Object.values(EX).map(([id, title, type, equipment, , primary_muscle_group]) => ({ id, title, type, equipment, primary_muscle_group, is_custom: false }));
const people = day => [build('alex', 'Álex', 'hombre', 78, ALEX, [0, 2, 4], 26, day, [-17, -9]), ...AMIGOS.map((a, i) => build(a[0], a[1], a[2], a[3], amigo(a), i % 2 ? [1, 3] : [0, 2, 4], 14, day))];

async function seed(store, day, lang = 'es') {
  const tr = lang === 'en' ? s => EN[s] || s : s => s, over = l => l.map(w => ({ ...w, title: tr(w.title), exercises: w.exercises.map(x => ({ ...x, title: tr(x.title) })) }));
  const start = addDays(monday(day), -14); await store.createLeague({ code: 'GARAJE24', name: tr('Los del garaje'), start, tz: 'Europe/Madrid' });
  for (const p of people(day)) {
    await store.connect({ user_id: p.id, username: tr(p.name), access: '', refresh: '', expires: 0 });
    await store.profile(p.id, { bodyweight: p.bodyweight, table: p.table, tz: 'Europe/Madrid', goal: 3, unit: 'kg', since: start });
    await store.putWorkouts(p.id, over(p.workouts).map(w => reduce(w, 'Europe/Madrid')));
    await store.putTemplates(p.id, templates); await store.putRoutines(p.id, over(p.routines)); await store.synced(p.id, day + 'T09:00:00Z'); await store.join(p.id, 'GARAJE24');
  }
  // Segunda liga de la demo, para enseñar que se puede estar en varias. Álex sigue mirando la del garaje.
  await store.createLeague({ code: 'OFICINA1', name: tr('La oficina'), start, tz: 'Europe/Madrid' });
  for (const p of people(day).filter((_, i) => i === 0 || i % 2)) await store.join(p.id, 'OFICINA1');
  await store.pick('alex', 'GARAJE24');
}
module.exports = { people, templates, seed };
