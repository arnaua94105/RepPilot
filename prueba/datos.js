// Personas y entrenos inventados. start: kg x 5 reps al empezar; gain: % de mejora en la temporada.
{
  const START = '2026-11-30';
  const people = [
    { id: 'alex', name: 'Álex', me: true, division: 1, table: 'hombre', bodyweight: 78, start: [105, 77.5, 130, 46.25, 67.5], gain: [5, 4, 4, 3, 4], week: [3, 3, 2, 3], skin: '#e0a57c', hair: '#3a2218', cut: 'corto' },
    { id: 'marta', name: 'Marta', division: 1, table: 'mujer', bodyweight: 62, start: [92.5, 57.5, 115, 37.5, 55], gain: [4, 3, 3, 4, 3], week: [3, 3, 3, 3], skin: '#f0c3a0', hair: '#8a3b1c', cut: 'coleta' },
    { id: 'dani', name: 'Dani', division: 1, table: 'hombre', bodyweight: 92, start: [172.5, 130, 205, 80, 112.5], gain: [1.5, 1, 1.5, 1, 1], week: [3, 2, 3, 2], skin: '#8d5a3b', hair: '#17100d', cut: 'rapado', jump: { lift: 'bench', week: 3, weight: 160 } },
    { id: 'lucia', name: 'Lucía', division: 2, table: 'mujer', bodyweight: 58, start: [37.5, 22.5, 47.5, 15, 22.5], gain: [13, 10, 12, 9, 11], week: [3, 3, 3, 3], skin: '#d99a6c', hair: '#1d1513', cut: 'melena' },
    { id: 'iker', name: 'Iker', division: 2, table: 'hombre', bodyweight: 70, start: [65, 47.5, 85, 30, 45], gain: [7, 5, 6, 6, 5], week: [2, 3, 1, 2], skin: '#f2cdb0', hair: '#c98b3a', cut: 'corto' },
    { id: 'noa', name: 'Noa', division: 2, table: 'mujer', bodyweight: 66, start: [132.5, 80, 155, 55, 75], gain: [1, 1.5, 1, 1, 1], week: [3, 3, 3, 2], skin: '#70442c', hair: '#120c0a', cut: 'melena' },
  ];
  const keys = Object.keys(Motor.LIFTS), step = v => Math.round(v / 1.25) * 1.25;
  // Cada semana reparte los cinco ejercicios entre los días entrenados.
  const plan = { 1: [[0, 1, 2, 3, 4]], 2: [[0, 1, 4], [2, 3]], 3: [[0, 1], [2, 3], [4, 1]] };
  for (const p of people) {
    p.workouts = [];
    for (let w = -4; w < 4; w++) plan[w < 0 ? 3 : p.week[w]].forEach((day, d) => {
      p.workouts.push({
        id: `${p.id}${w}${d}`, date: Motor.addDays(START, w * 7 + d * 2), exercises: day.map(i => {
          const f = w < 0 ? 1 + (w + 1) * .01 : 1 + p.gain[i] / 100 * (w + 1) / 4;
          const jump = p.jump && p.jump.lift === keys[i] && p.jump.week === w + 1 && d === 0;
          const kg = jump ? p.jump.weight : step(p.start[i] * f);
          return { lift: keys[i], sets: [{ type: 'warmup', weight_kg: step(kg * .6), reps: 8 }, { type: 'normal', weight_kg: kg, reps: 5 }, { type: 'normal', weight_kg: kg, reps: 5 }] };
        }),
      });
    });
  }
  globalThis.Datos = { START, people };
}
