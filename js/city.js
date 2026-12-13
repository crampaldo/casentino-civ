// City View: real building footprints on real terrain, drawn as a turnable model.
'use strict';
const CityView = (() => {
  const box = $('#cityview'), cv = $('#city-canvas'), g = cv.getContext('2d');
  const GROUND = [[74, 122, 66], [120, 142, 80], [158, 180, 100], [204, 184, 98], [186, 172, 146], [80, 150, 190]];
  const WALL = [[236, 219, 190], [240, 230, 208], [190, 196, 200], [226, 200, 160]], ROOF = [[181, 88, 58], [160, 70, 48], [128, 138, 146], [196, 120, 60]];
  const Z = 1.500; let c, d, rot, k, W, H, zmin, dirty = false, open = false, hover = null, polys = [];
  const rgb = (a, f) => `rgb(${a.map(v => clamp(Math.round(v * f), 0, 255)).join()})`;
  function ground(x, y) { const n = d.n, s = 2 * d.r / (n - 1), a = clamp((x + d.r) / s, 0, n - 1.001), b = clamp((y + d.r) / s, 0, n - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, z = d.z; return z[j * n + i] * (1 - u) * (1 - v) + z[j * n + i + 1] * u * (1 - v) + z[(j + 1) * n + i] * (1 - u) * v + z[(j + 1) * n + i + 1] * u * v; }
  function draw() {
    dirty = false; const dpr = Math.min(devicePixelRatio || 1, 2), r = cv.getBoundingClientRect(); W = r.width; H = r.height; if (cv.width !== (W * dpr | 0)) { cv.width = W * dpr; cv.height = H * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#1b2b33'); sky.addColorStop(1, '#0e1619'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const cs = Math.cos(rot), sn = Math.sin(rot), K = k * Math.min(W / 1500, H / 1050), q = (x, y, z) => [W / 2 + (x * cs - y * sn) * K, H * .56 + ((x * sn + y * cs) * .52 - (z - zmin) * Z * .85) * K + (d.mid - zmin) * .6 * K], dep = (x, y) => x * sn + y * cs;
    const n = d.n, s = 2 * d.r / (n - 1), V = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) V.push([-d.r + s * i, -d.r + s * j, d.z[j * n + i]]);
    const items = []; const sun = [-.5, -.6];
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = V[j * n + i], b = V[j * n + i + 1], e = V[(j + 1) * n + i + 1], f = V[(j + 1) * n + i]; const gx = (b[2] - a[2]) / s, gy = (f[2] - a[2]) / s; items.push([dep(a[0] + s / 2, a[1] + s / 2) - s, 0, [a, b, e, f], clamp(1 - (gx * sun[0] + gy * sun[1]) * -1.400, .6, 1.350), d.g[j * (n - 1) + i], i * 7 + j * 13]); }
    items.sort((a, b) => a[0] - b[0]);
    for (const [, , p, sh, t] of items) { g.beginPath(); p.forEach((v, i) => { const u = q(...v); i ? g.lineTo(...u) : g.moveTo(...u); }); g.closePath(); const col = rgb(GROUND[t], sh); g.fillStyle = col; g.fill(); g.strokeStyle = col; g.lineWidth = .8; g.stroke(); }
    // model edge
    const edge = [[0, 0, 1, 0], [n - 1, 0, 0, 1], [0, n - 1, 1, 0], [0, 0, 0, 1]];
    for (const [i0, j0, di, dj] of edge) { const mid = dep(-d.r + s * (i0 + di * (n - 1) / 2), -d.r + s * (j0 + dj * (n - 1) / 2)); if (mid < 0) continue; g.beginPath(); for (let t = 0; t < n; t++) { const v = V[(j0 + dj * t) * n + i0 + di * t]; g.lineTo(...q(...v)); } for (let t = n - 1; t >= 0; t -= n - 1) { const v = V[(j0 + dj * t) * n + i0 + di * t]; g.lineTo(...q(v[0], v[1], zmin - 35)); } g.closePath(); g.fillStyle = mid > d.r * .75 ? '#6d5238' : '#58412c'; g.fill(); }
    g.lineCap = g.lineJoin = 'round';
    const LW = [7, 5, 3, 3, 3, 16], LC = ['#e9dcbc', '#dccfae', '#cfc2a2', '#2a2f33', '#5aa8d2', '#58b0e0'];
    for (const t of [4, 5, 2, 1, 0, 3]) { g.strokeStyle = LC[t]; g.lineWidth = Math.max(.7, LW[t] * K); g.beginPath(); for (const [kk, p] of d.l) if (kk === t) for (let i = 0; i < p.length; i += 2) { const u = q(p[i], p[i + 1], ground(p[i], p[i + 1]) + .5); i ? g.lineTo(...u) : g.moveTo(...u); } g.stroke(); }
    // buildings, back to front
    polys = []; const bs = d.b.map(b => { let x = 0, y = 0; for (let i = 0; i < b[3].length; i += 2) { x += b[3][i]; y += b[3][i + 1]; } return [dep(x / b[3].length * 2, y / b[3].length * 2), b]; }).sort((a, b) => a[0] - b[0]);
    for (const [, b] of bs) {
      const [t, h, z, p] = b, m = p.length / 2, lo = [], hi = []; let area = 0;
      for (let i = 0; i < m; i++) { const x = p[2 * i], y = p[2 * i + 1], j = (i + 1) % m; area += x * p[2 * j + 1] - p[2 * j] * y; lo.push(q(x, y, z - 4)); hi.push(q(x, y, z + h)); }
      const sg = area > 0 ? 1 : -1, hot = hover === b;
      for (let i = 0; i < m; i++) { const j = (i + 1) % m, ex = p[2 * j] - p[2 * i], ey = p[2 * j + 1] - p[2 * i + 1], L = Math.hypot(ex, ey) || 1, nx = sg * ey / L, ny = -sg * ex / L; if (nx * sn + ny * cs <= 0) continue; g.beginPath(); g.moveTo(...lo[i]); g.lineTo(...lo[j]); g.lineTo(...hi[j]); g.lineTo(...hi[i]); g.closePath(); g.fillStyle = rgb(WALL[t], .72 + .25 * (nx * sun[0] + ny * sun[1])); g.fill(); }
      g.beginPath(); hi.forEach((u, i) => i ? g.lineTo(...u) : g.moveTo(...u)); g.closePath(); g.fillStyle = hot ? '#ffd48a' : rgb(ROOF[t], 1.05); g.fill(); g.strokeStyle = 'rgba(40,20,10,.35)'; g.lineWidth = .6; g.stroke(); polys.push([hi, b]);
    }
    g.font = '600 13px "Palatino Linotype",Palatino,Georgia,serif'; g.textAlign = 'center'; const seen = [];
    for (const [hi, b] of polys.slice().reverse()) if (b[4] && (b[0] || hover === b)) { const x = sum(hi, u => u[0]) / hi.length, y = Math.min(...hi.map(u => u[1])) - 8, w = g.measureText(b[4]).width / 2 + 4; if (seen.some(s => s[3] === b[4] || Math.abs(s[0] - x) < s[2] + w && Math.abs(s[1] - y) < 17) && hover !== b) continue; seen.push([x, y, w, b[4]]); g.lineWidth = 3.500; g.strokeStyle = 'rgba(14,20,22,.8)'; g.strokeText(b[4], x, y); g.fillStyle = '#fff2d2'; g.fillText(b[4], x, y); }
    g.textAlign = 'left';
  }
  const loop = () => { if (!open) return; if (dirty) draw(); requestAnimationFrame(loop); };
  function show(i) {
    c = CITIES[i]; d = CAS.cities[i]; zmin = Math.min(...d.z); d.mid = ground(0, 0); rot = -.5; k = 1; hover = null; box.hidden = false; open = true; dirty = true;
    const named = d.b.filter(b => b[0] === 1).length, levels = Math.max(...d.z) - zmin;
    $('#city-title').textContent = c.seat; $('#city-sub').textContent = c.seat === c.n ? '' : `Seat of the comune of ${c.n}`;
    $('#city-facts').innerHTML = `<span>${nf(d.b.length)} buildings mapped</span><span>${named} churches and chapels</span><span>Town hall at ${c.lv} m</span><span>${levels} m between lowest and highest ground</span>`;
    const i0 = CITIES.indexOf(c); $('#city-prev').onclick = () => show((i0 + 11) % 12); $('#city-next').onclick = () => show((i0 + 1) % 12); $('#city-close').focus(); loop();
  }
  function hide() { open = false; box.hidden = true; }
  let p = null; cv.addEventListener('pointerdown', e => { p = [e.clientX, rot]; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointerup', () => { p = null; });
  cv.addEventListener('pointermove', e => {
    if (p) { rot = p[1] - (e.clientX - p[0]) * .006; dirty = true; return; }
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let h = null;
    for (let i = polys.length - 1; i >= 0 && !h; i--) { const a = polys[i][0]; let ins = false; for (let m = 0, n = a.length - 1; m < a.length; n = m++) if ((a[m][1] > y) !== (a[n][1] > y) && x < (a[n][0] - a[m][0]) * (y - a[m][1]) / (a[n][1] - a[m][1]) + a[m][0]) ins = !ins; if (ins) h = polys[i][1]; }
    if (h !== hover) { hover = h; dirty = true; }
  });
  cv.addEventListener('wheel', e => { e.preventDefault(); k = clamp(k * Math.exp(-e.deltaY * .0015), .7, 5); dirty = true; }, { passive: false });
  addEventListener('resize', () => { dirty = true; });
  const turn = (a, b = 1) => { rot += a; k = clamp(k * b, .7, 5); dirty = true; };
  return { show, hide, turn, get open() { return open; }, draw };
})();
