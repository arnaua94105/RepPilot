// Movimiento: solo transform y opacity, interrumpible y con respeto a «reducir movimiento».
{
const calm = matchMedia('(prefers-reduced-motion: reduce)'), fine = matchMedia('(hover: hover) and (pointer: fine)');
const OUT = 'cubic-bezier(.23,1,.32,1)', MOVE = 'cubic-bezier(.6,0,.1,1)';
const all = (s, r = document) => [...r.querySelectorAll(s)], chosen = g => g.querySelector('[aria-pressed=true],[aria-current]');

// Guarda dónde estaba cada selector activo y la insignia, para que viajen a su sitio nuevo tras redibujar.
function snap() {
  const m = new Map();
  for (const g of all('[data-glide]')) { const b = chosen(g); if (b) m.set(g.dataset.glide, b.getBoundingClientRect()); }
  for (const f of all('[data-fly]')) m.set('fly', f.getBoundingClientRect());
  return m;
}
const from = (a, b) => ({ transformOrigin: '0 0', transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})` });
function play(m) {
  if (calm.matches) return;
  for (const g of all('[data-glide]')) {
    const b = chosen(g), a = m.get(g.dataset.glide); if (!b || !a?.width) continue; const r = b.getBoundingClientRect();
    if (Math.abs(a.left - r.left) + Math.abs(a.top - r.top) > 1) b.animate([from(a, r), { transformOrigin: '0 0', transform: 'none' }], { duration: 340, easing: OUT, pseudoElement: '::before' });
  }
  const f = document.querySelector('[data-fly]'), a = m.get('fly'); if (!f || !a?.width || a.bottom < 0 || a.top > innerHeight) return;
  const r = f.getBoundingClientRect(); if (Math.abs(a.left - r.left) + Math.abs(a.width - r.width) > 2 && r.top < innerHeight) f.animate([from(a, r), { transformOrigin: '0 0', transform: 'none' }], { duration: 460, easing: OUT });
}
// Las barras y los discos se cargan al entrar en pantalla, una vez. Si solo se redibuja, aparecen ya cargados.
let eye = null;
function see(root, fresh) {
  eye?.disconnect(); const list = all('[data-see]', root);
  if (!fresh || calm.matches) return list.forEach(e => e.classList.add('seen'));
  eye = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { e.target.classList.add('seen'); eye.unobserve(e.target); } }, { threshold: .25 });
  list.forEach(e => eye.observe(e));
}
function count(el, fmt) {
  const end = +el.dataset.count; if (calm.matches || !end) return; const t0 = performance.now();
  const tick = t => { if (!el.isConnected) return; const p = Math.min(1, (t - t0) / 900); el.textContent = fmt(Math.round(end * (1 - (1 - p) ** 4))); if (p < 1) requestAnimationFrame(tick); };
  el.textContent = fmt(0); requestAnimationFrame(tick);
}
// La insignia se inclina hacia el puntero con algo de inercia, y la luz la sigue.
let stop = null;
function tilt(zone, coin) {
  stop?.(); stop = null; if (!zone || !coin || calm.matches || !fine.matches) return;
  const img = coin.querySelector('.metal'), glint = coin.querySelector('.glint'); let x = 0, y = 0, tx = 0, ty = 0, raf = 0;
  const step = () => { x += (tx - x) * .12; y += (ty - y) * .12; img.style.transform = `perspective(900px) rotateX(${(-y * 13).toFixed(2)}deg) rotateY(${(x * 17).toFixed(2)}deg)`; glint.style.transform = `translate(${(x * 34).toFixed(1)}%,${(y * 34).toFixed(1)}%)`; raf = Math.abs(tx - x) + Math.abs(ty - y) > .002 && img.isConnected ? requestAnimationFrame(step) : 0; };
  const go = () => { raf ||= requestAnimationFrame(step); };
  const move = e => { const r = coin.getBoundingClientRect(); tx = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / (innerWidth / 2))); ty = Math.max(-1, Math.min(1, (e.clientY - r.top - r.height / 2) / (innerHeight / 2))); glint.style.opacity = 1; go(); };
  const leave = () => { tx = ty = 0; glint.style.opacity = 0; go(); };
  zone.addEventListener('pointermove', move); zone.addEventListener('pointerleave', leave);
  stop = () => { cancelAnimationFrame(raf); zone.removeEventListener('pointermove', move); zone.removeEventListener('pointerleave', leave); };
}
// Motas del suelo que saltan cuando cae la insignia.
function burst(host, delay) {
  if (calm.matches) return;
  for (let i = 0; i < 38; i++) {
    const s = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 150 + Math.random() * 260, x = Math.cos(a) * d, y = Math.sin(a) * d * .7, z = 4 + Math.random() * 9;
    s.className = 'fleck'; s.style.cssText = `width:${z}px;height:${z * (.5 + Math.random() * .5)}px`; host.append(s);
    s.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 0 }, { opacity: 1, offset: .06 }, { transform: `translate(${x}px,${y - 60}px) rotate(${Math.random() * 400}deg)`, opacity: 1, offset: .55, easing: 'cubic-bezier(.4,0,.9,.6)' }, { transform: `translate(${x * 1.15}px,${y + 90}px) rotate(${Math.random() * 700}deg)`, opacity: 0 }], { duration: 900 + Math.random() * 500, delay, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'both' }).onfinish = () => s.remove();
  }
}
globalThis.Mov = { calm, OUT, MOVE, all, snap, play, see, count, tilt, burst, from };
}
