// Cartel para compartir: 1080 × 1350, con la insignia sobre el suelo del gimnasio. Todo se dibuja en el navegador.
globalThis.Cartel = async function ({ rank, name, line, host }) {
  const W = 1080, H = 1350, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H;
  const img = new Image(); img.src = `insignias/${rank.id}-640.webp`;
  await Promise.all([img.decode(), document.fonts.load('800 expanded 90px Anybody'), document.fonts.load('600 40px Archivo')]);
  const glow = (color, alpha) => { const r = g.createRadialGradient(W / 2, 520, 60, W / 2, 520, 820); r.addColorStop(0, color + alpha); r.addColorStop(1, color + '00'); g.fillStyle = r; g.fillRect(0, 0, W, H); };
  g.fillStyle = '#080b0a'; g.fillRect(0, 0, W, H); glow(rank.color, '70');
  // Motas de caucho, siempre en el mismo sitio.
  let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 420; i++) {
    const x = r() * W, y = r() * H, q = 1 + r() ** 3 * 8, a = r() * 6.3, far = Math.hypot(x - W / 2, y - 520) / 900;
    g.globalAlpha = Math.max(0, (1 - far) * (.2 + r() * .6)); g.fillStyle = i % 3 ? rank.color : '#fff'; g.beginPath();
    for (let k = 0; k < 5; k++) { const t = a + k * 1.257, d = q * (.6 + r() * .6); g[k ? 'lineTo' : 'moveTo'](x + Math.cos(t) * d, y + Math.sin(t) * d); }
    g.fill();
  }
  g.globalAlpha = 1; g.save(); g.shadowColor = '#000'; g.shadowBlur = 70; g.shadowOffsetY = 34; g.drawImage(img, W / 2 - 370, 130, 740, 740); g.restore();
  g.textAlign = 'center'; g.fillStyle = '#f5f7f6';
  // El nombre ocupa el ancho disponible, sin pasarse.
  const big = t => { let z = 108; do g.font = `800 expanded ${z}px Anybody, "Arial Black", sans-serif`; while (g.measureText(t).width > W - 130 && --z > 40); };
  big(name); g.fillText(name, W / 2, 1030);
  g.font = '600 44px Archivo, sans-serif'; g.fillStyle = '#c2ccc7'; g.fillText(line, W / 2, 1108);
  g.font = '900 expanded 38px Anybody, "Arial Black", sans-serif'; g.fillStyle = '#f5f7f6'; g.fillText('REP PILOT', W / 2, 1238);
  g.font = '500 30px Archivo, sans-serif'; g.fillStyle = '#8a9690'; g.fillText(host, W / 2, 1284);
  return c;
};
