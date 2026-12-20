// Prepara la carpeta publico/ que sirve Netlify: solo los archivos de la web y las insignias, nunca el código del servidor.
const fs = require('node:fs'), path = require('node:path'), { FILES, page, headers, config } = require('./servidor.js');
const cfg = config(process.env, true), out = path.join(__dirname, 'publico'), put = (f, d) => { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.writeFileSync(path.join(out, f), d); };
fs.rmSync(out, { recursive: true, force: true });
for (const [p, f] of Object.entries(FILES)) put(p === '/' ? 'index.html' : f ? p.slice(1) + '.html' : p.slice(1), page(f || p.slice(1), cfg));
for (const r of Rangos.RANKS) for (const size of [128, 640]) put(`insignias/${r.id}-${size}.webp`, fs.readFileSync(path.join(__dirname, cfg.badges, `${r.id}-${size}.webp`)));
for (const f of new Set(Object.values(globalThis.FOTOS))) put('ejercicios/' + f, fs.readFileSync(path.join(__dirname, 'ejercicios', f)));
put('_redirects', '/unirse/*  /invitacion.html  200\n');
put('_headers', '/*\n' + Object.entries(headers('https://')).map(([k, v]) => `  ${k}: ${v}\n`).join('') + '/insignias/*\n  cache-control: public, max-age=86400\n/ejercicios/*\n  cache-control: public, max-age=86400\n');
if (!cfg.ready) console.log('Aún faltan datos de Hevy o el contacto: se publica solo con la demo.');
