// Nombres de ejercicio en español. Hevy guarda cada entreno y cada rutina con el nombre en el idioma que tenía la app ese día,
// así que llegan mezclados. Con la página en español se traduce el nombre base y el material; si el nombre no se conoce, se deja tal cual.
(() => {
  const BASE = {
    'ab wheel': 'Rueda Abdominal', 'arnold press': 'Press Arnold', 'back extension': 'Extensión de Espalda', 'bench dip': 'Fondos en Banco',
    'bench press': 'Press de Banca', 'bench press - close grip': 'Press de Banca con Agarre Cerrado', 'close grip bench press': 'Press de Banca con Agarre Cerrado',
    'bent over row': 'Remo Inclinado', 'bicep curl': 'Curl de Bíceps', 'biceps curl': 'Curl de Bíceps', 'ez bar biceps curl': 'Curl de Bíceps con Barra Z',
    'box squat': 'Sentadilla al Cajón', 'bulgarian split squat': 'Sentadilla Búlgara', 'butterfly': 'Mariposa', 'cable crossover': 'Cruce de Poleas',
    'cable fly crossovers': 'Cruce de Poleas', 'low cable fly crossovers': 'Cruce de Poleas Bajas', 'cable crunch': 'Crunch en Polea', 'calf press': 'Press de Gemelos',
    'calf raise': 'Elevación de Gemelos', 'standing calf raise': 'Elevación de Gemelos de Pie', 'seated calf raise': 'Elevación de Gemelos Sentado',
    'chest dip': 'Fondos de Pecho', 'chest fly': 'Aperturas de Pecho', 'incline chest fly': 'Aperturas de Pecho Inclinadas', 'seated chest flys': 'Aperturas de Pecho Sentado',
    'chest press': 'Press de Pecho', 'chest supported incline row': 'Remo Inclinado con Apoyo en el Pecho', 'chin up': 'Dominada Supina', 'clean and press': 'Cargada y Press',
    'concentration curl': 'Curl Concentrado', 'crunch': 'Crunch', 'cycling': 'Ciclismo', 'deadlift': 'Peso Muerto', 'decline bench press': 'Press de Banca en Declive',
    'decline push up': 'Flexiones Declinadas', 'diamond push up': 'Flexiones Diamante', 'dumbbell row': 'Remo con Mancuerna', 'face pull': 'Face Pull',
    'floor press': 'Press en el Suelo', 'front raise': 'Elevación Frontal', 'front squat': 'Sentadilla Frontal', 'glute bridge': 'Puente de Glúteos',
    'glute kickback': 'Patada de Glúteo', 'goblet squat': 'Sentadilla Goblet', 'good morning': 'Buenos Días', 'hack squat': 'Sentadilla Hack',
    'hammer curl': 'Curl Martillo', 'handstand push up': 'Flexiones en Pino', 'hanging knee raise': 'Elevación de Rodillas Colgado', 'hanging leg raise': 'Elevación de Piernas Colgado',
    'hip abduction': 'Abducción de Cadera', 'hip adduction': 'Aducción de Cadera', 'hip thrust': 'Hip Thrust', 'incline bench press': 'Press de Banca Inclinado',
    'incline curl': 'Curl Inclinado', 'incline push up': 'Flexiones Inclinadas', 'inverted row': 'Remo Invertido', 'jumping jack': 'Saltos de Tijera',
    'kettlebell swing': 'Swing con Kettlebell', 'knee raise parallel bars': 'Elevación de Rodillas en Paralelas', 'lat pulldown': 'Jalón al Pecho',
    'lat pulldown - close grip': 'Jalón al Pecho con Agarre Cerrado', 'reverse grip lat pulldown': 'Jalón al Pecho con Agarre Supino', 'lateral raise': 'Elevación Lateral',
    'leg extension': 'Extensión de Piernas', 'leg press': 'Prensa de Piernas', 'leg press horizontal': 'Prensa de Piernas Horizontal', 'leg raise': 'Elevación de Piernas',
    'lunge': 'Zancada', 'lying leg curl': 'Curl Femoral Tumbado', 'lying leg raise': 'Elevación de Piernas Tumbado', 'overhead press': 'Press Militar',
    'seated overhead press': 'Press Militar Sentado', 'overhead triceps extension': 'Extensión de Tríceps por Encima de la Cabeza', 'pallof press': 'Press Pallof',
    'pendlay row': 'Remo Pendlay', 'pendulum squat': 'Sentadilla Péndulo', 'pike pushup': 'Flexiones en Pica', 'pike push up': 'Flexiones en Pica',
    'pistol squat': 'Sentadilla Pistol', 'plank': 'Plancha', 'preacher curl': 'Curl Predicador', 'pull up': 'Dominada', 'pullover': 'Pullover', 'push press': 'Push Press',
    'push up': 'Flexiones', 'rack pull': 'Peso Muerto desde Rack', 'rear delt reverse fly': 'Aperturas Inversas de Deltoides Posterior', 'reverse fly': 'Aperturas Inversas',
    'reverse curl': 'Curl Inverso', 'reverse lunge': 'Zancada Inversa', 'romanian deadlift': 'Peso Muerto Rumano', 'single leg romanian deadlift': 'Peso Muerto Rumano a una Pierna',
    'rope straight arm pulldown': 'Jalón con Brazos Rectos con Cuerda', 'straight arm lat pulldown': 'Jalón con Brazos Rectos', 'russian twist': 'Giro Ruso',
    'seated cable row - bar grip': 'Remo Sentado en Polea con Barra', 'seated cable row - v grip': 'Remo Sentado en Polea con Agarre en V', 'seated row': 'Remo Sentado',
    'seated leg curl': 'Curl Femoral Sentado', 'standing leg curls': 'Curl Femoral de Pie', 'shoulder press': 'Press de Hombros', 'shrug': 'Encogimiento de Hombros',
    'side bend': 'Inclinación Lateral', 'single arm cable row': 'Remo en Polea a un Brazo', 'single arm dumbbell shoulder press': 'Press de Hombros a un Brazo',
    'single arm lateral raise': 'Elevación Lateral a un Brazo', 'single arm triceps pushdown': 'Extensión de Tríceps a un Brazo', 'sit up': 'Abdominales',
    'skullcrusher': 'Rompecráneos', 'split squat': 'Sentadilla Dividida', 'squat': 'Sentadilla', 'step up': 'Subida al Cajón', 'straight bar cable curl': 'Curl en Polea con Barra Recta',
    'sumo deadlift': 'Peso Muerto Sumo', 't bar row': 'Remo en T', 'treadmill': 'Cinta de Correr', 'triceps dip': 'Fondos de Tríceps', 'triceps extension': 'Extensión de Tríceps',
    'triceps kickback': 'Patada de Tríceps', 'triceps pushdown': 'Jalón de Tríceps', 'triceps rope pushdown': 'Extensión de Tríceps con Cuerda',
    'upright row': 'Remo al Mentón', 'walking lunge': 'Zancadas Caminando', 'wrist curl': 'Curl de Muñeca',
  };
  const GEAR = { barbell: 'Barra', dumbbell: 'Mancuerna', machine: 'Máquina', 'smith machine': 'Máquina Smith', cable: 'Cable', kettlebell: 'Kettlebell', bodyweight: 'Peso Corporal',
    weighted: 'Con Lastre', assisted: 'Asistida', band: 'Banda', 'resistance band': 'Banda', plate: 'Disco', 'machine plates': 'Máquina de Discos', 'plate loaded': 'Máquina de Discos',
    'pec deck': 'Pec Deck', hyperextension: 'Hiperextensión', 'weighted hyperextension': 'Hiperextensión con Lastre', 'ez bar': 'Barra Z', suspension: 'Suspensión' };
  const key = s => s.toLowerCase().replace(/push[ -]?ups?\b/g, 'push up').replace(/pull[ -]?ups?\b/g, 'pull up').replace(/chin[ -]?ups?\b/g, 'chin up').replace(/\s+/g, ' ').replace(/\s*-\s*/g, ' - ').trim();
  // «Bench Press (Barbell)» → «Press de Banca (Barra)». Si algo no se conoce, el nombre se queda como viene.
  const es = title => {
    const m = String(title || '').match(/^(.*?)\s*(?:\(([^()]*)\))?\s*$/), base = BASE[key(m[1])]; if (!base) return title;
    if (!m[2]) return base; const g = GEAR[key(m[2])]; return g ? `${base} (${g})` : title;
  };
  globalThis.Nombres = { es };
})();
