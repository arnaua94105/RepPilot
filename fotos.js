// Dibujos libres de ejercicios (Everkinetic, CC BY-SA 3.0, vía wger.de). Créditos en las páginas de privacidad.
// Hevy da el nombre del ejercicio en el idioma de cada persona, así que se buscan palabras clave en español e inglés.
// Cada regla: [dibujo, palabras que deben aparecer todas (cada una admite variantes con |), palabras que no pueden aparecer].
(() => {
  const BAR = 'barra|barbell|ez|z', DB = 'mancuerna|mancuernas|dumbbell|dumbbells', CABLE = 'cable|polea|poleas', MACHINE = 'maquina|machine';
  const R = [
    ['hammercurls-on-cable.webp', ['martillo|hammer', CABLE]],
    ['hammer-curls.webp', ['martillo|hammer'], 'cable|polea|cuerda|rope'],
    ['preacher-curls.webp', ['predicador|preacher|scott']],
    ['leg-curls-laying.webp', ['femoral|leg curl|isquio', 'tumbado|tumbada|acostado|lying|prono']],
    ['leg-curls-sitting.webp', ['femoral|leg curl|isquio', 'sentado|sentada|seated']],
    ['leg-curls-standing.webp', ['femoral|leg curl|isquio', 'de pie|standing']],
    ['leg-curls-laying.webp', ['curl femoral|leg curl|femoral']],
    ['biceps-curl-with-cable.webp', ['curl', CABLE], 'femoral|leg|pierna|triceps|muneca|wrist|martillo|hammer'],
    ['biceps-curls-with-barbell.webp', ['curl', BAR], 'femoral|leg|pierna|muneca|wrist|inverso|reverse|invertido|predicador|preacher|arrastre|drag'],
    ['biceps-curls-with-dumbbell.webp', ['curl', DB], 'femoral|leg|pierna|muneca|wrist|inclinado|incline|concentra|predicador|preacher|martillo|hammer|zottman|arana|spider'],
    ['rowing-t-bar.webp', ['remo en t|remo t|t bar|t-bar|landmine row']],
    ['long-pulley-low-row.webp', ['remo|row', 'sentado|seated', CABLE]],
    ['bent-over-rowing.webp', ['remo|row', BAR], 'menton|upright|vertical|t bar|remo en t|smith|pendlay|invertido|inverted'],
    ['bench-press-narrow-grip.webp', ['banca|bench', 'agarre cerrado|agarre estrecho|close grip|narrow'], 'smith|maquina|machine'],
    ['decline-bench-press-barbell.webp', ['banca|bench|press', 'declive|declinado|decline', BAR], 'smith|maquina|machine'],
    ['incline-bench-press-barbell.webp', ['banca|bench|press', 'inclinado|inclinada|incline', BAR], 'smith|maquina|machine|curl|remo|row|fly|apertura'],
    ['incline-bench-press-dumbbell.webp', ['banca|bench|press', 'inclinado|inclinada|incline', DB], 'curl|remo|row|fly|apertura'],
    ['bench-press.webp', ['press de banca|press banca|bench press', BAR], 'smith|maquina|machine|inclinad|incline|declive|declinad|decline|agarre|grip|suelo|floor'],
    ['benchpress-dumbbells.webp', ['press de banca|press banca|bench press', DB], 'inclinad|incline|declive|declinad|decline|suelo|floor'],
    ['shoulder-press-on-machine.webp', ['press de hombro|press hombro|press militar|shoulder press|overhead press', MACHINE], 'smith'],
    ['shoulder-press-dumbbells.webp', ['press de hombro|press hombro|press militar|shoulder press|overhead press|press arnold|arnold press', DB]],
    ['shoulder-press-barbell.webp', ['press de hombro|press hombro|press militar|shoulder press|overhead press', BAR], 'smith|push press|empuje'],
    ['lateral-raises.webp', ['elevacion lateral|elevaciones laterales|elevacion lateral|lateral raise', DB], 'tumbado|lying|inclinad|incline|sentado|seated'],
    ['shrugs-barbells.webp', ['encogimiento|encogimientos|shrug', BAR], 'smith|maquina|machine|trap'],
    ['shrugs-dumbbells.webp', ['encogimiento|encogimientos|shrug', DB]],
    ['butterfly.webp', ['mariposa|pec deck|butterfly|contractora|peck deck']],
    ['cable-cross-over.webp', ['cruce|cruces|crossover|cross over|cruzad', CABLE], 'bajo|low|sentado|seated'],
    ['fly-with-cable.webp', ['apertura|aperturas|fly|flys|flies', CABLE], 'sentado|seated|posterior|rear|invers|reverse|bajo|low|delt'],
    ['skullcrusher-sz-bar.webp', ['rompecraneos|rompe craneos|skullcrusher|skull crusher|press frances|french press', BAR]],
    ['front-squats.webp', ['sentadilla frontal|front squat'], 'smith|mancuerna|dumbbell|kettlebell|goblet'],
    ['leg-press-on-hackenschmidt-machine.webp', ['hack'], 'peso muerto|deadlift'],
    ['dumbbell-lunges-walking.webp', ['zancada|zancadas|lunge|lunges|estocada', 'caminando|andando|walking']],
    ['rack-deadlift.webp', ['rack pull|peso muerto desde rack|peso muerto en rack|peso muerto parcial|tiron desde rack']],
    ['good-morning.webp', ['good morning|buenos dias'], 'smith|maquina|machine|sentado|seated'],
    ['chin-up.webp', ['chin up|chin-up|dominada supina|dominadas supinas|dominadas agarre supino|dominada agarre supino'], 'asistid|assisted|negativ'],
    ['hyperextensions.webp', ['hiperextension|hiperextensiones|hyperextension|extension de espalda|extension lumbar|back extension'], 'maquina|machine|sentado|seated'],
    ['crunches.webp', ['crunch|abdominal'], 'maquina|machine|cable|polea|invers|reverse|bicicleta|bicycle|lateral|oblicu|oblique|declin|decline|colgad|hanging|rueda|wheel|kettlebell|v up|corto'],
    ['leg-raises-lying.webp', ['elevacion de piernas|elevaciones de piernas|elevacion de pierna|leg raise', 'tumbado|tumbada|acostado|lying|suelo|floor']],
    ['dips-between-two-benches.webp', ['fondos en banco|fondo en banco|fondos de banco|bench dip|dips en banco|fondos entre bancos']],
  ];
  const norm = s => ` ${String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
  // Cada variante se busca como palabra o frase entera, para que «z» o «t» no encajen dentro de otra palabra.
  const has = (t, alt) => alt.split('|').some(w => t.includes(norm(w)));
  const find = title => { if (!title) return ''; const t = norm(title); const r = R.find(([, all, not]) => all.every(a => has(t, a)) && !(not && has(t, not))); return r ? r[0] : ''; };
  globalThis.FOTOS = { files: [...new Set(R.map(r => r[0]))], find };
})();
