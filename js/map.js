// The hex map: camera, drawing, picking. World units are metres, x right, y down.
'use strict';
const View = (() => {
  const cv = $('#map'), g = cv.getContext('2d'), mini = $('#minimap'), mg = mini.getContext('2d');
  const st = { x: 0, y: 0, k: .02, lens: null, sel: null, hover: -1, hot: null, year: 2026, layers: { res: true, rivers: true, roads: true, names: true, park: true, trees: true }, pad: [0, 0] };
  let W = 0, H = 0, dpr = 1, dirty = true, onHover = () => { }, onPick = () => { }, onMove = () => { };
  const N = M.com.length, cx = new Float32Array(N), cy = new Float32Array(N);
  for (let i = 0; i < N; i++) { const r = i / M.cols | 0; cx[i] = (i % M.cols + .5 * (r & 1)) * M.w; cy[i] = r * M.dy; }
  const COR = [0, 1, 2, 3, 4, 5].map(a => [Math.sin(a * Math.PI / 3) * M.s * 1.012, -Math.cos(a * Math.PI / 3) * M.s * 1.012]);
  const path = (c, close) => { const p = new Path2D(); for (let i = 0; i < c.length; i += 2) i ? p.lineTo(c[i], c[i + 1]) : p.moveTo(c[0], c[1]); if (close) p.closePath(); return p; };
  const multi = (rs, close) => { const p = new Path2D(); rs.forEach(r => p.addPath(path(r, close))); return p; };
  const P = {
    riv: [0, 1, 2].map(k => multi(M.rivers.filter(r => +r[0][0] === k).map(r => r[1]))), road: [0, 1, 2, 3, 4].map(k => multi(M.roads.filter(r => r[0] === k).map(r => r[1]))),
    water: multi(M.water, 1), park: multi(M.park, 1), res: multi(M.reserves, 1), border: M.borders.map(b => multi(b[1], 1)), out: multi(M.outline, 1),
  };
  P.borders = new Path2D(); P.border.forEach(p => P.borders.addPath(p));
  const iconP = Object.fromEntries(Object.entries(ICON).map(([k, d]) => [k, new Path2D(d)]));
  const relief = new Image(); relief.onload = () => { dirty = true; }; relief.src = CAS.relief;

  // fill colours: terrain with a small steady variation so the land does not look flat
  const tint = (h, d) => `rgb(${hx(h).map(v => clamp(Math.round(v + d), 0, 255)).join()})`;
  const rnd = i => { const s = Math.sin(i * 127.1) * 43758.5453; return s - Math.floor(s); };
  const base = Array.from({ length: N }, (_, i) => M.com[i] < 0 ? null : tint(TERRAIN[M.t[i]][1], [-9, 0, 9][rnd(i) * 3 | 0]));

  // tile decoration sprites
  const SP = 96, sprite = f => [0, 1, 2].map(v => { const c = document.createElement('canvas'); c.width = c.height = SP; const x = c.getContext('2d'); x.translate(SP / 2, SP / 2); f(x, v); return c; });
  const spots = v => [...Array(15)].map((_, i) => { const a = i * 2.4 + v * 1.3, r = 8 + 31 * Math.sqrt((i + .5) / 15); return [Math.cos(a) * r, Math.sin(a) * r * .86]; }).sort((a, b) => a[1] - b[1]);
  const round = (x, px, py, r, a, b) => { x.fillStyle = 'rgba(10,25,12,.35)'; x.beginPath(); x.ellipse(px + 2, py + 3, r, r * .6, 0, 0, 7); x.fill(); x.fillStyle = a; x.beginPath(); x.arc(px, py - 2, r, 0, 7); x.fill(); x.fillStyle = b; x.beginPath(); x.arc(px - r * .3, py - 2 - r * .3, r * .5, 0, 7); x.fill(); };
  const cone = (x, px, py, r, a, b) => { x.fillStyle = 'rgba(8,20,14,.4)'; x.beginPath(); x.ellipse(px + 2, py + 3, r * .8, r * .4, 0, 0, 7); x.fill(); x.fillStyle = a; x.beginPath(); x.moveTo(px, py - r * 2.1); x.lineTo(px + r * .85, py + 2); x.lineTo(px - r * .85, py + 2); x.fill(); x.fillStyle = b; x.beginPath(); x.moveTo(px, py - r * 2.1); x.lineTo(px, py + 2); x.lineTo(px - r * .85, py + 2); x.fill(); };
  const SPR = {
    3: sprite((x, v) => spots(v).forEach(([a, b], i) => round(x, a, b, 6.5 + i % 3, '#3f7333', '#6ba04f'))),
    4: sprite((x, v) => spots(v).forEach(([a, b], i) => i % 3 ? cone(x, a, b, 7, '#1f4a38', '#377058') : round(x, a, b, 7, '#3b6e3e', '#5e9454'))),
    7: sprite((x, v) => spots(v).filter((_, i) => i % 3 === v % 3).forEach(([a, b]) => round(x, a, b, 6, '#4f8039', '#79a654'))),
    1: sprite((x, v) => { x.rotate(v * 1.05); x.strokeStyle = 'rgba(110,84,20,.38)'; x.lineWidth = 2; for (let i = -28; i <= 28; i += 8) { const w = 34 - Math.abs(i) * .4; x.beginPath(); x.moveTo(-w, i); x.lineTo(w, i); x.stroke(); } }),
    0: sprite((x, v) => spots(v).forEach(([a, b], i) => { if (i % 4 === 3) return; const s = 8 + i % 3; x.fillStyle = 'rgba(40,25,15,.35)'; x.fillRect(a + 2, b + 2, s + 2, s * .8); x.fillStyle = '#ead9bd'; x.fillRect(a, b - s * .3, s + 2, s * .9); x.fillStyle = i % 2 ? '#b5573a' : '#a2492f'; x.beginPath(); x.moveTo(a - 1.500, b - s * .25); x.lineTo(a + s / 2 + 1, b - s); x.lineTo(a + s + 3.500, b - s * .25); x.fill(); })),
  };

  const tx = x => (x - st.x) * st.k + W / 2 + st.pad[0] / 2, ty = y => (y - st.y) * st.k + H / 2 + st.pad[1] / 2;
  const ux = p => (p - W / 2 - st.pad[0] / 2) / st.k + st.x, uy = p => (p - H / 2 - st.pad[1] / 2) / st.k + st.y;
  function pick(px, py) {
    const X = ux(px), Y = uy(py); let best = -1, bd = M.s * M.s;
    const r0 = Math.round(Y / M.dy);
    for (let r = r0 - 1; r <= r0 + 1; r++) { if (r < 0 || r >= M.rows) continue; const c0 = Math.round(X / M.w - .5 * (r & 1)); for (let c = c0 - 1; c <= c0 + 1; c++) if (c >= 0 && c < M.cols) { const i = r * M.cols + c, d = (cx[i] - X) ** 2 + (cy[i] - Y) ** 2; if (d < bd) { bd = d; best = i; } } }
    return best;
  }
  const hexTo = (p, i) => { for (let j = 0; j < 6; j++) j ? p.lineTo(cx[i] + COR[j][0], cy[i] + COR[j][1]) : p.moveTo(cx[i] + COR[0][0], cy[i] + COR[0][1]); p.closePath(); };
  function lensColor(l, i) { const c = M.com[i]; return l.level === 'com' ? l.color(CITIES[c][l.key]) : l.level === 'hex' ? l.color(M[l.key][i]) : '#2a353b'; }

  function popAt(c, y) { const h = c.hist; if (y <= h[0][0]) return h[0][1]; for (let i = 1; i < h.length; i++) if (y <= h[i][0]) { const [a, p] = h[i - 1], [b, q] = h[i]; return Math.round(p + (q - p) * (y - a) / (b - a)); } return h[h.length - 1][1]; }

  // labels keep clear of each other: first come, first served
  let taken = [];
  const free = (x, y, w, h) => { for (const t of taken) if (x < t[0] + t[2] && x + w > t[0] && y < t[1] + t[3] && y + h > t[1]) return false; taken.push([x, y, w, h]); return true; };
  function badge(x, y, r, k, col, gold) {
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = gold ? 2 : 1.200; g.strokeStyle = gold ? '#f4cf7a' : 'rgba(255,244,220,.75)'; g.stroke();
    const s = r * 1.3 / 24; g.save(); g.translate(x - 12 * s, y - 12 * s); g.scale(s, s); g.lineWidth = 2; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff8e6'; g.stroke(iconP[k]); g.restore();
  }
  const SERIF = '"Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif';

  // The land is drawn once to a larger off-screen layer, then moved and scaled while the camera is in motion.
  const layer = document.createElement('canvas'), lg = layer.getContext('2d'); let cache = null, settle = 0;
  function land() {
    const l = st.lens && lensBy[st.lens], key = [st.lens, JSON.stringify(st.layers), st.sel, W, H, st.pad.join(), relief.complete].join(), q = cache && st.k / cache.k, mx = W * .2 + Math.abs(st.pad[0]) / 2, my = H * .2 + Math.abs(st.pad[1]) / 2;
    const covered = cache && Math.abs(cache.x - st.x) * st.k + W / 2 + Math.abs(st.pad[0]) / 2 <= (W / 2 + mx) * q + 1 && Math.abs(cache.y - st.y) * st.k + H / 2 + Math.abs(st.pad[1]) / 2 <= (H / 2 + my) * q + 1;
    const moving = performance.now() - moved_ < 140;
    if (!cache || cache.key !== key || !covered || q > 2 || (q !== 1 && !moving)) { layer.width = (W + 2 * mx) * dpr; layer.height = (H + 2 * my) * dpr; paint(lg, l, W + 2 * mx, H + 2 * my); cache = { key, x: st.x, y: st.y, k: st.k }; }
    else if (q !== 1) { clearTimeout(settle); settle = setTimeout(() => { dirty = true; }, 160); }
    const r = st.k / cache.k, w = (W + 2 * mx) * r, h = (H + 2 * my) * r;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#10191d'; g.fillRect(0, 0, W, H);
    g.drawImage(layer, tx(cache.x) - w / 2, ty(cache.y) - h / 2, w, h);
  }
  function paint(g, l, W, H) {
    const k = st.k, km = k * 1000, tx = x => (x - st.x) * k + W / 2, ty = y => (y - st.y) * k + H / 2, ux = p => (p - W / 2) / k + st.x, uy = p => (p - H / 2) / k + st.y;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#10191d'; g.fillRect(0, 0, W, H);
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx(0), dpr * ty(0));
    const x0 = ux(0) - 600, x1 = ux(W) + 600, y0 = uy(0) - 600, y1 = uy(H) + 600, vis = [], by = new Map();
    for (let i = 0; i < N; i++) if (cx[i] > x0 && cx[i] < x1 && cy[i] > y0 && cy[i] < y1 && M.com[i] >= 0) { vis.push(i); const c = (l && lensColor(l, i)) || (l ? '#3a474c' : base[i]); let p = by.get(c); if (!p) by.set(c, p = new Path2D()); hexTo(p, i); }
    // land beyond the Casentino is fog of war: relief only
    g.fillStyle = '#2a363b'; g.fillRect(M.relief.x, M.relief.y, M.relief.w, M.relief.h);
    for (const [c, p] of by) { g.fillStyle = c; g.fill(p); }
    if (relief.complete) { g.globalCompositeOperation = 'overlay'; g.globalAlpha = l ? .55 : 1; g.drawImage(relief, M.relief.x, M.relief.y, M.relief.w, M.relief.h); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    const rl = M.relief, F = 4200; for (const [a, b, c, d, x, y, w, h] of [[rl.x, 0, rl.x + F, 0, rl.x, rl.y, F, rl.h], [rl.x + rl.w, 0, rl.x + rl.w - F, 0, rl.x + rl.w - F, rl.y, F, rl.h], [0, rl.y, 0, rl.y + F, rl.x, rl.y, rl.w, F], [0, rl.y + rl.h, 0, rl.y + rl.h - F, rl.x, rl.y + rl.h - F, rl.w, F]]) { const z = g.createLinearGradient(a, b, c, d); z.addColorStop(0, '#10191d'); z.addColorStop(1, '#10191d00'); g.fillStyle = z; g.fillRect(x - 50, y - 50, w + 100, h + 100); }
    const hexpx = M.w * k;
    if (hexpx > 11) { const p = new Path2D(); vis.forEach(i => hexTo(p, i)); g.strokeStyle = `rgba(20,30,20,${clamp((hexpx - 11) / 60, 0, .3)})`; g.lineWidth = 1 / k; g.stroke(p); }
    if (!l && st.layers.trees && hexpx > 17) { g.globalAlpha = clamp((hexpx - 17) / 10, 0, 1); const s = M.w * 1.02; for (const i of vis) { const q = SPR[M.t[i]]; if (q) g.drawImage(q[rnd(i + 7) * 3 | 0], cx[i] - s / 2, cy[i] - s / 2, s, s); } g.globalAlpha = 1; }
    g.lineCap = g.lineJoin = 'round';
    const line = (p, c, w, dash) => { g.strokeStyle = c; g.lineWidth = w / k; g.setLineDash((dash || []).map(d => d / k)); g.stroke(p); g.setLineDash([]); };
    g.fillStyle = '#4a9ac6'; g.fill(P.water);
    if (st.layers.park) { if (!l) { g.fillStyle = 'rgba(120,220,140,.09)'; g.fill(P.park); } line(P.park, 'rgba(150,230,150,.8)', 1.5, [7, 5]); if (km > 30) line(P.res, 'rgba(150,230,150,.55)', 1, [4, 4]); }
    if (st.layers.rivers) { const a = l ? .55 : 1; g.globalAlpha = a; if (km > 24) line(P.riv[2], '#5aa8d2', clamp(km / 50, .5, 2)); line(P.riv[1], '#1f4f6d', clamp(km / 14, 1.400, 5)); line(P.riv[1], '#5fb0dc', clamp(km / 20, .9, 3.5)); line(P.riv[0], '#1b4a68', clamp(km / 6, 3.400, 11)); line(P.riv[0], '#58b0e0', clamp(km / 8, 2.200, 8)); g.globalAlpha = 1; }
    if (st.layers.roads) {
      g.globalAlpha = l ? .5 : .95; if (km > 45) line(P.road[3], 'rgba(240,225,190,.55)', clamp(km / 70, .6, 2)); if (km > 22) line(P.road[2], 'rgba(245,230,195,.75)', clamp(km / 45, .7, 3));
      for (const [i, w] of [[1, 24], [0, 18]]) { line(P.road[i], '#5b3d22', clamp(km / w * 1.600, 1.500, 8)); line(P.road[i], '#f0d9a0', clamp(km / w, .9, 5)); }
      line(P.road[4], '#22282c', clamp(km / 18, 1.500, 4)); line(P.road[4], '#e8e2d2', clamp(km / 30, .7, 2), [4, 4]); g.globalAlpha = 1;
    }
    line(P.borders, 'rgba(25,15,8,.55)', 2.600); line(P.borders, 'rgba(255,236,196,.75)', 1, [5, 4]);
    line(P.out, '#2a1a0a', 5); line(P.out, '#e2702b', 2.800);
    if (st.sel != null) { line(P.border[st.sel], '#fff3cf', 4); line(P.border[st.sel], '#e2702b', 2); }
  }
  const line_ = (p, c, w) => { g.strokeStyle = c; g.lineWidth = w / st.k; g.stroke(p); };
  function draw() {
    dirty = false; taken = []; hits = [];
    const t = performance.now(), k = st.k, km = k * 1000, l = st.lens && lensBy[st.lens], line = line_;
    land(); g.lineCap = g.lineJoin = 'round'; g.setTransform(dpr * k, 0, 0, dpr * k, dpr * tx(0), dpr * ty(0));
    if (st.hot != null && st.hot !== st.sel) { g.fillStyle = 'rgba(255,240,200,.18)'; g.fill(P.border[st.hot]); line(P.border[st.hot], '#fff3cf', 2.500); }
    if (st.hover >= 0 && M.com[st.hover] >= 0) { const p = new Path2D(); hexTo(p, st.hover); line(p, '#fff8df', 2.200); if (M.w * k < 16) { const r = new Path2D(); r.arc(cx[st.hover], cy[st.hover], 11 / k, 0, 7); line(r, '#fff8df', 2.200); } }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (l && l.level === 'pts') for (const [x, y, m, , , inn] of M.quakes.slice().reverse()) { if (!inn) continue; const r = (1.200 + (m - 2) ** 1.500 * 6) * clamp(km / 18, .8, 2.200) + 1; g.beginPath(); g.arc(tx(x), ty(y), r, 0, 7); g.fillStyle = 'rgba(224,96,85,.45)'; g.fill(); g.strokeStyle = '#ffd9cf'; g.lineWidth = 1; g.stroke(); }

    // banners first, so nothing covers them
    const order = CITIES.slice().sort((a, b) => b.pop - a.pop); g.textBaseline = 'middle';
    for (const c of order) {
      const x = tx(c.x), y = ty(c.my); if (x < -120 || x > W + 120 || y < -40 || y > H + 60) continue;
      const p = popAt(c, st.year), big = km > 14, fs = big ? 14 : 12; g.font = `600 ${fs}px ${SERIF}`; const nm = c.n, nw = g.measureText(nm).width; g.font = '700 11px system-ui,sans-serif'; const pt = short(p), pw = g.measureText(pt).width + 14, hh = big ? 23 : 20;
      let bw = pw + nw + 16; const off = 11 * clamp(km / 20, .7, 1.500), spots_ = [[-bw / 2, -hh - off], [-bw / 2, off], [off, -hh / 2], [-bw - off, -hh / 2], [0, -hh - off], [-bw, -hh - off], [0, off], [-bw, off], [-bw / 2, -2 * hh - off], [-bw / 2, hh + off]];
      const fit = spots_.find(([a, b]) => x + a > -bw * .5 && x + a + bw * .5 < W && (W > 760 || (x + a > 2 && x + a + bw < W - 2)) && free(x + a - 2, y + b - 2, bw + 4, hh + 5)), bare = !fit && st.sel !== c.i; if (bare) bw = pw + 2;
      const [dx, dy] = fit || [-bw / 2, -hh - off], bx = x + dx, by_ = y + dy; if (bare && !free(bx, by_, bw, hh)) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fillStyle = '#e2702b'; g.fill(); g.strokeStyle = '#fff0cf'; g.stroke(); hits.push({ x: x - 12, y: y - 12, w: 24, h: 24, c: c.i }); continue; }
      if (dy < -hh && dx === -bw / 2) { g.beginPath(); g.moveTo(x - 4, by_ + hh); g.lineTo(x, by_ + hh + 6); g.lineTo(x + 4, by_ + hh); g.fillStyle = '#152127'; g.fill(); }
      g.beginPath(); g.roundRect(bx, by_, bw, hh, 4); g.fillStyle = 'rgba(19,30,36,.94)'; g.fill(); g.lineWidth = st.sel === c.i || st.hot === c.i ? 2 : 1; g.strokeStyle = st.sel === c.i || st.hot === c.i ? '#ffcf8a' : '#b08a4e'; g.stroke();
      g.beginPath(); g.roundRect(bx + 2, by_ + 2, pw - 2, hh - 4, 3); g.fillStyle = '#b5521b'; g.fill();
      g.fillStyle = '#fff6e2'; g.fillText(pt, bx + 8, by_ + hh / 2 + .5); g.font = `600 ${fs}px ${SERIF}`; g.fillStyle = '#f6e9cc'; if (!bare) g.fillText(nm, bx + pw + 7, by_ + hh / 2 + .5);
      const r = clamp(Math.sqrt(p) * km / 420, 2, 26); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = 'rgba(226,112,43,.5)'; g.fill(); g.strokeStyle = '#fff0cf'; g.lineWidth = 1.200; g.stroke();
    }
    if (st.layers.res) {
      for (const w of M.wonders) { const x = tx(w.x), y = ty(w.y), r = clamp(km * .42, 8.500, 17); if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue; if (!free(x - r, y - r, 2 * r, 2 * r) && km < 60) continue; badge(x, y, r, w.k, '#a5731c', 1); hits.push({ x: x - r, y: y - r, w: 2 * r, h: 2 * r, w_: w }); }
      for (const s of M.sites) { const R = RES[s.k]; if (km < R[2]) continue; const x = tx(s.x), y = ty(s.y), r = clamp(km * .2, 6.500, 13); if (x < -20 || x > W + 20 || y < -20 || y > H + 20 || !free(x - r, y - r, 2 * r, 2 * r)) continue; badge(x, y, r, s.k, R[1]); hits.push({ x: x - r, y: y - r, w: 2 * r, h: 2 * r, s }); }
    }
    if (st.layers.names) {
      const txt = (s, x, y, f, c) => { g.font = f; const w = g.measureText(s).width; if (!free(x - w / 2 - 3, y - 7, w + 6, 14)) return; g.lineWidth = 3; g.strokeStyle = 'rgba(15,20,18,.75)'; g.lineJoin = 'round'; g.strokeText(s, x - w / 2, y); g.fillStyle = c; g.fillText(s, x - w / 2, y); };
      if (km > 26) for (const q of M.locs) { if (q.p < (km > 90 ? 10 : km > 50 ? 60 : 250)) break; const x = tx(q.x), y = ty(q.y); if (x < 0 || x > W || y < 0 || y > H || CITIES.some(c => c.seat === q.n || c.n === q.n)) continue; g.fillStyle = '#fff0cf'; g.beginPath(); g.arc(x, y, 2.200, 0, 7); g.fill(); txt(q.n, x, y + 11, `${km > 60 ? 13 : 12}px ${SERIF}`, '#fff3d6'); }
      if (km > 55) for (const s of M.sites) if (s.n && 'castle monastery peak hut waterfall ruins'.includes(s.k)) { const x = tx(s.x), y = ty(s.y); if (x > 0 && x < W && y > 0 && y < H) txt(s.n + (s.e ? ' ' + s.e + ' m' : ''), x, y + 20, `italic 11px ${SERIF}`, '#e9dfc0'); }
    }
    drawMini(); frame.ms = performance.now() - t;
  }
  let hits = [], moved_ = 0;
  // minimap
  let miniBase = null;
  function drawMini() {
    if (!mini.getClientRects().length) return;
    const w = mini.width, h = mini.height, s = Math.min(w / (M.cols * M.w), h / (M.rows * M.dy)), ox = (w - M.cols * M.w * s) / 2;
    if (!miniBase || miniBase.l !== st.lens) { const c = document.createElement('canvas'); c.width = w; c.height = h; const m = c.getContext('2d'), l = st.lens && lensBy[st.lens]; m.fillStyle = '#182227'; m.fillRect(0, 0, w, h); for (let i = 0; i < N; i++) if (M.com[i] >= 0) { m.fillStyle = (l && lensColor(l, i)) || (l ? '#3a474c' : base[i]); m.fillRect(ox + (cx[i] - 250) * s, (cy[i] - 220) * s, M.w * s + .6, M.dy * s + .6); } miniBase = { c, l: st.lens }; }
    mg.drawImage(miniBase.c, 0, 0); mg.strokeStyle = '#ffe2ae'; mg.lineWidth = 2; mg.strokeRect(ox + ux(Math.max(0, st.pad[0])) * s, uy(0) * s, (W - Math.abs(st.pad[0])) / st.k * s, (H - Math.abs(st.pad[1])) / st.k * s);
  }
  mini.addEventListener('pointerdown', e => { const go = e => { const r = mini.getBoundingClientRect(), s = Math.min(mini.width / (M.cols * M.w), mini.height / (M.rows * M.dy)), q = mini.width / r.width; st.x = ((e.clientX - r.left) * q - (mini.width - M.cols * M.w * s) / 2) / s; st.y = (e.clientY - r.top) * q / s; change(); }; go(e); mini.setPointerCapture(e.pointerId); mini.onpointermove = go; mini.onpointerup = () => { mini.onpointermove = null; }; });

  const bounds = () => { const b = M.outline[0]; let a = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < b.length; i += 2) a = [Math.min(a[0], b[i]), Math.min(a[1], b[i + 1]), Math.max(a[2], b[i]), Math.max(a[3], b[i + 1])]; return a; };
  const B = bounds(), minK = () => Math.min((W - Math.abs(st.pad[0])) / (B[2] - B[0]), (H - 110 - Math.abs(st.pad[1])) / (B[3] - B[1])) * .8;
  function change() { moved_ = performance.now(); st.k = clamp(st.k, minK(), .6); st.x = clamp(st.x, B[0], B[2]); st.y = clamp(st.y, B[1], B[3]); dirty = true; onMove(); }
  function home(anim) { const k = minK() / .8 * .97; const t = { x: (B[0] + B[2]) / 2, y: (B[1] + B[3]) / 2 + 4 / k, k }; anim ? fly(t.x, t.y, t.k) : (Object.assign(st, t), change()); }
  let raf = 0;
  function fly(x, y, k) { cancelAnimationFrame(raf); const a = { ...st }, t0 = performance.now(), D = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 650; const step = t => { const u = clamp((t - t0) / D, 0, 1), e = u < .5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2; st.x = a.x + (x - a.x) * e; st.y = a.y + (y - a.y) * e; st.k = a.k * (k / a.k) ** e; change(); if (u < 1) raf = requestAnimationFrame(step); }; raf = requestAnimationFrame(step); }
  function zoom(f, px = W / 2, py = H / 2) { cancelAnimationFrame(raf); const X = ux(px), Y = uy(py); st.k = clamp(st.k * f, minK(), .6); st.x += X - ux(px); st.y += Y - uy(py); change(); }
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), e.clientX, e.clientY); }, { passive: false });
  const ptr = new Map(); let moved = 0, multi_ = false;
  cv.addEventListener('pointerdown', e => { cancelAnimationFrame(raf); cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); multi_ = ptr.size > 1; if (!multi_) moved = 0; });
  const at = (x, y) => hits.find(h => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h);
  cv.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId);
    if (p) {
      const dx = e.clientX - p[0], dy = e.clientY - p[1]; moved += Math.abs(dx) + Math.abs(dy);
      if (ptr.size === 2) { const o = [...ptr.entries()].find(([i]) => i !== e.pointerId)[1], d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]); zoom(d1 / d0, (e.clientX + o[0]) / 2, (e.clientY + o[1]) / 2); }
      else { st.x -= dx / st.k; st.y -= dy / st.k; change(); }
      ptr.set(e.pointerId, [e.clientX, e.clientY]); onHover(null); return;
    }
    const h = at(e.clientX, e.clientY), i = pick(e.clientX, e.clientY); if (i !== st.hover) { st.hover = i; dirty = true; } cv.style.cursor = h || (i >= 0 && M.com[i] >= 0) ? 'pointer' : 'grab'; onHover({ i, hit: h, x: e.clientX, y: e.clientY });
  });
  const up = e => { const had = ptr.delete(e.pointerId), touch = e.pointerType === 'touch'; if (had && !multi_ && moved < (touch ? 12 : 6) && e.type === 'pointerup') { const i = pick(e.clientX, e.clientY), h = at(e.clientX, e.clientY); if (touch) { st.hover = i; dirty = true; } onPick({ i, hit: h, x: e.clientX, y: e.clientY, touch }); } };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('pointerleave', e => { if (e.pointerType === 'touch') return;      // a lifted finger keeps its tile
    st.hover = -1; dirty = true; onHover(null); }); cv.addEventListener('dblclick', e => zoom(1.800, e.clientX, e.clientY));
  function size() { dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * dpr; cv.height = H * dpr; dirty = true; }
  addEventListener('resize', () => { size(); change(); }); size();
  function frame() { if (dirty) draw(); requestAnimationFrame(frame); }
  return { st, start() { frame(); }, redraw() { dirty = true; }, home, fly, zoom, popAt, change, draw, cx, cy, frame, set hover(f) { onHover = f; }, set pick(f) { onPick = f; }, set move(f) { onMove = f; } };
})();
