// Dibujos libres de ejercicios (Everkinetic, CC BY-SA 3.0, vía wger.de). Créditos en las páginas de privacidad.
// Hevy da el nombre del ejercicio en el idioma de cada persona, así que se buscan palabras clave en español e inglés.
// Cada regla: [dibujo, palabras que deben aparecer todas (cada una admite variantes con |), palabras que no pueden aparecer].
(() => {
  const BAR = 'barra|barbell|ez|z', DB = 'mancuerna|mancuernas|dumbbell|dumbbells', CABLE = 'cable|polea|poleas', MACHINE = 'maquina|machine';
  const R = [
    ['hammercurls-on-cable.png', ['martillo|hammer', CABLE]],
    ['hammer-curls.png', ['martillo|hammer'], 'cable|polea|cuerda|rope'],
    ['preacher-curls.png', ['predicador|preacher|scott']],
    ['leg-curls-laying.jpg', ['femoral|leg curl|isquio', 'tumbado|tumbada|acostado|lying|prono']],
    ['leg-curls-sitting.jpg', ['femoral|leg curl|isquio', 'sentado|sentada|seated']],
    ['leg-curls-standing.jpg', ['femoral|leg curl|isquio', 'de pie|standing']],
    ['leg-curls-laying.jpg', ['curl femoral|leg curl|femoral']],
    ['biceps-curl-with-cable.png', ['curl', CABLE], 'femoral|leg|pierna|triceps|muneca|wrist|martillo|hammer'],
    ['biceps-curls-with-barbell.png', ['curl', BAR], 'femoral|leg|pierna|muneca|wrist|inverso|reverse|invertido|predicador|preacher|arrastre|drag'],
    ['biceps-curls-with-dumbbell.png', ['curl', DB], 'femoral|leg|pierna|muneca|wrist|inclinado|incline|concentra|predicador|preacher|martillo|hammer|zottman|arana|spider'],
    ['rowing-t-bar.png', ['remo en t|remo t|t bar|t-bar|landmine row']],
    ['long-pulley-low-row.jpg', ['remo|row', 'sentado|seated', CABLE]],
    ['bent-over-rowing.jpg', ['remo|row', BAR], 'menton|upright|vertical|t bar|remo en t|smith|pendlay|invertido|inverted'],
    ['bench-press-narrow-grip.png', ['banca|bench', 'agarre cerrado|agarre estrecho|close grip|narrow'], 'smith|maquina|machine'],
    ['decline-bench-press-barbell.jpg', ['banca|bench|press', 'declive|declinado|decline', BAR], 'smith|maquina|machine'],
    ['incline-bench-press-barbell.jpg', ['banca|bench|press', 'inclinado|inclinada|incline', BAR], 'smith|maquina|machine|curl|remo|row|fly|apertura'],
    ['incline-bench-press-dumbbell.png', ['banca|bench|press', 'inclinado|inclinada|incline', DB], 'curl|remo|row|fly|apertura'],
    ['bench-press.png', ['press de banca|press banca|bench press', BAR], 'smith|maquina|machine|inclinad|incline|declive|declinad|decline|agarre|grip|suelo|floor'],
    ['benchpress-dumbbells.jpg', ['press de banca|press banca|bench press', DB], 'inclinad|incline|declive|declinad|decline|suelo|floor'],
    ['shoulder-press-on-machine.png', ['press de hombro|press hombro|press militar|shoulder press|overhead press', MACHINE], 'smith'],
    ['shoulder-press-dumbbells.jpg', ['press de hombro|press hombro|press militar|shoulder press|overhead press|press arnold|arnold press', DB]],
    ['shoulder-press-barbell.jpg', ['press de hombro|press hombro|press militar|shoulder press|overhead press', BAR], 'smith|push press|empuje'],
    ['lateral-raises.jpg', ['elevacion lateral|elevaciones laterales|elevacion lateral|lateral raise', DB], 'tumbado|lying|inclinad|incline|sentado|seated'],
    ['shrugs-barbells.png', ['encogimiento|encogimientos|shrug', BAR], 'smith|maquina|machine|trap'],
    ['shrugs-dumbbells.jpg', ['encogimiento|encogimientos|shrug', DB]],
    ['butterfly.jpg', ['mariposa|pec deck|butterfly|contractora|peck deck']],
    ['cable-cross-over.jpg', ['cruce|cruces|crossover|cross over|cruzad', CABLE], 'bajo|low|sentado|seated'],
    ['fly-with-cable.jpg', ['apertura|aperturas|fly|flys|flies', CABLE], 'sentado|seated|posterior|rear|invers|reverse|bajo|low|delt'],
    ['skullcrusher-sz-bar.png', ['rompecraneos|rompe craneos|skullcrusher|skull crusher|press frances|french press', BAR]],
    ['front-squats.png', ['sentadilla frontal|front squat'], 'smith|mancuerna|dumbbell|kettlebell|goblet'],
    ['leg-press-on-hackenschmidt-machine.png', ['hack'], 'peso muerto|deadlift'],
    ['dumbbell-lunges-walking.jpg', ['zancada|zancadas|lunge|lunges|estocada', 'caminando|andando|walking']],
    ['rack-deadlift.jpg', ['rack pull|peso muerto desde rack|peso muerto en rack|peso muerto parcial|tiron desde rack']],
    ['good-morning.png', ['good morning|buenos dias'], 'smith|maquina|machine|sentado|seated'],
    ['chin-up.png', ['chin up|chin-up|dominada supina|dominadas supinas|dominadas agarre supino|dominada agarre supino'], 'asistid|assisted|negativ'],
    ['hyperextensions.png', ['hiperextension|hiperextensiones|hyperextension|extension de espalda|extension lumbar|back extension'], 'maquina|machine|sentado|seated'],
    ['crunches.png', ['crunch|abdominal'], 'maquina|machine|cable|polea|invers|reverse|bicicleta|bicycle|lateral|oblicu|oblique|declin|decline|colgad|hanging|rueda|wheel|kettlebell|v up|corto'],
    ['leg-raises-lying.png', ['elevacion de piernas|elevaciones de piernas|elevacion de pierna|leg raise', 'tumbado|tumbada|acostado|lying|suelo|floor']],
    ['dips-between-two-benches.png', ['fondos en banco|fondo en banco|fondos de banco|bench dip|dips en banco|fondos entre bancos']],
  ];
  const norm = s => ` ${String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
  // Cada variante se busca como palabra o frase entera, para que «z» o «t» no encajen dentro de otra palabra.
  const has = (t, alt) => alt.split('|').some(w => t.includes(norm(w)));
  const find = title => { if (!title) return ''; const t = norm(title); const r = R.find(([, all, not]) => all.every(a => has(t, a)) && !(not && has(t, not))); return r ? r[0] : ''; };
  globalThis.FOTOS = { files: [...new Set(R.map(r => r[0]))], find };
})();
