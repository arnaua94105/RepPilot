const test = require('node:test'), a = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
require('../motor.js'); require('../rangos.js'); require('../idioma.js');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), { EN } = Idioma;

// Saca las claves de las plantillas marcadas (t`…` o m`…`), aunque tengan otras dentro.
function keys(src, tag) {
  const out = [], code = i => { // salta código hasta cerrar la llave
    for (let d = 1; ; i++) { const c = src[i]; if (c === '{') d++; else if (c === '}' && !--d) return i + 1; else if (c === "'" || c === '"') { const q = c; for (i++; src[i] !== q; i++) if (src[i] === '\\') i++; } else if (c === '`') i = tpl(i + 1)[1] - 1; }
  };
  const tpl = i => { let k = '', n = 0; for (;;) { if (src[i] === '`') return [k, i + 1]; if (src[i] === '\\') { k += src[i + 1]; i += 2; } else if (src[i] === '$' && src[i + 1] === '{') { k += `{${n++}}`; i = code(i + 2); } else k += src[i++]; } };
  for (const m of src.matchAll(new RegExp(`(?<![\\w$.])${tag}\``, 'g'))) out.push(tpl(m.index + tag.length + 1)[0]);
  return out;
}
const quoted = (src, re) => [...src.matchAll(re)].map(m => m[1]);

test('ingles: no falta ninguna frase', () => {
  const app = read('app.js'), want = [
    ...keys(app, 't'), ...keys(read('piloto.js'), 'm'), ...Object.values(Motor.LIFTS), ...Object.values(Rangos.LABEL), ...Rangos.RANKS.map(r => r.text),
    ...quoted(read('rangos.js'), /\btitle: '([^']+)'/g), ...quoted(read('rangos.js'), /\btext: '([^']+)'/g), ...quoted(read('piloto.js'), /\['(Añadir[^']+)'/g),
    ...quoted(read('servidor.js'), /fail\(\d+, '([^']+)'/g), ...quoted(read('servidor.js'), /error: '([^']+)'/g), ...quoted(read('hevy.js'), /new HevyError\('([^']+)'/g),
    ...quoted(app, /Error\('([^']+)'/g), ...quoted(app, /many\([^,]+, '([^']+)'/g), ...quoted(app, /many\([^,]+, '[^']+', '([^']+)'/g),
  ];
  a.ok(want.length > 250, 'el extractor encuentra las frases: ' + want.length);
  a.deepEqual([...new Set(want.filter(k => /\p{L}/u.test(k) && !Object.hasOwn(EN, k)))], []);
});
test('ingles: cada traduccion usa los mismos huecos y no quedan sobrantes', () => {
  const holes = s => [...new Set(s.match(/\{\d\}/g) || [])].sort().join(); for (const [k, v] of Object.entries(EN)) a.equal(holes(v), holes(k), k);
  const all = ['app.js', 'piloto.js', 'rangos.js', 'motor.js', 'servidor.js', 'hevy.js'].map(read).join('\n'), bits = k => k.split(/\{\d\}/).sort((x, y) => y.length - x.length)[0];
  a.deepEqual(Object.keys(EN).filter(k => !all.includes(bits(k))), []);
});
test('frases con huecos en los dos idiomas', () => {
  Idioma.set('es', false); a.equal(Idioma.tr({ k: 'Llegaste a {0} repeticiones en todas las series, pero casi al límite (RPE {1}). Repítelo una vez y después sube.', a: [10, 9.5] }).includes('RPE 9,5'), true); a.equal(Idioma.t`Serie ${2}`, 'Serie 2');
  Idioma.set('en', false); a.equal(Idioma.t`Serie ${2}`, 'Set 2'); a.equal(Idioma.tr('No existe.'), 'Not found.'); a.equal(Idioma.tr('algo sin traducir'), 'algo sin traducir'); Idioma.set('es', false);
});
