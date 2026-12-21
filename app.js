// Interfaz de REP PILOT. Los cálculos llegan hechos del servidor; aquí solo se muestran.
{
const $ = i => document.getElementById(i), { LIFTS, RANKS: LEVELS } = Motor, { RANKS, XP, LABEL } = Rangos, { t, tr } = Idioma;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const DEMO = location.pathname === '/demo', q = new URLSearchParams(location.search), invite = (q.get('unirse') || '').replace(/[^A-Z0-9]/gi, '').slice(0, 8).toUpperCase(), problem = q.get('error');
const ERRORS = { pendiente: 'La conexión con Hevy aún no está activa. Mientras tanto, prueba la demo.', sesion: 'El acceso ha caducado. Vuelve a intentarlo.', rechazado: 'No has dado permiso en Hevy, así que no se ha conectado nada.', hevy: 'Hevy no ha completado la conexión. Vuelve a intentarlo.' };
const LB = 0.45359237, lb = () => D?.me.unit === 'lb', nf = (v, d = 1) => v.toLocaleString(Idioma.loc, { maximumFractionDigits: d }), plain = (v, d) => v.toLocaleString(Idioma.loc, { maximumFractionDigits: d, useGrouping: false }), unit = () => lb() ? 'lb' : 'kg';
const val = kg => lb() ? Math.round(kg / LB * 2) / 2 : kg, toKg = v => lb() ? v * LB : v, kg = (v, d) => `${nf(val(v), d)}\u00a0${unit()}`, number = s => s.trim() ? Number(s.trim().replace(',', '.')) : NaN;
const day = (d, o = { day: 'numeric', month: 'long' }) => new Date(d + 'T12:00:00').toLocaleDateString(Idioma.loc, o), xp = n => nf(n, 0) + '\u00a0XP', many = (n, a, b) => `${nf(n, 0)} ${tr(n === 1 ? a : b)}`, pause = ms => new Promise(r => setTimeout(r, ms));
// Lo que se prueba en la demo vive solo en esta página.
const box = { profile: null, changes: [], skips: new Set(), rest: false };
let D = null, routine = null, lift = null, metric = 'e1', timer = 0, born = 0;
if (!DEMO) history.replaceState(null, '', '/' + location.hash);

const I = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${p}</svg>`;
const ICON = {
  hoy: I('<path d="M4 12h16M7.5 7v10M16.5 7v10M4 9.500v5M20 9.500v5"/>'), fuerza: I('<path d="M4 18l5-6 4 3 7-9M20 11V6h-5"/>'), rangos: I('<path d="M12 3l7 3v7l-7 8-7-8V6z"/>'),
  liga: I('<path d="M8 4h8v7l-4 3-4-3zM8 6H4v2l4 3M16 6h4v2l-4 3M12 14v6M8 20h8"/>'), cuenta: I('<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>'),
  up: I('<path d="M12 19V6M6 12l6-6 6 6"/>'), down: I('<path d="M12 5v13M6 12l6 6 6-6"/>'), reps: I('<path d="M12 5v14M5 12h14"/>'), hold: I('<path d="M6 9h12M6 15h12"/>'), none: I('<path d="M6 12h12"/>'), ok: I('<path d="M5 12l5 5 9-10"/>'), share: I('<path d="M12 15V4M8 7l4-4 4 4M5 12v8h14v-8"/>'), sync: I('<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>'),
};
const badge = (i, size, alt = '') => `<img src="insignias/${RANKS[i].id}-${size}.webp" width="${size}" height="${size}" alt="${alt}">`;
// Insignia con volumen: imagen, brillo que sigue al puntero y destello.
const coin = (i, alt, fly) => `<span class="coin" ${fly ? 'data-fly="rank"' : ''} style="--m:url(insignias/${RANKS[i].id}-640.webp)"><span class="metal">${badge(i, 640, alt)}<span class="shine"><span class="glint"></span><span class="sweep"></span></span></span></span>`;
const meter = (v, label) => `<span class="meter" data-see ${label ? `role="progressbar" aria-label="${esc(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v * 100)}"` : ''}><i style="--v:${v}"></i></span>`;
const seg = (key, name, items) => `<div class="seg2" data-glide="${key}" role="group" aria-label="${name}">${items.map(([attr, v, text, on]) => `<button data-${attr}="${esc(v)}" aria-pressed="${on}">${esc(text)}</button>`).join('')}</div>`;

// Discos por lado para un peso en barra. Si no cuadra con discos normales, no se dibuja nada.
const PLATE = { kg: [[25, '#d23440', 23, 104], [20, '#2f66d6', 21, 104], [15, '#eab52c', 18, 96, '#201700'], [10, '#1c9d5d', 16, 84], [5, '#dfe6e3', 13, 64, '#151b18'], [2.5, '#b3303a', 12, 50], [1.25, '#8d9a94', 10, 40]], lb: [[45, '#2f66d6', 23, 104], [35, '#eab52c', 20, 96, '#201700'], [25, '#1c9d5d', 18, 84], [10, '#dfe6e3', 15, 66, '#151b18'], [5, '#b3303a', 13, 52], [2.5, '#8d9a94', 11, 42]] };
function plates(v) {
  const { bar, plates: have } = D?.me.gear || { bar: 20, plates: PLATE.kg.map(p => p[0]) }, slack = lb() ? .3 : .01, out = []; let r = ((lb() ? v / LB : v) - bar) / 2; if (!(r >= -slack)) return null;
  for (const p of PLATE[unit()]) if (have.includes(p[0])) while (r >= p[0] - slack) { out.push(p); r -= p[0]; }
  return Math.abs(r) > slack || out.length > 8 ? null : out;
}
const disk = (p, i) => `<span class="pl" style="--c:${p[1]};--w:${p[2]}px;--h:${p[3]}px;--i:${i};${p[4] ? `--t:${p[4]}` : ''}">${p[2] < 12 ? '' : `<span>${nf(p[0], 2)}</span>`}</span>`;
const caption = ps => (ps.length ? t`Por lado: ${ps.map(p => nf(p[0], 2)).join(' + ')}.` : t`Sin discos.`) + ' ' + t`Barra de ${nf(D?.me.gear.bar ?? 20) + '\u00a0' + unit()}.`;
function gear(x) {
  const v = x.sets?.[0]?.kg; if (!v || x.sets.some(s => s.kg !== v)) return '';
  if (x.equipment === 'dumbbell') return '<div class="bell" data-see aria-hidden="true"><i></i><b></b><i></i></div>';
  const ps = x.equipment === 'barbell' && plates(v); return ps ? `<figure class="rack" data-see><div class="sleeve" aria-hidden="true">${ps.map(disk).join('')}</div><figcaption>${caption(ps)}</figcaption></figure>` : '';
}

const VIEWS = { hoy: ['Hoy', today], fuerza: ['Fuerza', strength], rangos: ['Rangos', ranks], liga: ['Liga', league], cuenta: ['Cuenta', account] };
const view = () => { const h = location.hash.slice(1); return Object.hasOwn(VIEWS, h) ? h : 'hoy'; };

async function api(name, body) {
  const r = await fetch('/api/' + name, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}).catch(() => { throw Error('No hay conexión. Comprueba tu red y vuelve a intentarlo.'); });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(Error(d.error || (r.status >= 500 ? 'El servidor no responde ahora mismo. Vuelve a intentarlo en unos minutos.' : 'Algo ha fallado.')), { status: r.status });
  return d;
}
function say(t) { if (!t) return; clearTimeout(timer); $('msg').textContent = t; $('msg').classList.add('on'); timer = setTimeout(() => $('msg').classList.remove('on'), 5000); }
// Demo: los cálculos vienen del servidor y los cambios se aplican aquí, sin guardar nada en ningún sitio.
const near = (a, b) => a === b || Math.abs((a ?? -1) - (b ?? -1)) < .01;
async function sandbox(name, b) {
  const rec = (d, r, i) => d.plan.routines.find(x => x.id === r)?.recs.find(x => x.index === i);
  let profile = box.profile;
  if (name === 'perfil') profile = b;
  else if (name === 'rutina') box.changes.unshift({ id: Date.now(), at: new Date().toISOString(), r: b.routine, i: b.index, before: rec(D, b.routine, b.index).now.map(({ kg, reps }) => ({ kg, reps })), after: b.sets, undone: 0 });
  else if (name === 'todo') for (const i of b.index) { const x = rec(D, b.routine, i); box.changes.unshift({ id: Date.now() + i, at: new Date().toISOString(), r: b.routine, i, before: x.now.map(({ kg, reps }) => ({ kg, reps })), after: x.sets.map(({ kg, reps }) => ({ kg, reps })), undone: 0 }); }
  else if (name === 'deshacer') box.changes.find(c => c.id === b.id).undone = 1;
  else if (name === 'descartar') box.skips.add(b.routine + b.index);
  else if (name === 'descanso') box.rest = !box.rest;
  else if (name === 'ver-liga') box.liga = b.code;
  else if (name !== 'idioma') throw Error('En la demo no se pueden crear ni dejar ligas. Entra con Hevy para tener las tuyas.');
  const d = await api('demo', { lang: Idioma.lang, profile, liga: box.liga }); box.profile = profile; d.week.rest = box.rest; if (D) d.rank.seen = D.rank.seen;
  for (const c of [...box.changes].reverse()) {
    const x = rec(d, c.r, c.i); if (!x) continue; c.title = x.title; c.routine_title = d.plan.routines.find(r => r.id === c.r).title;
    if (!c.undone) x.now = x.now.map((s, i) => ({ ...s, kg: c.after[i].kg, reps: s.range ? s.reps : c.after[i].reps }));
    if (x.sets) x.same = x.sets.every((s, i) => near(s.kg, x.now[i].kg) && (x.now[i].range || s.reps === x.now[i].reps));
  }
  for (const r of d.plan.routines) for (const x of r.recs) if (box.skips.has(r.id + x.index)) x.skipped = true;
  d.changes = box.changes; return d;
}
async function act(btn, name, body, done) {
  btn.disabled = true; btn.classList.add('busy');
  try { D = await (DEMO ? sandbox(name, body) : api(name, body)); draw(); say(done); return true; }
  catch (e) { if (e.status === 401) { D = null; draw(); } else if (e.status === 409) { try { D = await api('estado'); draw(); } catch {} } say(tr(e.message)); return false; }
  finally { btn.disabled = false; btn.classList.remove('busy'); }
}

const SAMPLE = { title: 'Press de banca (barra)', equipment: 'barbell', action: 'up', confidence: 'alta', trend: 'sube', why: { k: 'Completaste las {0} series con {1} repeticiones o más. Toca subir el peso y volver a {2}.', a: [3, 10, 6] }, sets: [80, 80, 80].map(kg => ({ kg, reps: 6 })), last: { sets: [1, 2, 3].map(() => ({ weight_kg: 77.5, reps: 10 })) } };
function landing() {
  document.title = 'REP PILOT'; document.documentElement.style.setProperty('--rank', '#00e887');
  $('vista').innerHTML = `<div class="stage" style="--lx:72%"><div class="land"><a class="news" href="/demo#liga"><span>${t`Nuevo`}</span>${t`Ligas entre amigos: gana quien más mejora.`}<b>${t`Verla en la demo`}</b></a><h1>${t`Tu próximo entreno, ya calculado`}</h1><p class="lead">${t`REP PILOT lee tu historial de Hevy, te dice qué peso poner y, si aceptas, lo cambia en tu rutina. Cada semana que cumples te acerca al siguiente rango.`}</p>${invite ? `<p class="lead"><b>${t`Te han invitado a una liga.`}</b></p>` : ''}
    <div class="acts"><a class="btn go" href="/entrar${invite ? '?unirse=' + invite : ''}">${t`Entrar con Hevy`}</a><a class="btn steel" href="/demo">${t`Probar la demo`}</a></div></div><div class="stairs">${RANKS.map((r, i) => badge(i, 640, r.name).replace('<img', `<img style="--i:${i}"`)).join('')}</div></div>
    <section class="sample"><div><h2>${t`Sabes qué discos poner antes de llegar a la barra`}</h2><p class="lead" style="color:var(--soft)">${t`Cada recomendación explica su motivo y se comprueba con tu propio historial. Si no hay datos suficientes, te lo dice.`}</p></div><ul>${recCard(SAMPLE, 0, true)}</ul></section>
    <section class="facts"><div><h3>${t`Reglas claras`}</h3><p>${t`Completas todas las series en el máximo de repeticiones y toca subir. Si no, te decimos por qué todavía no.`}</p></div><div><h3>${t`Tú decides`}</h3><p>${t`Ninguna rutina cambia sin tu confirmación. Puedes editar los valores y deshacer el cambio después.`}</p></div><div><h3>${t`El descanso cuenta`}</h3><p>${t`Entrenar todos los días no da más puntos. Una semana de descanso planificada no rompe tu racha.`}</p></div></section>
    <section><h2>${t`Qué te pedirá Hevy`}</h2><ul class="asks"><li>${t`<b>Leer tus entrenos</b> para saber qué levantaste.`}</li><li>${t`<b>Leer y cambiar tus rutinas</b> para guardar el peso nuevo, siempre con tu confirmación.`}</li><li>${t`<b>Leer la lista de ejercicios</b> para distinguir barra, mancuernas y máquinas.`}</li></ul><p class="mute" style="margin-top:18px">${t`Solo tú ves tus datos, salvo lo que aceptes compartir si entras en una liga. Debes tener 16 años o más y puedes borrarlo todo cuando quieras.`}</p></section>`;
  Mov.see($('vista'), true);
}

function setsText(s) {
  const w = x => x.kg === null ? t` rep.` : t` con ${kg(x.kg, 2)}`, sameKg = s.every(x => x.kg === s[0].kg), sameReps = s.every(x => x.reps === s[0].reps);
  if (sameKg) return (sameReps ? `${s.length} × ${s[0].reps}` : s.map(x => x.reps).join(', ')) + w(s[0]);
  return s.map(x => `${x.reps} × ${x.kg === null ? t`sin peso` : kg(x.kg, 2)}`).join(', ');
}
const doneSets = l => setsText(l.sets.map(s => ({ kg: s.weight_kg || null, reps: s.reps })));
// Parte el objetivo en dos: lo que se lee de un vistazo y el detalle.
function aim(s) {
  if (s.some(x => x.kg !== s[0].kg)) return ['', setsText(s)];
  const reps = s.every(x => x.reps === s[0].reps) ? t`${s.length} series de ${s[0].reps}` : t`Series de ${s.map(x => x.reps).join(', ')}`;
  return s[0].kg === null ? ['', reps] : [kg(s[0].kg, 2), reps];
}
const TREND = { sube: 'Vas a más', baja: 'Vas a menos', igual: 'Estable' }, SURE = { alta: 'Confianza alta', media: 'Confianza media', baja: 'Confianza baja' };
// Miniatura del ejercicio que da Hevy, si la hay. Es decorativa: el nombre va al lado.
// Si Hevy no da imagen, un icono propio: el dibujo dice el material y el color, la zona del cuerpo (empuje, tirón, pierna, core).
const MUSCLE = { chest: ['Pecho', 'push'], shoulders: ['Hombros', 'push'], triceps: ['Tríceps', 'push'], biceps: ['Bíceps', 'pull'], forearms: ['Antebrazos', 'pull'], lats: ['Dorsales', 'pull'], upper_back: ['Espalda alta', 'pull'], traps: ['Trapecios', 'pull'], lower_back: ['Lumbares', 'pull'], neck: ['Cuello', 'pull'], quadriceps: ['Cuádriceps', 'legs'], hamstrings: ['Isquiotibiales', 'legs'], glutes: ['Glúteos', 'legs'], calves: ['Gemelos', 'legs'], abductors: ['Abductores', 'legs'], adductors: ['Aductores', 'legs'], abdominals: ['Abdomen', 'core'], cardio: ['Cardio', 'core'], full_body: ['Cuerpo entero', 'core'] };
const GEAR = { barbell: '<path d="M2 12h20M5.500 8.500v7M8.500 6v12M15.500 6v12M18.500 8.500v7"/>', dumbbell: '<path d="M8 12h8M4.500 9.500v5M8 7.500v9M16 7.500v9M19.500 9.500v5"/>', kettlebell: '<path d="M9 10V7.500a3 3 0 0 1 6 0V10"/><circle cx="12" cy="15" r="5"/>', machine: '<path d="M5 21V3h14v18M12 3v8M9 11h6v7H9zM9 14.500h6"/>', plate: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="2"/>', resistance_band: '<path d="M3 12c3-6 6 6 9 0s6 6 9 0"/>', suspension: '<path d="M10 2 8 15M14 2l2 13M5 16h5M14 16h5"/>', none: '<circle cx="12" cy="4.500" r="2"/><path d="M12 8v7M6.500 11h11M12 15l-4 6M12 15l4 6"/>' };
const kind = id => D?.plan?.kinds?.[id] || [];
// Nombre del ejercicio en el idioma de la página (Hevy los da mezclados).
const nm = s => Idioma.lang === 'es' && globalThis.Nombres ? Nombres.es(s) : s;
// Orden: la imagen de Hevy, si la da; si no, un dibujo libre por nombre (fotos.js); si no, el icono propio.
const foto = title => { const f = globalThis.FOTOS?.find(title); return f ? '/ejercicios/' + f : ''; };
const thumb = (id, size = 'sm', title) => { const u = D?.plan?.thumbs?.[id] || foto(title), [g, m] = kind(id); if (u) return `<img class="thumb ${size}" src="${esc(u)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`; if (!g && !m) return ''; return `<span class="thumb kind ${size} ${MUSCLE[m]?.[1] || 'other'}">${I(GEAR[g] || GEAR.plate)}</span>`; };
// Título con la zona trabajada debajo, para reconocer el ejercicio de un vistazo.
const label = (id, title) => { const m = MUSCLE[kind(id)[1]]; return m ? `<span class="nm">${title}<small>${tr(m[0])}</small></span>` : title; };
// Si una miniatura no carga, desaparece y queda solo el nombre.
document.addEventListener('error', e => { if (e.target.classList?.contains('thumb')) e.target.remove(); }, true);
// Una serie en texto corto; con rango de repeticiones solo cuenta el peso, que es lo único que cambia.
const one = (s, range) => [s.kg === null ? '' : kg(s.kg, 2), s.reps && !range ? '× ' + s.reps : ''].filter(Boolean).join(' ') || t`sin peso`;
// Qué cambia de verdad en la rutina: «lo que pone ahora → lo que quedará», sin repetir series iguales.
const delta = x => [...new Set(x.sets.map((s, i) => [one(x.now[i], x.now[i].range), one(s, x.now[i].range)]).filter(([a, b]) => a !== b).map(([a, b]) => `${a} → ${b}`))].join(', ');
function recCard(x, i, sample) {
  if (!x.sets || x.skipped) return `<li class="card rec keep" style="--i:${i}"><span class="way">${ICON.none}</span><h3 class="named">${thumb(x.t, 'sm', x.title)}${label(x.t, esc(nm(x.title)))}</h3><span></span><p>${x.skipped ? t`Has descartado esta recomendación. Habrá otra después de tu próximo entreno.` : esc(tr(x.why))}</p></li>`;
  const [a, b] = aim(x.sets), note = x.guessed ? ' ' + t`Tu rutina no marca repeticiones, así que usamos de 8 a 12.` : '', opts = x.options ? `<ul>${x.options.map(o => `<li>${tr(o)}</li>`).join('')}</ul>` : '';
  if (x.same) return `<li class="card rec keep" data-rec="${x.index}" style="--i:${i}"><span class="way ${x.action}">${ICON[x.action]}</span><h3 class="named">${thumb(x.t, 'sm', x.title)}${label(x.t, esc(nm(x.title)))}</h3><p class="kn">${a || b}${a ? `<small>${b}</small>` : ''}</p><p>${esc(tr(x.why))}${note}</p>${opts}</li>`;
  return `<li class="card rec" data-rec="${x.index}" style="--i:${i}"><div class="top"><span class="way ${x.action}">${ICON[x.action]}</span><h3 class="named">${sample ? '' : thumb(x.t, 'sm', x.title)}${sample ? tr(x.title) : label(x.t, esc(nm(x.title)))}</h3><span class="sure ${x.confidence}"><i aria-hidden="true"><b></b></i>${tr(SURE[x.confidence])}</span></div>
    <div class="big"><i class="lbl">${x.action === 'up' || x.action === 'down' ? t`Peso nuevo` : t`Objetivo`}</i>${a ? `<span class="num">${a}</span><b>${b}</b>` : `<span class="num ${b.length > 16 ? 'long' : ''}">${b}</span>`}<small>${t`Última vez: ${doneSets(x.last)}`}</small></div>${gear(x)}
    <p class="why">${esc(tr(x.why))}${note}</p>${opts}${sample || !x.now ? '' : `<p class="delta">${t`En tu rutina: ${delta(x)}`}</p>`}${sample ? '' : `<div class="acts"><button class="btn go" data-apply="${x.index}">${t`Cambiar en la rutina`}</button><button class="btn flat" data-skip="${x.index}">${t`Ahora no`}</button><span class="meta">${tr(TREND[x.trend])}</span></div>`}</li>`;
}
// Aciertos: cada marca es una subida de peso pasada, de la más antigua a la más reciente.
function proof(c) {
  if (!c || c.n < 3) return '';
  return `<details class="proof"><summary><span class="dots" aria-hidden="true">${[...c.list].reverse().map(x => `<i class="${x.ok ? 'ok' : ''}"></i>`).join('')}</span><span>${t`Aguantaste <b>${c.ok} de tus últimas ${c.n} subidas</b> de peso`}</span></summary><p>${t`Es tu propio historial: las veces que la regla decía subir y subiste, y si ese día completaste todas las series dentro del rango. No garantiza la próxima, pero te dice cuánto fiarte.`}</p><ul>${c.list.map(x => `<li class="${x.ok ? 'ok' : ''}"><b>${esc(nm(x.title))}</b><span>${kg(x.kg, 2)} × ${x.reps.join(', ')}</span><em>${x.ok ? t`Completado` : t`No llegaste`}</em><small>${day(x.date, { day: 'numeric', month: 'short' })}</small></li>`).join('')}</ul></details>`;
}
// Nombre de rango en letras de cristal: una letra por elemento para que suban una a una y el haz de luz las cruce.
const glass = s => `<span class="sr">${s}</span><span class="glass" aria-hidden="true" style="--n:${[...s].length}">${[...s].map((c, i) => `<i style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</i>`).join('')}</span>`;
// Mide cada letra para que el metal y el haz recorran la palabra entera, sin cortes entre letras.
const fitGlass = new ResizeObserver(es => es.forEach(({ target: g }) => { g.style.setProperty('--W', g.offsetWidth + 'px'); for (const i of g.children) i.style.setProperty('--x', i.offsetLeft + 'px'); }));
new MutationObserver(() => document.querySelectorAll('.glass:not([data-fit])').forEach(g => { g.dataset.fit = 1; fitGlass.observe(g); })).observe(document.body, { childList: true, subtree: true });
// Discos de la barra de experiencia: los ganados, del color del rango; los que faltan, oscuros. Al final, el clip.
const PLATES = '<svg class="defs" aria-hidden="true" focusable="false"><defs><linearGradient id="fs" x2="1" y2="0"><stop offset="0" class="f3"/><stop offset="0.55" class="f2"/><stop offset="1" class="f4"/></linearGradient><linearGradient id="ff" x2="0.7" y2="1"><stop offset="0" class="f1"/><stop offset="0.45" class="f2"/><stop offset="1" class="f3"/></linearGradient><linearGradient id="fi" x2="0.3" y2="1"><stop offset="0" class="f3"/><stop offset="0.6" class="f2"/><stop offset="1" class="f1"/></linearGradient><symbol id="pf" viewBox="0 0 52 120"><ellipse cx="20" cy="60" rx="18" ry="57" fill="url(#fs)"/><rect x="20" y="3" width="12" height="114" fill="url(#fs)"/><ellipse cx="32" cy="60" rx="18" ry="57" fill="url(#ff)"/><ellipse cx="32" cy="60" rx="17.3" ry="56.2" fill="none" class="fe"/><ellipse cx="33" cy="60" rx="12.5" ry="42" fill="url(#fi)"/><ellipse cx="33.6" cy="60" rx="6.2" ry="14.5" fill="url(#ff)" class="fe"/><ellipse cx="34.2" cy="60" rx="3.2" ry="7.5" class="fo"/></symbol><linearGradient id="es" x2="1" y2="0"><stop offset="0" class="e3"/><stop offset="0.55" class="e2"/><stop offset="1" class="e4"/></linearGradient><linearGradient id="ef" x2="0.7" y2="1"><stop offset="0" class="e1"/><stop offset="0.45" class="e2"/><stop offset="1" class="e3"/></linearGradient><linearGradient id="ei" x2="0.3" y2="1"><stop offset="0" class="e3"/><stop offset="0.6" class="e2"/><stop offset="1" class="e1"/></linearGradient><symbol id="pe" viewBox="0 0 52 120"><ellipse cx="20" cy="60" rx="18" ry="57" fill="url(#es)"/><rect x="20" y="3" width="12" height="114" fill="url(#es)"/><ellipse cx="32" cy="60" rx="18" ry="57" fill="url(#ef)"/><ellipse cx="32" cy="60" rx="17.3" ry="56.2" fill="none" class="ee"/><ellipse cx="33" cy="60" rx="12.5" ry="42" fill="url(#ei)"/><ellipse cx="33.6" cy="60" rx="6.2" ry="14.5" fill="url(#ef)" class="ee"/><ellipse cx="34.2" cy="60" rx="3.2" ry="7.5" class="eo"/></symbol><linearGradient id="ck" x2="1" y2="0"><stop offset="0" class="c3"/><stop offset="0.45" class="c1"/><stop offset="1" class="c4"/></linearGradient></defs></svg>';
const CLIP = '<svg class="clip" viewBox="0 0 40 92" aria-hidden="true" focusable="false"><path d="M17 38 L5 5 M23 38 L31 4" class="cw"/><path d="M17 38 L5 5 M23 38 L31 4" class="cl"/><ellipse cx="11" cy="46" rx="3.4" ry="11" fill="none" class="cr"/><ellipse cx="16" cy="46" rx="3.4" ry="11" fill="none" class="cr"/><ellipse cx="21" cy="46" rx="3.4" ry="11" fill="none" class="cr"/><ellipse cx="26" cy="46" rx="3.4" ry="11" fill="none" class="cr"/><ellipse cx="31" cy="46" rx="3.4" ry="11" fill="none" class="cr"/></svg>';
function hero() {
  const r = D.rank, n = RANKS[r.i], f = r.pct / 10;
  return `<div class="stage home"><div class="hero">${coin(r.i, t`Insignia ${n.name}`, true)}<div><p class="hi">${t`Hola, ${esc(D.me.name)}. Tu rango es`}</p><h1 style="--n:${n.name.length}">${glass(n.name)}</h1><p class="xp"><span class="num" aria-hidden="true" data-count="${r.xp}">${xp(r.xp)}</span><span class="sr">${xp(r.xp)}</span><span class="mute">${tr(n.text)}</span></p>
    ${r.next === null ? '' : `<div class="bar"><div class="load" data-see role="progressbar" aria-label="${t`Progreso hacia ${RANKS[r.next].name}`}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r.pct}">${PLATES}${Array.from({ length: 10 }, (_, i) => { const p = Math.max(0, Math.min(1, f - i)); return `<i style="--i:${i};--f:${p * 100}%"><svg viewBox="0 0 52 120"><use href="#pe"/></svg>${p > 0 ? `<b><svg viewBox="0 0 52 120"><use href="#pf"/></svg></b>` : ''}</i>`; }).join('')}${CLIP}</div>${badge(r.next, 128)}</div><p class="left">${t`Te faltan ${xp(r.left)} para <b>${RANKS[r.next].name}</b>.`}</p>`}</div></div></div>`;
}
const current = () => D.plan.routines.find(x => x.id === routine) || D.plan.routines.find(x => x.id === D.plan.next);
function today() {
  const P = D.plan, r = current(), w = D.week, left = Math.max(0, w.goal - w.days.length), todo = r?.recs.filter(x => x.sets && !x.same && !x.skipped) || [], ready = todo.length, rest = r?.recs.filter(x => !x.sets || x.skipped) || [];
  const five = Object.keys(LIFTS).map(k => D.strength.find(s => s.lift === k)).filter(s => s?.level !== undefined);
  const days = [...t`LMXJVSD`].map((l, i) => { const d = Motor.addDays(w.monday, i), on = w.days.includes(d); return `<li class="${on ? 'on' : ''} ${d === w.today ? 'now' : ''}" style="--i:${i}"><i></i><span role="img" aria-label="${day(d, { weekday: 'long' })}${on ? t`, entrenado` : ''}">${l}</span></li>`; }).join('');
  const plan = !P.ok ? t`No hemos podido leer tus rutinas. Comprueba en Hevy que la app tiene ese permiso y pulsa Actualizar.` : !r ? t`Todavía no tienes rutinas en Hevy. Crea una y pulsa Actualizar para recibir recomendaciones.` : '';
  return hero() + `<section class="two"><div><div class="head"><div><h2>${r ? (r.id === P.next ? t`Te toca ${esc(r.title)}` : esc(r.title)) : t`Próximo entreno`}</h2>${r ? `<p>${ready ? t`${many(ready, 'cambio recomendado', 'cambios recomendados')} en esta rutina.` : t`Tu rutina está al día.`}</p>` : ''}</div>${P.routines.length > 1 ? seg('rutina', t`Rutina`, P.routines.slice(0, 12).map(x => ['routine', x.id, x.title, x.id === r?.id])) : ''}</div>
    ${plan ? `<p class="lead" style="margin-top:16px">${plan}</p>` : ''}${r ? `${proof(P.check)}${ready > 1 ? `<div class="all"><button class="btn go" id="all">${t`Aplicar los ${ready} cambios`}</button><span class="mute">${t`Verás la lista antes de guardar.`}</span></div>` : ''}<ul class="recs">${r.recs.filter(x => !rest.includes(x)).map((x, i) => recCard(x, i)).join('')}</ul>${rest.length ? `<details class="card idle"><summary>${many(rest.length, 'ejercicio sin recomendación', 'ejercicios sin recomendación')}</summary><ul>${rest.map(x => `<li>${thumb(x.t, 'sm', x.title)}<div><b>${esc(nm(x.title))}</b><p>${x.skipped ? t`Has descartado esta recomendación. Habrá otra después de tu próximo entreno.` : esc(tr(x.why))}</p></div></li>`).join('')}</ul></details>` : ''}` : ''}</div>
    <aside class="side"><div class="card"><h2>${t`Esta semana`}</h2><ol class="week" data-see>${days}</ol>
      <p style="margin-top:16px"><b>${!left ? t`Objetivo cumplido.` : w.rest ? t`Semana de descanso.` : left === 1 ? t`Te queda 1 entreno.` : t`Te quedan ${left} entrenos.`}</b> <span class="mute">${w.streak ? t`Racha de ${many(w.streak, 'semana', 'semanas')}.` : t`La racha empieza al cumplir una semana.`}</span></p>${left ? `<div class="acts"><button class="btn steel" id="rest">${w.rest ? t`Quitar el descanso` : t`Planificar descanso`}</button></div>` : ''}</div>
    <div class="card"><h2>${t`Misiones`}</h2><ul>${D.missions.map(m => `<li class="mis ${m.done ? 'done' : ''}"><div><h3>${tr(m.title)}</h3><span class="tag">${m.done ? ICON.ok : ''}+${xp(m.xp)}</span></div><p>${tr(m.text)}</p>${meter(m.n / m.goal, tr(m.title))}<p>${m.done ? t`Completada.` : t`${m.n} de ${m.goal}. Hasta el ${day(m.ends, { weekday: 'long' })}.`}</p></li>`).join('')}</ul></div></aside></section>
    ${five.length ? `<section><h2>${t`Tu fuerza`}</h2><div class="lifts">${five.map(s => `<button class="card" data-lift="${esc(s.t)}"><span>${tr(LIFTS[s.lift])}</span><b>${LEVELS[s.level]}</b>${meter(s.pct / 100, t`Progreso hacia el siguiente nivel`)}</button>`).join('')}</div></section>` : ''}
    ${D.last ? `<section><h2>${t`Último entreno`}</h2><dl class="card lastw"><div><dt>${day(D.last.date, { weekday: 'long', day: 'numeric', month: 'long' })}</dt><dd>${esc(D.last.title || t`Entreno`)}</dd></div><div><dt>${t`Series de trabajo`}</dt><dd>${D.last.sets}</dd></div><div><dt>${t`Peso total movido`}</dt><dd>${kg(D.last.kilos, 0)}</dd></div></dl></section>` : ''}`;
}

const METRIC = { e1: ['Máximo estimado', p => val(p.e1), unit], kg: ['Peso máximo', p => val(p.kg), unit], reps: ['Repeticiones', p => p.reps, () => t`rep.`] };
function chart(s) {
  const [label, f, u] = METRIC[metric], name = tr(label), pts = s.points.filter(p => metric !== 'e1' || p.e1);
  if (pts.length < 2) return `<p class="mute" style="margin-top:18px">${t`Hacen falta dos entrenos para dibujar la evolución.`}</p>`;
  const W = innerWidth < 600 ? 360 : 760, H = W < 600 ? 250 : 290, L = 52, R = 16, T = 30, B = 34, vs = pts.map(f), goal = metric === 'e1' && s.next ? val(s.next) : null, t0 = Date.parse(pts[0].date), t1 = Date.parse(pts.at(-1).date);
  let lo = Math.min(...vs), hi = Math.max(...vs); const showGoal = goal && goal < hi + (hi - lo || 1) * .8; if (showGoal) hi = Math.max(hi, goal);
  const raw = (hi - lo || 4) / 3, mag = 10 ** Math.floor(Math.log10(raw)), st = Math.max(metric === 'reps' ? 1 : 0, [1, 2, 2.5, 5, 10].find(k => k * mag >= raw) * mag);
  lo = Math.max(0, Math.floor(lo / st) * st); hi = Math.ceil(hi / st) * st; if (hi === lo) hi += st;
  const x = p => L + (Date.parse(p.date) - t0) / (t1 - t0) * (W - L - R), y = v => H - B - (v - lo) / (hi - lo) * (H - T - B), ticks = []; for (let v = lo; v <= hi + st / 99; v += st) ticks.push(v);
  const end = pts.at(-1), short = { day: 'numeric', month: 'short' }, line = 'M' + pts.map(p => x(p).toFixed(1) + ' ' + y(f(p)).toFixed(1)).join('L'), data = pts.map(p => [x(p) / W, y(f(p)), `${nf(f(p))} ${u()}`, `${day(p.date)}: ${nf(val(metric === 'e1' ? p.bkg : p.kg), 2)} ${unit()} × ${metric === 'e1' ? p.breps : p.reps}`]);
  return `<div class="chart fresh" data-pts="${esc(JSON.stringify(data))}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${t`${name} en ${esc(nm(s.title))}: de ${nf(vs[0])} a ${nf(vs.at(-1))} ${u()}`}"><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#19c37d" stop-opacity=".28"/><stop offset="1" stop-color="#19c37d" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#24302b"/><text x="${L - 10}" y="${y(v) + 5}" text-anchor="end">${nf(v)}</text>`).join('')}<text x="${L}" y="${H - 8}">${day(pts[0].date, short)}</text><text x="${W - R}" y="${H - 8}" text-anchor="end">${day(end.date, short)}</text><text x="${L - 10}" y="12" text-anchor="end">${u()}</text>
    ${showGoal ? `<line x1="${L}" x2="${W - R}" y1="${y(goal)}" y2="${y(goal)}" stroke="#8a9690" stroke-dasharray="5 5"/><text x="${L + 6}" y="${y(goal) - 7}">${LEVELS[s.level + 1]}: ${kg(s.next)}</text>` : ''}
    <g class="draw"><path d="${line}L${x(end).toFixed(1)} ${H - B}L${L} ${H - B}z" fill="url(#area)"/><path d="${line}" fill="none" stroke="#19c37d" stroke-width="2.5" stroke-linejoin="round"/></g><circle class="dot" cx="${x(end)}" cy="${y(f(end))}" r="5.5" fill="#00e887" stroke="#080b0a" stroke-width="2"/><g class="cross" visibility="hidden"><line y1="${T}" y2="${H - B}" stroke="#8a9690"/><circle r="5.5" fill="#f5f7f6" stroke="#080b0a" stroke-width="2"/></g></svg><div class="tip"></div></div>`;
}
function strength() {
  const all = D.strength, s = all.find(x => x.t === lift) || all[0];
  if (!s) return `<section class="first"><h1>${t`Fuerza`}</h1><p class="lead">${t`Aún no hay series con peso en tu historial. Registra un entreno en Hevy y pulsa Actualizar.`}</p></section>`;
  const name = x => x.lift ? tr(LIFTS[x.lift]) : esc(nm(x.title)), item = x => `<button data-lift="${esc(x.t)}" aria-pressed="${x === s}"><span><b class="named">${thumb(x.t, 'sm', x.title)}${name(x)}</b><em>${x.level !== undefined ? LEVELS[x.level] : ''}</em></span></button>`, basic = all.filter(x => x.lift), rest = all.filter(x => !x.lift), b = s.best;
  return `<section class="first"><h1>${t`Fuerza`}</h1><p class="lead mute">${t`Mide lo que levantas, no tu constancia. Los niveles son una escala propia según tu peso corporal y no te comparan con otras personas.`}</p><div class="split"><div class="pick" data-glide="ejercicio">${basic.length ? `<h3>${t`Con nivel`} <small>${basic.length}</small></h3>` + basic.map(item).join('') : ''}${rest.length ? `<h3>${t`Solo evolución`} <small>${rest.length}</small></h3>` + rest.map(item).join('') : ''}</div>
    <div><div class="card" id="ficha"><h2 class="named">${thumb(s.t, 'lg', s.title)}${label(s.t, name(s))}</h2>${s.level !== undefined ? `<p class="lead"><b>${LEVELS[s.level]}.</b> ${s.next ? t`${LEVELS[s.level + 1]} empieza en ${kg(s.next)} de máximo estimado. Te faltan ${kg(Math.max(0, s.next - b.e1))}.` : t`Has llegado al nivel más alto.`}</p><div class="lvl" aria-hidden="true">${LEVELS.map((_, i) => meter(i < s.level ? 1 : i === s.level ? Math.max(4, s.pct) / 100 : 0).replace('<i style="', `<i style="--i:${i};`)).join('')}</div><p class="lvls"><span>${LEVELS[0]}</span><span>${LEVELS[5]}</span></p>` : ''}
    ${s.review ? `<p class="warn" style="margin-top:14px">${t`Hay una marca muy por encima de las demás. No cuenta hasta que la repitas otro día.`}</p>` : ''}
    <dl class="stats">${b ? `<div><dt>${t`Máximo estimado`}</dt><dd>${kg(b.e1)}<small>${t`para una repetición`}</small></dd></div><div><dt>${t`Mejor serie`}</dt><dd>${kg(b.bkg, 2)} × ${b.breps}<small>${day(b.date)}</small></dd></div>` : ''}${s.max ? `<div><dt>${t`Peso máximo`}</dt><dd>${kg(s.max.kg, 2)}<small>${many(s.max.reps, 'repetición', 'repeticiones')}</small></dd></div>` : ''}${s.ratio ? `<div><dt>${t`Fuerza relativa`}</dt><dd>${nf(s.ratio, 2)}<small>${t`veces tu peso`}</small></dd></div>` : ''}<div><dt>${t`Entrenos`}</dt><dd>${s.count}<small>${t`en el último año`}</small></dd></div></dl></div>
    <div class="head" style="margin-top:36px"><h2>${t`Evolución`}</h2>${seg('dato', t`Dato del gráfico`, Object.entries(METRIC).map(([k, [n]]) => ['metric', k, tr(n), k === metric]))}</div>${chart(s)}
    <details><summary>${t`Ver los datos en una tabla`}</summary><div class="scroll" tabindex="0"><table><thead><tr><th>${t`Fecha`}</th><th>${t`Peso máximo`}</th><th>${t`Rep.`}</th><th>${t`Máximo estimado`}</th></tr></thead><tbody>${[...s.points].reverse().map(p => `<tr><td>${day(p.date, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${kg(p.kg, 2)}</td><td>${p.reps}</td><td>${p.e1 ? kg(p.e1) : t`Más de 10 rep.`}</td></tr>`).join('')}</tbody></table></div></details></div></div></section>`;
}
function ranks() {
  const r = D.rank, when = i => r.reached.find(x => x.i === i)?.date;
  return `<section class="first"><div class="head"><div><h1>${t`Rangos`}</h1><p class="lead mute">${t`Premian la constancia. Nunca bajan, aunque pares una temporada.`}</p></div><button class="btn steel" data-share>${ICON.share}<span>${t`Compartir mi rango`}</span></button></div><ol class="ladder">${RANKS.map((n, i) => `<li class="${i > r.i ? 'lock' : i === r.i ? 'me' : ''}" style="--i:${i}">${i <= r.i ? `<button data-show="${i}" aria-label="${t`Ver la insignia ${n.name}`}">${coin(i, '', i === r.i)}</button>` : `<div class="no">${coin(i, '')}</div>`}<h3>${i === r.i ? glass(n.name) : n.name}</h3><p>${i > r.i ? t`Desde ${xp(n.min)}` : i === r.i ? (when(i) ? t`Tu rango desde el ${day(when(i))}` : t`Tu rango`) : when(i) ? t`Conseguido el ${day(when(i))}` : t`Conseguido`}</p></li>`).join('')}</ol></section>
    <section class="two"><div class="card"><h2>${t`Historial de XP`}</h2>${r.log.length ? `<div class="scroll" tabindex="0"><table><thead><tr><th>${t`Fecha`}</th><th>${t`Motivo`}</th><th>XP</th></tr></thead><tbody>${r.log.map(x => `<tr><td>${day(x.date, { day: 'numeric', month: 'short' })}</td><td>${tr(LABEL[x.kind])}${x.detail ? `<br><span class="mute">${x.kind === 'week' ? many(parseInt(x.detail), 'entreno', 'entrenos') : esc(x.kind === 'mission' ? tr(x.detail) : x.detail)}</span>` : ''}</td><td><b>+${x.amount}</b></td></tr>`).join('')}</tbody></table></div>` : `<p class="lead">${t`Aquí verás cada premio. El primero llega con tu próximo entreno.`}</p>`}</div>
    <div class="card"><h2>${t`Cómo se gana`}</h2><table><tbody>${Object.keys(LABEL).map(k => `<tr><td>${tr(LABEL[k])}</td><td><b>+${XP[k]}</b></td></tr>`).join('')}</tbody></table><p class="mute" style="margin-top:16px;font-size:15px">${t`Cuenta un entreno al día, con ${XP.minSets} series como mínimo, hasta tu objetivo semanal. Los récords suman ${XP.recordsPerWeek} veces por semana como máximo. Entrenar más días no da más XP.`}</p></div></section>`;
}
// Se puede estar en varias ligas: arriba se elige cuál mirar, y «Otra liga» abre los formularios de crear y unirse.
let adding = false;
function league() {
  if (!D.league || adding) return `<section class="first">${D.league ? `<button class="btn flat back" id="back-league">${t`Volver a mis ligas`}</button>` : ''}<h1>${D.league ? t`Otra liga` : t`Liga`}</h1><p class="lead mute">${t`Gana quien más mejora respecto a sí mismo, no quien más levanta. Cada temporada dura cuatro semanas.`}</p><label class="check"><input type="checkbox" id="j-share"> <span>${t`Acepto que la gente de mi liga vea mi nombre de Hevy, mi insignia, mis niveles de fuerza, mis puntos y si tengo marcas en revisión. No verán mis kilos ni mi peso corporal. Puedo salir cuando quiera.`}</span></label><div class="divs"><form class="card" id="f-unirse" novalidate><label>${t`Código de la liga`}<input id="j-code" autocomplete="off" autocapitalize="characters" maxlength="8" value="${esc(invite)}"></label><button class="btn go">${t`Unirme`}</button></form><form class="card" id="f-liga" novalidate><label>${t`Nombre de una liga nueva`}<input id="j-name" maxlength="40" autocomplete="off"></label><button class="btn go">${t`Crear liga`}</button></form></div></section>`;
  const L = D.league, rows = D.people.map(p => ({ ...p, ...p.weeks.at(-1) })).sort((a, b) => b.points - a.points), max = Math.max(140, ...rows.map(x => x.points));
  // Podio: con cuatro o más personas se destacan los tres primeros; con dos o tres, solo el primero. Hace falta haber puntuado.
  const podium = rows.length > 3 ? 3 : rows.length > 1 ? 1 : 0, PLACE = [t`Primero`, t`Segundo`, t`Tercero`];
  const row = (x, i) => { const p = i < podium && x.points > 0 ? i + 1 : 0; return `<li class="card row ${x.me ? 'me' : ''} ${p ? 'p' + p : ''}" style="--i:${i}">${p ? `<span class="medal"><b>${p}</b>${PLACE[i]}</span>` : `<span class="pos">${i + 1}</span>`}${badge(x.badge, 128, RANKS[x.badge].name)}<span><strong>${esc(x.name)}</strong>${x.me ? `<em>${t`Tú`}</em>` : ''}</span><output aria-label="${t`${x.points} puntos`}">${x.points}</output><span class="pts" data-see aria-hidden="true"><i style="width:${x.improve / max * 100}%"></i><i style="width:${x.steady / max * 100}%"></i></span><small>${t`Mejora ${x.improve}, constancia ${x.steady}.`} ${x.rank === null ? t`Fuerza sin nivel.` : t`Fuerza ${LEVELS[x.rank]}.`}${x.review.length ? ` <span class="warn">${t`${x.review.map(k => tr(LIFTS[k])).join(', ')}: marca en revisión.`}</span>` : ''}</small></li>`; };
  const mine = D.leagues || [], pick = `<div class="leagues">${mine.length > 1 ? seg('liga', t`Tus ligas`, mine.map(x => ['liga', x.code, x.name, x.code === L.code])) : ''}<button class="btn steel" id="more-league">${ICON.reps}${t`Otra liga`}</button></div>`;
  return `<section class="first">${pick}<h1>${esc(L.name)}</h1><p class="lead mute">${t`Gana quien más mejora. Semana ${L.week} de 4; la temporada acaba el ${day(L.ends)}.`}${L.last?.first ? ' ' + t`La temporada anterior la ganó ${esc(L.last.first)}.` : ''}</p><ol class="table">${rows.map(row).join('')}</ol>
    <div class="acts" style="margin-top:36px"><span>${t`Código para invitar:`} <b class="invite">${esc(L.code)}</b></span>${navigator.share ? `<button class="btn go" id="invite">${t`Compartir la liga`}</button>` : ''}<button class="btn ${navigator.share ? 'steel' : 'go'}" id="copy">${t`Copiar enlace`}</button><button class="btn flat" id="leave">${t`Salir de la liga`}</button></div></section>`;
}
// Barra y discos que hay en el gimnasio: las recomendaciones solo usan pesos que se pueden montar.
const BARS = { kg: [20, 15, 10], lb: [45, 35, 25] }, wholeGear = u => ({ bar: BARS[u][0], plates: PLATE[u].map(p => p[0]) });
const gearFields = (u, g) => `<label>${t`Peso de la barra`}<select id="p-bar">${BARS[u].map(b => `<option value="${b}" ${b === g.bar ? 'selected' : ''}>${b} ${u}</option>`).join('')}</select></label><fieldset><legend>${t`Discos que tienes (${u})`}</legend>${PLATE[u].map(p => `<label class="chip" style="--c:${p[1]};${p[4] ? `--t:${p[4]}` : ''}"><input type="checkbox" name="plate" value="${p[0]}" ${g.plates.includes(p[0]) ? 'checked' : ''}><span>${nf(p[0], 2)}</span></label>`).join('')}</fieldset>`;
function profile() {
  const m = { ...D.me, unit: D.me.ready ? D.me.unit : /-US$/i.test(navigator.language) ? 'lb' : 'kg' }, o = (v, t, s) => `<option value="${v}" ${String(s) === String(v) ? 'selected' : ''}>${t}</option>`;
  return `<form id="f-perfil" novalidate><div class="fields"><label>${t`Unidades`}<select id="p-unit">${o('kg', t`Kilos`, m.unit)}${o('lb', t`Libras`, m.unit)}</select></label><label>${t`Peso corporal`}<input id="p-kg" inputmode="decimal" autocomplete="off" value="${m.bodyweight ? plain(val(m.bodyweight), 1) : ''}"></label><label>${t`Escala de fuerza`}<select id="p-table">${o('hombre', t`Hombre`, m.table)}${o('mujer', t`Mujer`, m.table)}</select></label><label>${t`Entrenos por semana`}<select id="p-goal">${[2, 3, 4, 5].map(n => o(n, n, m.goal)).join('')}</select></label></div>
    ${m.ready ? `<p class="mute" style="margin-top:14px;font-size:15px">${t`Si cambias los entrenos por semana, empieza a contar el lunes.`}${D.week.goal !== D.week.nextGoal ? ' ' + t`Esta semana tu objetivo sigue siendo ${D.week.goal}.` : ''}</p><div class="gear" id="gear">${gearFields(m.unit, m.gear)}</div>` : `<label class="check"><input type="checkbox" id="p-consent"> <span>${t`Acepto que se use mi peso corporal para calcular mi fuerza relativa. Puede considerarse un dato de salud. Nadie más lo ve y puedo borrarlo cuando quiera.`}</span></label>`}<button class="btn go">${m.ready ? t`Guardar perfil` : t`Calcular mi rango`}</button></form>`;
}
const setsChange = c => { const list = a => a.map(s => [s.kg === null ? '' : kg(s.kg, 2), s.reps ? s.reps + t` rep.` : ''].filter(Boolean).join(' × ') || t`sin peso`).filter((x, i, l) => l.indexOf(x) === i).join(', '); return t`De ${list(c.before)} a ${list(c.after)}, el ${new Date(c.at).toLocaleDateString(Idioma.loc, { day: 'numeric', month: 'long' })}.`; };
function account() {
  return `<section class="first"><h1>${t`Cuenta`}</h1><div class="two" style="margin-top:32px"><div class="card"><h2>${t`Tu perfil`}</h2>${profile()}</div><div class="card"><h2>${t`Sesión`}</h2><p class="mute" style="margin-top:10px">${D.me.synced ? t`Última lectura de Hevy: ${new Date(D.me.synced).toLocaleString(Idioma.loc, { dateStyle: 'medium', timeStyle: 'short' })}.` : t`Aún no hemos leído Hevy.`}</p><div class="acts"><button class="btn steel" id="logout">${t`Cerrar sesión`}</button><button class="btn flat" id="wipe">${t`Borrar mis datos`}</button></div></div></div></section>
    <section><h2>${t`Cambios en tus rutinas`}</h2>${D.changes.length ? `<ul class="chgs">${D.changes.map(c => `<li class="card chg"><h3>${t`${esc(nm(c.title))}, en ${esc(c.routine_title)}`}</h3><p>${setsChange(c)}</p>${c.undone ? `<span class="mute">${t`Deshecho`}</span>` : `<button class="btn steel" data-undo="${c.id}">${t`Deshacer`}</button>`}</li>`).join('')}</ul>` : `<p class="lead mute">${t`Aún no has aplicado ninguna recomendación. Aquí podrás verlas y deshacerlas.`}</p>`}</section>`;
}

// Textos que están fuera de las pantallas.
function frame() {
  document.documentElement.lang = Idioma.lang; document.querySelector('.skip').textContent = t`Ir al contenido`; $('nav').setAttribute('aria-label', t`Secciones`); $('sync').innerHTML = `${ICON.sync}<span>${t`Actualizar`}</span>`; $('lang').setAttribute('aria-label', t`Idioma`); $('lang').innerHTML = ['es', 'en'].map(l => `<button data-lang="${l}" lang="${l}" aria-pressed="${Idioma.lang === l}">${l.toUpperCase()}</button>`).join('');
  $('demo').innerHTML = `<span><b>${t`Demo con datos inventados.`}</b> <span class="more">${t`Prueba lo que quieras: nada llega a Hevy.`}</span></span> <a href="/">${t`Usar mis datos`}</a>`;
  document.querySelector('footer').innerHTML = `<p>${t`Creada por <b>Arnau Garcia Lluch</b>. App independiente, compatible con Hevy.`}</p><p><a href="${t`/privacidad`}">${t`Privacidad`}</a><button data-lang="${t`en`}" lang="${t`en`}">${t`English`}</button></p>`;
}
// how: 'load' al abrir, 'route' al cambiar de sección; sin valor, solo se actualizan los datos.
function draw(how) {
  const on = !!D?.me.ready, v = $('vista'), was = Mov.snap(); document.body.classList.toggle('in', on); $('nav').hidden = !on; $('sync').hidden = !on || DEMO; $('demo').hidden = !DEMO;
  v.className = how ? 'enter' + (how === 'load' ? ' load0' : '') : '';
  if (!D) return landing();
  if (!on) { v.innerHTML = `<section class="first"><h1>${t`Hola, ${esc(D.me.name)}`}</h1><p class="lead">${t`Falta un paso. Después leeremos tu último año de entrenos y tus rutinas. Ninguna rutina cambiará sin tu confirmación.`}</p><div class="card" style="margin-top:28px">${profile()}</div></section>`; return; }
  const k = view(), r = D.rank.i; document.documentElement.style.setProperty('--rank', RANKS[r].color);
  $('nav').innerHTML = Object.entries(VIEWS).map(([id, [n]]) => `<a href="#${id}" ${id === k ? 'aria-current="page"' : ''}>${ICON[id]}${tr(n)}</a>`).join('');
  v.innerHTML = VIEWS[k][1](); document.title = `${tr(VIEWS[k][0])}, REP PILOT`;
  if (!how) document.querySelector('.chart')?.classList.remove('fresh');
  if (how === 'route') { scrollTo(0, 0); v.focus({ preventScroll: true }); }
  const party = r > D.rank.seen && !$('up').open && !$('dlg').open;
  if (!how) Mov.see(v, false); // antes de medir nada: así lo que ya estaba cargado no vuelve a animarse
  Mov.play(was); Mov.tilt(document.querySelector('.stage'), document.querySelector('.stage .coin'));
  if (party) return celebrate(r, D.rank.seen < 0 ? 'first' : 'new'); // la pantalla de debajo se anima al cerrar la celebración
  if (how) Mov.see(v, true); if (how === 'load') Mov.all('[data-count]', v).forEach(e => Mov.count(e, xp));
}
function celebrate(i, kind, origin) {
  const n = RANKS[i], T = { first: [t`Empiezas en ${n.name}`, t`Hemos contado tus últimas ${XP.startWeeks} semanas de entrenos: ${xp(D.rank.xp)}.`], new: [t`Has subido a ${n.name}`, t`${xp(D.rank.xp)}, entreno a entreno.`], show: [n.name, i ? t`Se consigue con ${xp(n.min)}.` : t`El punto de partida.`] }[kind], u = $('up'), party = kind !== 'show';
  u.style.setProperty('--rank', n.color); u.dataset.kind = kind; u.className = party ? 'new' : 'show';
  u.innerHTML = `<div class="gem"><span class="ring"></span>${coin(i, '')}</div><div class="txt"><h1 id="up-t" style="--n:${T[0].length}">${T[0].replace(n.name, glass(n.name))}</h1><p class="lead">${T[1]} ${tr(n.text)}</p><div class="acts"><button class="btn go" data-close>${party ? t`Seguir` : t`Cerrar`}</button>${i === D.rank.i ? `<button class="btn steel" data-share>${ICON.share}<span>${t`Compartir`}</span></button>` : ''}</div></div>`;
  u.showModal(); const c = u.querySelector('.coin');
  if (party) { Mov.burst(u.querySelector('.gem'), 320); if (!Mov.calm.matches) u.querySelector('.gem').animate([{ transform: 'none' }, { transform: 'translateY(7px)' }, { transform: 'translateY(-4px)' }, { transform: 'none' }], { duration: 220, delay: 320 }); }
  else if (origin && !Mov.calm.matches) c.animate([Mov.from(origin, c.getBoundingClientRect()), { transformOrigin: '0 0', transform: 'none' }], { duration: 480, easing: Mov.OUT });
}
$('up').addEventListener('close', () => { if ($('up').dataset.kind === 'show' || !D) return; D.rank.seen = D.rank.i; if (!DEMO) api('visto', {}).catch(() => {}); born = performance.now(); draw('load'); });

// Cartel con la insignia. Se dibuja en el dispositivo y solo sale de él si la persona lo comparte.
async function share() {
  const d = $('dlg'), n = RANKS[D.rank.i]; d.oninput = d.onclick = null;
  const canvas = await Cartel({ rank: n, name: t`Mi rango: ${n.name}`, line: D.week.streak ? t`Racha de ${many(D.week.streak, 'semana', 'semanas')}` : tr(n.text), host: location.host });
  const file = new File([await new Promise(r => canvas.toBlob(r, 'image/jpeg', .92))], `rep-pilot-${n.id}.jpg`, { type: 'image/jpeg' }), can = !!navigator.canShare?.({ files: [file] });
  d.innerHTML = `<form method="dialog"><h2 id="dlg-t">${t`Compartir mi rango`}</h2><p>${t`La imagen lleva tu rango y tu racha. Ni tu nombre, ni tus pesos.`}</p><div class="poster"></div><div class="acts">${can ? `<button class="btn go" type="button" id="send">${t`Compartir`}</button>` : ''}<button class="btn ${can ? 'steel' : 'go'}" type="button" id="save-img">${t`Descargar`}</button><button class="btn flat">${t`Cerrar`}</button></div></form>`;
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', t`Insignia ${n.name}`); d.querySelector('.poster').append(canvas); d.showModal();
  if (can) $('send').onclick = () => navigator.share({ files: [file], title: 'REP PILOT' }).catch(e => { if (e.name !== 'AbortError') say(t`No se ha podido compartir. Prueba a descargar la imagen.`); });
  $('save-img').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
}
function ask(index) {
  const r = current(), x = r.recs.find(x => x.index === index), d = $('dlg'), w = x.sets.some(s => s.kg !== null), ranged = x.now.every(s => s.range), step = lb() ? Math.round(x.step / LB * 2) / 2 : x.step;
  const now = s => [s.kg === null ? '' : kg(s.kg, 2), s.reps && !s.range ? '× ' + s.reps : ''].filter(Boolean).join(' ') || t`sin peso`;
  // Lo que hiciste de verdad en esa serie el último día (sin calentamientos); si no hay, lo que pone la rutina.
  const did = i => { const s = x.last?.sets[i]; return t`En tu rutina: ${now(x.now[i])}` + (s ? '<br>' + t`Última vez: ${now({ kg: s.weight_kg || null, reps: s.reps })}` : ''); };
  const stepper = (attr, v, label, by, mode, was) => `<div class="step${String(v) !== String(was) ? ' chg' : ''}"><button type="button" data-by="${-by}" aria-label="${t`Bajar ${label}`}">${ICON.none}</button><input ${attr} inputmode="${mode}" autocomplete="off" aria-label="${label}" value="${v}"><button type="button" data-by="${by}" aria-label="${t`Subir ${label}`}">${ICON.reps}</button></div>`;
  d.innerHTML = `<form method="dialog" novalidate><h2 id="dlg-t">${t`Cambiar ${esc(r.title)}`}</h2><p>${esc(nm(x.title))}. ${esc(tr(x.why))}</p><p class="delta">${t`Cambia en tu rutina: ${delta(x)}. Lo marcado en verde es lo nuevo.`}</p>${x.equipment === 'barbell' ? '<figure class="rack" id="live"><div class="sleeve" aria-hidden="true"></div><figcaption></figcaption></figure>' : ''}
    <ol class="sets"><li class="hd" aria-hidden="true"><span></span>${w ? `<span>${t`Peso (${unit()})`}</span>` : ''}<span>${t`Repeticiones`}</span></li>${x.sets.map((s, i) => `<li><div><b>${t`Serie ${i + 1}`}</b><small>${did(i)}</small></div>${w ? stepper('data-kg', s.kg === null ? '' : plain(val(s.kg), 2), t`peso de la serie ${i + 1} (${unit()})`, step, 'decimal', x.now[i].kg === null ? '' : plain(val(x.now[i].kg), 2)) : ''}${x.now[i].range ? `<span class="rg">${t`${x.now[i].range[0]} a ${x.now[i].range[1]} rep.`}</span>` : stepper('data-reps', s.reps, t`repeticiones de la serie ${i + 1}`, 1, 'numeric', x.now[i].reps)}</li>`).join('')}</ol>
    <p class="note">${ranged ? t`Tu rango de repeticiones no cambia; en el próximo entreno, apunta a ${x.sets[0].reps}.` + ' ' : ''}${x.warm ? many(x.warm, 'serie de calentamiento', 'series de calentamiento') + ' ' + (x.warm === 1 ? t`no se toca.` : t`no se tocan.`) + ' ' : ''}${t`El resto de la rutina queda igual. Podrás deshacerlo en Cuenta.`}</p><p class="err" role="alert" hidden></p><div class="acts"><button class="btn go" id="save" type="button">${t`Guardar en Hevy`}</button><button class="btn flat">${t`Cancelar`}</button></div></form>`;
  // La barra se carga y descarga en directo con el peso de la primera serie.
  const live = $('live'); let old = [];
  const load = () => {
    const ps = live && plates(toKg(number(d.querySelector('[data-kg]')?.value || ''))), box = live?.firstElementChild; if (!live) return; live.hidden = !ps; if (!ps) { old = []; return; }
    const same = ps.findIndex((p, i) => p !== old[i]), keep = same < 0 ? ps.length : same; box.innerHTML = ps.map(disk).join(''); live.classList.add('seen'); live.lastElementChild.textContent = caption(ps);
    if (!Mov.calm.matches) [...box.children].slice(keep).forEach((e, i) => e.animate([{ transform: 'translateX(90px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, delay: i * 45, easing: Mov.OUT, fill: 'backwards' })); old = ps;
  };
  d.oninput = load; d.onclick = e => {
    const b = e.target.closest('[data-by]'); if (!b) return; const i = b.parentElement.querySelector('input'), v = number(i.value) || 0, n = Math.max(i.hasAttribute('data-reps') ? 1 : 0, Math.round((v + +b.dataset.by) * 100) / 100); i.value = plain(n, 2); load();
  };
  d.showModal(); load(); $('save').focus({ preventScroll: true });
  $('save').onclick = async () => {
    const ks = [...d.querySelectorAll('[data-kg]')], rs = [...d.querySelectorAll('[data-reps]')], err = d.querySelector('.err'), b = $('save');
    const sets = x.sets.map((s, i) => ({ kg: !ks[i] || (s.kg === null && !ks[i].value.trim()) ? null : ks[i].value === ks[i].defaultValue ? s.kg : toKg(number(ks[i].value)), reps: x.now[i].range ? s.reps : number(rs.shift().value) }));
    const bad = sets.findIndex(s => (s.kg !== null && !(s.kg >= 0 && s.kg <= 1000)) || !(Number.isInteger(s.reps) && s.reps >= 1 && s.reps <= 100));
    if (bad >= 0) { err.hidden = false; err.textContent = t`Revisa la serie ${bad + 1}: escribe un peso y unas repeticiones válidos.`; return; }
    if (await act(b, 'rutina', { routine: r.id, index, updated: r.updated, sets, confirm: true })) { b.classList.add('ok'); await pause(520); d.close(); document.querySelector(`[data-rec="${index}"]`)?.classList.add('just'); say(DEMO ? t`Guardado en la demo. Con tu cuenta, cambiaría tu rutina de Hevy.` : t`${nm(x.title)}: cambio guardado en Hevy.`); } else d.close();
  };
}

// Todos los cambios de la rutina en una sola confirmación. Se guardan con los valores recomendados; para ajustar uno, usa su botón.
function askAll() {
  const r = current(), list = r.recs.filter(x => x.sets && !x.same && !x.skipped), d = $('dlg'); d.oninput = d.onclick = null;
  d.innerHTML = `<form method="dialog"><h2 id="dlg-t">${t`Aplicar ${list.length} cambios en ${esc(r.title)}`}</h2><p>${t`Se guardan en Hevy de una vez. Las series de calentamiento y el resto de la rutina no se tocan, y cada cambio se puede deshacer en Cuenta.`}</p>
    <ul class="alls">${list.map(x => `<li>${thumb(x.t, 'sm', x.title)}<div><b>${esc(nm(x.title))}</b><span>${delta(x)}</span></div></li>`).join('')}</ul><div class="acts"><button class="btn go" id="save" type="button">${t`Guardar todo en Hevy`}</button><button class="btn flat">${t`Cancelar`}</button></div></form>`;
  d.showModal(); $('save').focus({ preventScroll: true });
  $('save').onclick = async () => { const b = $('save'); if (await act(b, 'todo', { routine: r.id, index: list.map(x => x.index), updated: r.updated, confirm: true })) { b.classList.add('ok'); await pause(520); d.close(); say(DEMO ? t`Guardado en la demo. Con tu cuenta, cambiaría tu rutina de Hevy.` : t`${many(list.length, 'cambio guardado', 'cambios guardados')} en Hevy.`); } else d.close(); };
}

addEventListener('hashchange', () => D && draw('route'));
document.addEventListener('submit', async e => {
  const f = e.target, b = f.querySelector('button'); if (f.getAttribute('method') === 'dialog') return; e.preventDefault();
  if (f.id === 'f-perfil') {
    const v = number($('p-kg').value), was = D.me.ready, u = $('p-unit').value;
    const ok = await act(b, 'perfil', { bodyweight: u === 'lb' ? v * LB : v, table: $('p-table').value, goal: Number($('p-goal').value), unit: u, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, consent: $('p-consent')?.checked, gear: $('p-bar') && { bar: Number($('p-bar').value), plates: [...document.querySelectorAll('[name=plate]:checked')].map(p => Number(p.value)) } }, was ? t`Perfil guardado.` : ''); if (ok && !was && invite) location.hash = 'liga';
  } else if (f.id === 'f-unirse') (adding = false, act(b, 'unirse', { code: $('j-code').value, share: $('j-share').checked }, t`Ya estás en la liga.`));
  else if (f.id === 'f-liga') (adding = false, act(b, 'liga', { name: $('j-name').value, share: $('j-share').checked }, t`Liga creada. Comparte el código con tus amigos.`));
});
document.addEventListener('change', e => { // el peso escrito se convierte al cambiar de unidad
  if (e.target.id !== 'p-unit') return; const i = $('p-kg'), v = number(i.value), u = e.target.value; if (v) i.value = plain(u === 'lb' ? v / LB : v * LB, 1);
  if ($('gear')) $('gear').innerHTML = gearFields(u, u === D.me.unit ? D.me.gear : wholeGear(u));
});
async function exit(name, done) { if (DEMO) return say(t`En la demo no hay sesión ni datos que borrar.`); try { await api(name, {}); D = null; history.replaceState(null, '', '/'); draw('load'); say(done); } catch (e) { say(tr(e.message)); } }
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  const keep = (s, swap) => { draw(); document.querySelector(s)?.focus({ preventScroll: true }); if (swap) document.querySelector(swap)?.classList.add(swap === '.recs' ? 'fresh' : 'swap'); };
  if ('close' in d) $('up').close();
  else if ('share' in d) { if ($('up').open) $('up').close(); share(); }
  else if (d.lang) { Idioma.set(d.lang); frame(); if (DEMO && D) D = await sandbox('idioma').catch(() => D); draw(); }
  else if (d.routine) { if (d.routine === current()?.id) return; routine = d.routine; keep(`[data-routine="${CSS.escape(routine)}"]`, '.recs'); }
  else if (d.lift) { lift = d.lift; if (view() === 'fuerza') { const x = document.querySelector('.pick').scrollLeft; keep(`[data-lift="${CSS.escape(lift)}"]`, '#ficha'); document.querySelector('.pick').scrollLeft = x; document.querySelector('.chart')?.classList.add('fresh'); } else location.hash = 'fuerza'; }
  else if (d.metric) { if (d.metric === metric) return; metric = d.metric; keep(`[data-metric="${metric}"]`); document.querySelector('.chart')?.classList.add('fresh'); }
  else if (d.show) celebrate(+d.show, 'show', b.querySelector('.coin').getBoundingClientRect());
  else if (d.apply) ask(+d.apply);
  else if (b.id === 'all') askAll();
  else if (d.skip) act(b, 'descartar', { routine: current().id, index: +d.skip });
  else if (d.undo) act(b, 'deshacer', { id: +d.undo }, DEMO ? t`Cambio deshecho.` : t`Cambio deshecho en Hevy.`);
  else if (b.id === 'rest') act(b, 'descanso', {}, D.week.rest ? t`Descanso quitado.` : t`Descanso planificado. Tu racha no se rompe.`);
  else if (b.id === 'sync') act(b, 'sincronizar', {}, t`Datos actualizados desde Hevy.`);
  else if (b.id === 'leave') act(b, 'salir-liga', { code: D.league.code }, t`Has salido de ${D.league.name}.`);
  else if (d.liga) { if (d.liga === D.league?.code) return; act(b, 'ver-liga', { code: d.liga }); }
  else if (b.id === 'more-league') { adding = true; keep('#back-league'); }
  else if (b.id === 'back-league') { adding = false; keep('#more-league'); }
  else if (b.id === 'invite') navigator.share({ title: 'REP PILOT', text: t`Únete a mi liga «${D.league.name}» en REP PILOT. Gana quien más mejora, no quien más levanta.`, url: D.league.link }).catch(e => { if (e.name !== 'AbortError') say(t`No se ha podido compartir. Copia el enlace.`); });
  else if (b.id === 'copy') { try { await navigator.clipboard.writeText(D.league.link); b.classList.add('ok'); setTimeout(() => b.classList.remove('ok'), 1400); say(t`Enlace copiado.`); } catch { say(D.league.link); } }
  else if (b.id === 'logout') exit('cerrar', t`Sesión cerrada.`);
  else if (b.id === 'wipe') { $('dlg').oninput = $('dlg').onclick = null; $('dlg').innerHTML = `<form method="dialog"><h2 id="dlg-t">${t`Borrar tus datos`}</h2><p>${t`Se borrarán tu perfil, tu XP, tu rango, tus marcas y la conexión. No se puede deshacer. Tus entrenos y rutinas siguen en Hevy.`}</p><div class="acts"><button class="btn steel" id="wipe-yes">${t`Borrar todo`}</button><button class="btn flat" autofocus>${t`Cancelar`}</button></div></form>`; $('dlg').showModal(); }
  else if (b.id === 'wipe-yes') exit('borrar', t`Tus datos se han borrado.`);
});
document.addEventListener('pointermove', e => {
  const c = e.target.closest?.('.chart');
  if (!c) { document.querySelectorAll('.cross').forEach(g => g.setAttribute('visibility', 'hidden')); document.querySelectorAll('.tip.on').forEach(t => t.classList.remove('on')); return; }
  const box = c.getBoundingClientRect(), f = (e.clientX - box.left) / box.width, p = JSON.parse(c.dataset.pts).reduce((a, b) => Math.abs(b[0] - f) < Math.abs(a[0] - f) ? b : a), g = c.querySelector('.cross'), t = c.querySelector('.tip'), [l, o] = g.children, X = p[0] * c.querySelector('svg').viewBox.baseVal.width;
  g.setAttribute('visibility', 'visible'); l.setAttribute('x1', X); l.setAttribute('x2', X); o.setAttribute('cx', X); o.setAttribute('cy', p[1]);
  t.innerHTML = `<b>${esc(p[2])}</b>${esc(p[3])}`; t.classList.add('on'); const w = t.offsetWidth; t.style.transform = `translateX(${Math.min(box.width - w, Math.max(0, p[0] * box.width - w / 2))}px)`;
});

// Pantalla de error: qué ha pasado, que no se ha tocado nada y cómo seguir.
function broken(e) {
  const v = $('vista'); v.className = 'enter'; document.title = 'REP PILOT';
  v.innerHTML = `<section class="fail" role="alert"><p class="code" aria-hidden="true">!</p><h1>${t`No hemos podido cargar REP PILOT`}</h1><p class="lead">${esc(tr(e?.message || 'Algo ha fallado.'))}</p><p class="lead mute">${t`Tus datos y tus rutinas están a salvo: no se ha cambiado nada.`}</p><div class="acts"><button class="btn go" id="retry">${t`Reintentar`}</button>${DEMO ? '' : `<a class="btn steel" href="/demo">${t`Probar la demo`}</a>`}</div></section>`;
  $('retry').onclick = () => location.reload();
}
// Si la propia web falla antes de dibujar nada, se explica en vez de dejar la carga girando.
const early = () => { if (document.querySelector('#vista > .wait')) broken({ message: 'Algo ha fallado.' }); };
addEventListener('error', e => { if (!e.target?.tagName) early(); }); addEventListener('unhandledrejection', early);
document.querySelector('.wait .say').textContent = t`Cargando tu entreno…`;
document.querySelector('.wait .late').innerHTML = t`Está tardando más de lo normal. Puede ser tu conexión o Hevy. <a href="">Recarga la página</a>.`;
frame();
(async () => {
  try {
    D = await (DEMO ? sandbox('idioma') : api('estado')); if (D.me.ready && invite && !D.league) history.replaceState(null, '', '#liga'); born = performance.now(); draw('load');
    // Al abrir trae lo nuevo. Si nada ha cambiado no redibuja, y si ha cambiado espera a que acabe la entrada.
    if (!DEMO && D.me.ready) {
      const key = d => JSON.stringify({ ...d, me: { ...d.me, synced: 0 }, rank: { ...d.rank, seen: 0 } }), fresh = await api('sincronizar', {}), seen = D?.rank.seen;
      if (D && key(fresh) !== key(D)) { await pause(Math.max(0, 1300 - (performance.now() - born))); if (D && !document.querySelector('dialog[open]') && !['INPUT', 'SELECT'].includes(document.activeElement.tagName)) { D = fresh; D.rank.seen = Math.max(seen, D.rank.seen); draw(); } }
    }
  } catch (e) { if (e.status === 401) { const had = !!D; D = null; draw('load'); if (had) say(tr(e.message)); } else if (!D) broken(e); else say(tr(e.message)); }
  if (problem) say(tr(ERRORS[problem] || ''));
})();
}
