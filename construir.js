// Prepara la carpeta publico/ que sirve Netlify: solo los archivos de la web y las insignias, nunca el código del servidor.
const fs = require('node:fs'), path = require('node:path'), { FILES, page, headers, config } = require('./servidor.js');
const cfg = config(process.env, true), out = path.join(__dirname, 'publico'), put = (f, d) => { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.writeFileSync(path.join(out, f), d); };
fs.rmSync(out, { recursive: true, force: true });
for (const [p, f] of Object.entries(FILES)) put(p === '/' ? 'index.html' : f ? p.slice(1) + '.html' : p.slice(1), page(f || p.slice(1), cfg));
for (const r of Rangos.RANKS) for (const size of [128, 640]) put(`insignias/${r.id}-${size}.webp`, fs.readFileSync(path.join(__dirname, cfg.badges, `${r.id}-${size}.webp`)));
for (const f of globalThis.FOTOS.files) put('ejercicios/' + f, fs.readFileSync(path.join(__dirname, 'ejercicios', f)));
// Velocidad: el código de la app va en un solo archivo y el CSS con su huella en el nombre. Así el navegador los guarda un año
// y solo los vuelve a pedir cuando cambian. Los originales se quedan por si alguna página antigua aún los pide.
const hash = d => require('node:crypto').createHash('sha256').update(d).digest('hex').slice(0, 10), app = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
const scripts = [...app.matchAll(/<script src="\/([^"]+)"><\/script>/g)].map(m => m[1]), tags = scripts.map(s => `<script src="/${s}"></script>`).join('');
const js = scripts.map(s => fs.readFileSync(path.join(out, s), 'utf8')).join('\n;\n'), jsName = `v/app.${hash(js)}.js`, css = fs.readFileSync(path.join(out, 'estilo.css')), cssName = `v/estilo.${hash(css)}.css`;
put(jsName, js); put(cssName, css);
for (const f of fs.readdirSync(out).filter(f => f.endsWith('.html'))) put(f, fs.readFileSync(path.join(out, f), 'utf8').replaceAll('href="/estilo.css"', `href="/${cssName}"`).replace(tags, `<script src="/${jsName}"></script>`));
put('_redirects', '/unirse/*  /invitacion.html  200\n');
put('_headers', '/*\n' + Object.entries(headers('https://')).map(([k, v]) => `  ${k}: ${v}\n`).join('') + '/insignias/*\n  cache-control: public, max-age=86400\n/ejercicios/*\n  cache-control: public, max-age=2592000\n/v/*\n  cache-control: public, max-age=31536000, immutable\n/fuentes/*\n  cache-control: public, max-age=31536000, immutable\n');
if (!cfg.ready) console.log('Aún faltan datos de Hevy o el contacto: se publica solo con la demo.');
