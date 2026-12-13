// Page chrome: yields, lenses, tooltip, comune panel, advisors, Explorer, Almanac, search, timeline.
'use strict';
const st = View.st, panel = $('#panel'), tip = $('#tip');
const note = s => `<p class="note">${s}</p>`;

// ---------------------------------------------------------------- tooltip
function showTip(html, x, y) { tip.innerHTML = html; tip.hidden = false; tip.classList.remove('tap'); const w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = clamp(x + 16 + w > innerWidth ? x - w - 14 : x + 16, 6, innerWidth - w - 6) + 'px'; tip.style.top = clamp(y + 16 + h > innerHeight ? y - h - 12 : y + 16, 6, innerHeight - h - 6) + 'px'; }
const hideTip = () => { tip.hidden = true; };
document.addEventListener('pointermove', e => { if (e.target.closest?.('#tip')) return; const t = e.target.closest?.('[data-tip]'); if (t) showTip(t.dataset.tip, e.clientX, e.clientY); else if (e.target.id !== 'map') hideTip(); });
const row = (a, b) => `<div class="tr"><span>${a}</span><b>${b}</b></div>`;
function tileTip(i) {
  const c = CITIES[M.com[i]]; if (!c) return null;
  const n = M.near[i], l = st.lens && lensBy[st.lens], rl = M.rel[i], shape = rl >= 150 ? 'steep slopes' : rl >= 70 ? 'hills' : rl >= 30 ? 'gentle slopes' : 'flat';
  let h = `<h4>${TERRAIN[M.t[i]][0]}, ${shape}</h4><p class="sub">${esc(M.locs[n[0]].n)}${n[1] >= .4 ? `, ${nf(n[1], 1)} km away` : ''} · ${esc(c.n)}</p>`;
  if (l && l.level !== 'pts') { const v = l.level === 'com' ? c[l.key] : M[l.key][i]; h += `<div class="tr big"><span>${l.name}</span><b>${l.cat ? l.cat[v][0] : v == null ? 'fewer than 5 residents' : fmt(l.unit, v)}</b></div>`; }
  h += row('Elevation', nf(M.elev[i]) + ' m') + row('Residents', M.pop[i] < .5 ? 'none' : '≈ ' + nf(M.pop[i])) + row('Land', [['forest', M.tree[i]], ['crops', M.crop[i]], ['grass', M.grass[i]], ['built', M.built[i]]].filter(a => a[1] >= 5).sort((a, b) => b[1] - a[1]).slice(0, 3).map(a => `${nf(a[1])}% ${a[0]}`).join(', '));
  if (M.prot[i]) h += row('Protected', M.prot[i] === 2 ? 'National park' : 'Nature reserve');
  const R = M.sites.filter(s => s.h === i); if (R.length) h += `<p class="sub">${R.slice(0, 5).map(s => esc(s.n || RES[s.k][0])).join(' · ')}${R.length > 5 ? ` and ${R.length - 5} more` : ''}</p>`;
  return h;
}
const hoverTip = o => {
  if (!o) return hideTip();
  const h = o.hit;
  if (h?.w_) return showTip(`<h4>${esc(h.w_.n)}</h4><p class="sub">Wonder · ${esc(CITIES[h.w_.c].n)}</p><p>${esc(h.w_.d)}</p>`, o.x, o.y);
  if (h?.s) return showTip(`<h4>${esc(h.s.n || RES[h.s.k][0])}</h4><p class="sub">${RES[h.s.k][0]}${h.s.e ? `, ${nf(h.s.e)} m` : ''} · ${esc(CITIES[M.com[h.s.h]]?.n || '')}</p>`, o.x, o.y);
  if (h?.c != null) { const c = CITIES[h.c]; return showTip(`<h4>${esc(c.n)}</h4><p class="sub">${st.year < 2026 ? `${nf(View.popAt(c, st.year))} residents in ${st.year}` : `${nf(c.pop)} residents`} · open the comune</p><div class="ytip">${YIELDS.slice(1).map(y => `<span>${ico(y[0], y[0])}${y[3](c.y[y[0]])}</span>`).join('')}</div>`, o.x, o.y); }
  const t = tileTip(o.i); t ? showTip(t, o.x, o.y) : hideTip();
};
View.hover = hoverTip;
// a tap selects the tile, or the icon on it, and offers its comune
function tapTip(o) { hoverTip(o); const c = CITIES[M.com[o.i]]; if (tip.hidden || !c) return; const html = tip.innerHTML + `<button class="btn" data-c="${c.i}">Open ${esc(c.n)}</button>`; showTip(html, o.x, o.y); tip.classList.add('tap'); }
View.pick = o => { if (o.hit?.c != null) return openCity(o.hit.c); if (o.touch) return tapTip(o); if (M.com[o.i] >= 0 && !o.touch) openCity(M.com[o.i], false); };

// ---------------------------------------------------------------- charts (SVG, hover layer on every mark)
const hot = (i, el) => { st.hot = i; View.redraw(); };
function bars(key, { ref, top = 12, unit, asc } = {}) {
  const [name, u, src] = COL[key]; unit = unit || u; const L = CITIES.filter(c => c[key] != null).sort((a, b) => asc ? a[key] - b[key] : b[key] - a[key]).slice(0, top); const it = ref ? ITALY[key] : null;
  const all = [...L.map(c => c[key]), it || 0], lo = Math.min(0, ...all), hi = Math.max(0, ...all), sp = hi - lo || 1, pc = v => (v - lo) / sp * 100;
  return `<figure class="chart"><figcaption>${name}</figcaption><div class="bars${lo < 0 ? ' neg' : ''}">${L.map(c => `<button class="bar" data-c="${c.i}" data-tip="${esc(`<h4>${c.n}</h4>${row(name, fmt(unit, c[key]))}${it != null ? row('Italy', fmt(unit, it)) : ''}`)}"><span class="bl">${esc(c.n)}</span><span class="bt">${it != null ? `<i class="ref" style="left:${pc(it)}%"></i>` : ''}<i class="bf" style="left:${pc(Math.min(0, c[key]))}%;width:${Math.abs(c[key]) / sp * 100}%"></i></span><span class="bv">${fmt(unit, c[key])}</span></button>`).join('')}</div><p class="src">${it != null ? `<i class="refk"></i> Italy ${fmt(unit, it)} · ` : ''}${src}</p></figure>`;
}
let chartId = 0; const LINES = {};
function lineChart(series, { title, src, h = 150, f = nf, marks = [], zero = true }) {
  const id = 'lc' + (++chartId), w = 400, l = 8, r = 8, t = 16, b = 20, xs = series[0].d.map(p => p[0]), x0 = xs[0], x1 = Math.max(...series.map(s => s.d[s.d.length - 1][0])), hi = Math.max(...series.flatMap(s => s.d.map(p => p[1]))) * 1.080, lo = zero ? 0 : Math.min(...series.flatMap(s => s.d.map(p => p[1]))) * .94;
  const X = v => l + (v - x0) / (x1 - x0) * (w - l - r), Y = v => h - b - (v - lo) / (hi - lo) * (h - t - b); LINES[id] = { series, X, f, w, Y };
  const tick = [x0, ...marks, x1];
  return `<figure class="chart"><figcaption>${title}</figcaption>${series.length > 1 ? `<div class="key">${series.map(s => `<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`).join('')}</div>` : ''}<svg class="line" id="${id}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
  ${[.5, 1].map(q => `<line class="grid" x1="${l}" x2="${w - r}" y1="${Y(lo + (hi / 1.080 - lo) * q)}" y2="${Y(lo + (hi / 1.080 - lo) * q)}"/><text class="ax" x="${l}" y="${Y(lo + (hi / 1.080 - lo) * q) - 4}">${f(lo + (hi / 1.080 - lo) * q)}</text>`).join('')}<line class="base" x1="${l}" x2="${w - r}" y1="${h - b}" y2="${h - b}"/>
  ${series.map(s => `<path d="M${s.d.map(p => X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('L')}" fill="none" stroke="${s.c}" stroke-width="2" stroke-linejoin="round"/>${(s.e || []).length ? `<path d="M${s.e.map(p => X(p[0]) + ' ' + Y(p[1])).join('L')}" fill="none" stroke="${s.c}" stroke-dasharray="4 4" stroke-width="2"/>` : ''}<circle cx="${X(s.d[s.d.length - 1][0])}" cy="${Y(s.d[s.d.length - 1][1])}" r="4" fill="${s.c}" class="ring"/>`).join('')}
  ${tick.map((v, i) => `<text class="ax" x="${X(v)}" y="${h - 5}" text-anchor="${i === 0 ? 'start' : i === tick.length - 1 ? 'end' : 'middle'}">${v}</text>`).join('')}<line class="cross" y1="${t - 8}" y2="${h - b}" hidden/></svg>${src ? `<p class="src">${src}</p>` : ''}</figure>`;
}
document.addEventListener('pointermove', e => { const s = e.target.closest?.('svg.line'); if (!s) { $$('.cross').forEach(c => c.setAttribute('hidden', '')); return; } const L = LINES[s.id], r = s.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * L.w, d = L.series[0].d; let b = 0; d.forEach((p, i) => { if (Math.abs(L.X(p[0]) - x) < Math.abs(L.X(d[b][0]) - x)) b = i; }); const c = $('.cross', s); c.removeAttribute('hidden'); c.setAttribute('x1', L.X(d[b][0])); c.setAttribute('x2', L.X(d[b][0])); showTip(`<h4>${d[b][0]}</h4>` + L.series.map(q => { const p = q.d.find(p => p[0] === d[b][0]); return p ? row(q.n, L.f(p[1])) : ''; }).join(''), e.clientX, e.clientY); });
function stack(parts, title, src) { const t = sum(parts, p => p[1]); return `<figure class="chart"><figcaption>${title}</figcaption><div class="stack">${parts.map((p, i) => p[1] ? `<i style="flex:${p[1]};background:${CAT6[i]}" data-tip="${esc(`<h4>${p[0]}</h4>${row('People', nf(p[1]))}${row('Share', nf(100 * p[1] / t, 1) + '%')}`)}"></i>` : '').join('')}</div><div class="key">${parts.map((p, i) => `<span><i style="background:${CAT6[i]}"></i>${p[0]} <b>${nf(100 * p[1] / t)}%</b></span>`).join('')}</div><p class="src">${src}</p></figure>`; }
function pyramid(c) { const [m, f] = c.pyr, t = Math.max(...m, ...f); return `<figure class="chart"><figcaption>Residents by age and sex, 2026</figcaption><div class="key"><span><i style="background:${CAT6[0]}"></i>Men</span><span><i style="background:${CAT6[1]}"></i>Women</span></div><div class="pyr">${m.map((v, i) => { const a = i === 18 ? '90+' : `${i * 5}–${i * 5 + 4}`; return `<div data-tip="${esc(`<h4>Aged ${a}</h4>${row('Men', nf(v))}${row('Women', nf(f[i]))}`)}"><span><i style="width:${v / t * 100}%;background:${CAT6[0]}"></i></span><em>${i % 3 === 0 ? a : ''}</em><span><i style="width:${f[i] / t * 100}%;background:${CAT6[1]}"></i></span></div>`; }).reverse().join('')}</div><p class="src">ISTAT POSAS, 1 January 2026</p></figure>`; }
const stat = (k, o, ref) => { const v = o[k], it = ITALY[k]; return `<div class="stat"><span>${COL[k][0]}</span><b>${fmt(COL[k][1], v)}</b>${ref && it != null ? `<small>Italy ${fmt(COL[k][1], it)}</small>` : `<small>${rank(o, k)}</small>`}</div>`; };
const rank = (o, k) => { const v = CITIES.filter(c => c[k] != null); return `${v.filter(c => c[k] > o[k]).length + 1} of ${v.length}, highest first`; };

// ---------------------------------------------------------------- side panel
let mode = null;
function setPanel(html, m) { mode = m; panel.innerHTML = html; panel.hidden = false; panel.scrollTop = 0; panel.classList.toggle('wide', m === 'explorer'); document.body.classList.add('open'); const mob = innerWidth < 760; st.pad = mob ? [0, -innerHeight * .5] : [panel.offsetWidth, 0]; View.change(); $('#btn-council').setAttribute('aria-pressed', m !== 'city'); hideTip(); save(); }
function closePanel() { panel.hidden = true; mode = null; st.sel = null; st.hot = null; st.pad = [0, 0]; document.body.classList.remove('open'); View.change(); $('#btn-council').setAttribute('aria-pressed', false); save(); }
const closeBtn = '<button class="x" data-close aria-label="Close">✕</button>';

function openCity(i, go = true) {
  const c = CITIES[i]; st.sel = i; const ds = districts(c), W = M.wonders.filter(w => w.c === i), L = M.locs.filter(l => l.c === i).slice(0, 10), b = M.sites.filter(s => M.com[s.h] === i), cnt = k => b.filter(s => s.k === k).length;
  const peakp = Math.max(...c.hist.map(h => h[1])), lead = c.sect[0], sp = c.sect.filter(s => s[1] >= 20).sort((a, b) => b[2] - a[2])[0];
  const build = [['book', 'Schools', c.schools.length], ['hospital', 'Hospital', cnt('hospital')], ['gold', 'Bank branches', c.banks], ['museum', 'Museums', cnt('museum')], ['library', 'Libraries', cnt('library')], ['station', 'Railway stations', cnt('station')], ['castle', 'Castles and towers', cnt('castle')], ['hut', 'Mountain huts', cnt('hut')], ['tour', 'Places to stay', c.lodg], ['food', 'Farm stays', c.agrit]].filter(a => a[2]);
  const story = `${c.n} ${c.pop >= peakp ? 'has never had more residents than now' : `was most populous in ${c.peak}, when it had ${nf(peakp)} residents`}. ${sp && sp[2] >= 1.5 ? `It stands out for ${sp[0].toLowerCase()}: ${nf(sp[1])} jobs, ${nf(sp[2], 1)} times the national share.` : `Its largest employer group is ${lead[0].toLowerCase()}, with ${nf(lead[1])} jobs.`}`;
  setPanel(`<header class="ph"><div><p class="eyebrow">Comune${c.seat !== c.n ? ` · seat at ${esc(c.seat)}` : ''}</p><h2>${esc(c.n)}</h2></div>${closeBtn}</header>
  <p class="lead">${esc(story)}</p>
  <div class="actions"><button class="btn primary" data-view="${i}">${ico('eye')} Enter City View</button><button class="btn" data-fly="${i}">${ico('search')} Find on map</button></div>
  <div class="yg">${YIELDS.map(y => `<div data-tip="${esc(`<h4>${y[1]}</h4><p>${y[2]}</p>${row('Share of the valley', nf(100 * c.y[y[0]] / VALLEY[y[0]], 1) + '%')}`)}">${ico(y[0], y[0])}<b>${y[3](c.y[y[0]])}</b><span>${y[1]}</span></div>`).join('')}</div>
  <h3>Growth</h3>${lineChart([{ n: 'Residents', c: CAT6[1], d: c.hist }], { title: 'Residents at each census, 1861–2026', src: `ISTAT censuses, 2026 population register.${c.pop2050 ? ` ISTAT's median projection for 2050 is ${nf(c.pop2050)}.` : ''}${c.id === 51041 ? ' Pratovecchio and Stia added together before the 2014 merger.' : ''}`, marks: [1911, 1951, 1991] })}
  <h3>Districts</h3>${ds.length ? `<div class="dist">${ds.map(d => `<div>${ico(d.k)}<p><b>${d.n}</b><span>${esc(d.why)}</span></p></div>`).join('')}</div>` : '<p>No industry here passes the district rule.</p>'}
  ${sectors(c)}
  <h3>Citizens</h3>${stack(BRANCH.map((n, j) => [n, c.work[j]]), `What ${nf(sum(c.work))} working residents do`, 'ISTAT census 2021, by where people live')}
  <div class="stats">${['deg', 'old', 'forn', 'unemp', 'income', 'empty'].map(k => stat(k, c, 1)).join('')}</div>${pyramid(c)}
  <p class="small">Largest foreign communities: ${c.origins.map(o => `${o[0]} ${nf(o[1])}`).join(', ')}.</p>
  ${W.length ? `<h3>Wonders</h3><div class="won">${W.map(w => `<button data-w="${M.wonders.indexOf(w)}">${ico(w.k)}<p><b>${esc(w.n)}</b><span>${esc(w.d)}</span></p></button>`).join('')}</div>` : ''}
  ${c.people.length ? `<h3>Great People</h3><ul class="gp">${c.people.map(p => `<li><b>${esc(p.n)}</b><span>${esc([p.o, p.b && (p.d ? `${p.b}–${p.d}` : `born ${p.b}`)].filter(Boolean).join(', '))}</span></li>`).join('')}</ul><p class="src">${c.people[0].creator ? `${esc(c.people[0].n)} made this map. The others were born` : 'Born'} here according to Wikidata, with entries in at least three Wikimedia projects</p>` : ''}
  <h3>Buildings</h3><div class="bld">${build.map(a => `<span>${ico(a[0])}<b>${nf(a[2])}</b> ${a[1]}</span>`).join('')}</div>${c.schools.length ? `<details><summary>List the schools</summary><ul class="sch">${c.schools.map(s => `<li>${esc(s[0])} <span>${esc(s[1])}</span></li>`).join('')}</ul></details>` : ''}
  <h3>Dangers</h3><div class="stats">${['slide', 'slidepop', 'flood', 'floodpop', 'quakes', 'crashes'].map(k => stat(k, c)).join('')}</div>
  <h3>Settlements</h3><table class="tb"><thead><tr><th>Place</th><th>Residents 2021</th><th>Over 65</th><th>Elevation</th></tr></thead><tbody>${L.map(l => `<tr data-loc="${M.locs.indexOf(l)}" tabindex="0"><td>${esc(l.n)}</td><td>${nf(l.p)}</td><td>${l.old == null ? '–' : nf(l.old) + '%'}</td><td>${nf(l.e)} m</td></tr>`).join('')}</tbody></table>`, 'city');
  if (go) View.fly(c.x, c.my, Math.max(st.k, .03));
}
function sectors(c) { const S = c.sect.slice(0, 8), t = S[0][1]; return `<figure class="chart"><figcaption>Jobs by industry</figcaption><div class="bars s">${S.map(s => `<div class="bar" data-tip="${esc(`<h4>${s[0]}</h4>${row('Jobs', nf(s[1]))}${row('Share of local jobs', nf(100 * s[1] / c.jobs, 1) + '%')}${row('Compared with Italy', nf(s[2], 1) + '×')}`)}"><span class="bl">${s[0]}</span><span class="bt"><i class="bf" style="width:${s[1] / t * 100}%"></i></span><span class="bv">${nf(s[1])}</span></div>`).join('')}</div><p class="src">ISTAT ASIA local units 2024, by where the business is. Public administration and farms are not included.</p></figure>`; }

// ---------------------------------------------------------------- advisors
const best = (k, lo) => CITIES.filter(c => c[k] != null).reduce((a, b) => (lo ? b[k] < a[k] : b[k] > a[k]) ? b : a);
const valley = (f, w) => sum(CITIES, c => f(c) * w(c)) / sum(CITIES, w);
const histSum = CITIES[0].hist.map(([y]) => [y, sum(CITIES, c => (c.hist.find(h => h[0] === y) || [])[1])]);
const secSum = () => { const o = {}; CITIES.forEach(c => c.sect.forEach(s => { o[s[0]] = (o[s[0]] || 0) + s[1]; })); return Object.entries(o).sort((a, b) => b[1] - a[1]); };
const ADV = {
  eco: ['Treasurer', 'Economy', 'gold', 'Who makes what, and where the jobs are.', () => {
    const S = secSum(), T = sum(CITIES, c => c.jobs), I = sum(CITIES, c => c.ind), J = CITIES[0].jobst.map(([y]) => [y, sum(CITIES, c => (c.jobst.find(j => j[0] === y) || [])[1])]);
    return [`<b>${nf(100 * I / T)}%</b> of the valley's ${nf(T)} private-sector jobs are in industry, energy and construction, against ${nf(ITALY.indpct)}% across Italy. The most industrial comune is ${best('indpct').n} (${nf(best('indpct').indpct)}%).`,
      `${bars('jobs')}<figure class="chart"><figcaption>The valley's jobs by industry</figcaption><div class="bars s">${S.slice(0, 12).map(s => `<div class="bar" data-tip="${esc(`<h4>${s[0]}</h4>${row('Jobs', nf(s[1]))}${row('Share', nf(100 * s[1] / T, 1) + '%')}`)}"><span class="bl">${s[0]}</span><span class="bt"><i class="bf" style="width:${s[1] / S[0][1] * 100}%"></i></span><span class="bv">${nf(s[1])}</span></div>`).join('')}</div><p class="src">ISTAT ASIA 2024</p></figure>${lineChart([{ n: 'Jobs', c: CAT6[1], d: J }], { title: 'Jobs at local businesses, 2012–2024', src: 'ISTAT ASIA', marks: [2018] })}${bars('indpct', { ref: 1 })}${bars('unemp', { ref: 1 })}`, ['ind', 'jobs', 'emp'], 'Public-sector and farm jobs are outside this business register.'];
  }],
  pros: ['Steward of the Hearth', 'Prosperity & Homes', 'home', 'Incomes, empty houses and cars.', () => {
    const a = best('income'), z = best('income', 1), inc = sum(CITIES, c => c.gold) / sum(CITIES, c => c.taxp), emp = sum(CITIES, c => c.homes * c.empty / 100), H = sum(CITIES, c => c.homes);
    return [`Taxpayers here declare <b>€${nf(inc)}</b> on average, ${inc < ITALY.income ? 'below' : 'above'} the national €${nf(ITALY.income)}. The spread is narrow: from €${nf(z.income)} in ${z.n} to €${nf(a.income)} in ${a.n}. <b>${nf(100 * emp / H)}%</b> of homes have no resident, and in ${best('empty').n} it is ${nf(best('empty').empty)}%.`,
      bars('income', { ref: 1 }) + bars('incgr', { ref: 1 }) + bars('empty', { ref: 1 }) + bars('carspc') + bars('oldcars'), ['income', 'incgr', 'empty', 'oldcars'], 'Income is before inflation and covers people who file a tax return, not households. Homes with no resident include second homes as well as abandoned ones.'];
  }],
  ppl: ['Keeper of the Census', 'People', 'pop', 'Where people live, who left and who arrived.', () => {
    const pk = histSum.reduce((a, b) => b[1] > a[1] ? b : a), n = histSum[histSum.length - 1][1], low = histSum.filter(h => h[0] >= 1936).reduce((a, b) => b[1] < a[1] ? b : a), z = best('ch51', 1), g = CITIES.filter(c => c.ch51 > 0).map(c => c.n);
    return [`The valley peaked at <b>${nf(pk[1])}</b> residents in ${pk[0]}, fell to ${nf(low[1])} by ${low[0]} and has <b>${nf(n)}</b> today. Since 1951 only ${g.slice(0, -1).join(', ')} and ${g[g.length - 1]} have grown. ${z.n} lost ${nf(-z.ch51)}%.`,
      lineChart([{ n: 'Residents', c: CAT6[1], d: histSum }], { title: 'Residents of the 12 comuni, 1861–2026', src: 'ISTAT censuses and 2026 population register', marks: [1911, 1951, 1991] }) + bars('pop') + bars('ch51') + bars('old', { ref: 1 }) + bars('forn', { ref: 1 }) + bars('dens'), ['pop', 'ch51', 'old', 'forn', 'single'], ''];
  }],
  sci: ['Royal Scholar', 'Knowledge', 'sci', 'Degrees, schools and great minds.', () => {
    const a = best('deg'), v = sum(CITIES, c => c.schools.length), hs = CITIES.filter(c => c.schools.some(s => s[1].startsWith('High'))).map(c => c.n), P = CITIES.flatMap(c => c.people.filter(p => !p.creator).map(p => ({ ...p, c }))).sort((a, b) => b.s - a.s).slice(0, 12);
    return [`Every comune is below the national share of graduates (${nf(ITALY.deg, 1)}%). ${a.n} comes closest with <b>${nf(a.deg, 1)}%</b>. There are ${v} state schools, and upper secondary teaching is only in ${hs.join(' and ')}.`.replace('Every comune is', CITIES.every(c => c.deg < ITALY.deg) ? 'Every comune is' : 'Most comuni are'),
      bars('deg', { ref: 1 }) + `<figure class="chart"><figcaption>State schools</figcaption><div class="bars">${CITIES.slice().sort((a, b) => b.schools.length - a.schools.length).map(c => `<button class="bar" data-c="${c.i}" data-tip="${esc(`<h4>${c.n}</h4>${row('Schools', c.schools.length)}`)}"><span class="bl">${esc(c.n)}</span><span class="bt"><i class="bf" style="width:${c.schools.length / Math.max(...CITIES.map(c => c.schools.length)) * 100}%"></i></span><span class="bv">${c.schools.length}</span></button>`).join('')}</div><p class="src">Ministry of Education, school year 2026/27</p></figure><h3>Great People of the Casentino</h3><ul class="gp">${P.map(p => `<li><b>${esc(p.n)}</b><span>${esc([p.o, p.b && (p.d ? `${p.b}–${p.d}` : `born ${p.b}`), p.c.n].filter(Boolean).join(', '))}</span></li>`).join('')}</ul><p class="src">Ranked by number of Wikimedia entries (Wikidata)</p>`, ['deg'], 'Birthplaces are as recorded in Wikidata. Some, such as Paolo Uccello’s, are debated by historians.'];
  }],
  cult: ['Abbot', 'Faith & Culture', 'monastery', 'Sanctuaries, castles and wonders.', () => {
    const a = best('faithpc');
    return [`The map holds <b>${nf(VALLEY.faith)}</b> named churches and monasteries and ${nf(VALLEY.cult)} cultural sites. ${a.n}, home of the Verna sanctuary, has ${nf(a.faithpc, 1)} places of worship per 1,000 residents.`,
      `<h3>Wonders</h3><div class="won">${M.wonders.map((w, i) => `<button data-w="${i}">${ico(w.k)}<p><b>${esc(w.n)}</b><span>${esc(w.d)}</span></p></button>`).join('')}</div>` + bars('churches') + bars('sites') + bars('heritage'), ['faith'], 'Church and site counts depend on what volunteers have mapped on OpenStreetMap, so small places may be undercounted.'];
  }],
  tour: ['Innkeeper', 'Visitors', 'tour', 'Who comes to stay, and where.', () => {
    const n = VALLEY.tour, f = sum(CITIES, c => c.nights * c.fshare / 100), a = best('nights'), b = best('nightspc');
    return [`Visitors spent <b>${nf(n)}</b> nights here in 2024, ${nf(100 * f / n)}% of them guests from abroad. ${a.n} takes ${nf(100 * a.nights / n)}% of all nights. Relative to its size, ${b.n} is busiest, with ${nf(b.nightspc, 1)} nights per resident.`, bars('nights') + bars('nightspc') + bars('fshare') + bars('beds') + bars('agrit'), ['nights', 'fshare'], 'The regional figures leave out short lets such as Airbnb, so real totals are higher.'];
  }],
  land: ['Forester', 'Land', 'tree', 'Forest, fields, heights and weather.', () => {
    const t = valley(c => c.tree, c => c.area), p = valley(c => c.prot, c => c.area), cl = M.climate, mo = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), mx = Math.max(...cl.p);
    return [`<b>${nf(t)}%</b> of the Casentino is under trees and ${nf(p)}% is protected. The valley floor near Capolona is at about ${nf(Math.min(...CITIES.map(c => c.lv)))} m; Monte Falterona reaches 1,654 m.`,
      bars('tree') + `<figure class="chart"><figcaption>Rain by month, mm</figcaption><div class="cols">${cl.p.map((v, i) => `<div data-tip="${esc(`<h4>${mo[i]}</h4>${row('Rain', v + ' mm')}${row('Mean temperature', nf(cl.t[i], 1) + ' °C')}`)}"><i style="height:${v / mx * 100}%"></i><span>${mo[i][0]}</span></div>`).join('')}</div><p class="src">ERA5 2016–2025, average of 25 points across the valley</p></figure>` + bars('prot') + bars('crop') + bars('soil') + bars('elev'), ['elev', 'tree', 'crop', 'prot', 'temp', 'rain'], 'Land cover comes from satellite images: orchards and vineyards can be counted as trees or crops.'];
  }],
  haz: ['Warden', 'Dangers', 'shield', 'Landslides, floods, earthquakes and roads.', () => {
    const a = best('slidepop'), f = best('floodpop'), q = M.quakes.filter(q => q[5]), big = q[0];
    return [`In ${a.n}, <b>${nf(a.slidepop)}%</b> of residents live on ground at high landslide hazard. Flood hazard touches most people in ${f.n} (${nf(f.floodpop)}%). INGV has recorded ${q.length} earthquakes of magnitude 2 or more inside the valley since 1985; the strongest was ${nf(big[2], 1)}, on ${new Date(big[3]).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}.`,
      bars('slidepop') + bars('slide') + bars('floodpop') + bars('crashpc') + bars('frag'), ['slide', 'flood', 'quake', 'frag'], 'The earthquake record starts in 1985, so it misses older and larger events. Hazard classes show exposure, not damage.'];
  }],
};
function openCouncil() { st.sel = null; setPanel(`<header class="ph"><div><p class="eyebrow">Your council</p><h2>Advisors</h2></div>${closeBtn}</header><p class="lead">Each advisor reports on one side of the real valley. Point at a bar to see the comune on the map.</p><div class="adv">${Object.entries(ADV).map(([k, a]) => `<button data-adv="${k}">${ico(a[2])}<p><small>${a[0]}</small><b>${a[1]}</b><span>${a[3]}</span></p></button>`).join('')}<button data-adv="explorer">${ico('chart')}<p><small>Cartographer</small><b>Explorer</b><span>Compare any two numbers for comuni or settlements.</span></p></button></div>`, 'council'); }
function openAdvisor(k) {
  if (k === 'explorer') return openExplorer(); st.sel = null; const a = ADV[k], [lead, body, lens, cav] = a[4](), ks = Object.keys(ADV), i = ks.indexOf(k);
  setPanel(`<header class="ph"><div><p class="eyebrow">${a[0]}</p><h2>${a[1]}</h2></div>${closeBtn}</header><nav class="anav">${ks.map(q => `<button data-adv="${q}" aria-label="${ADV[q][1]}" title="${ADV[q][1]}" ${q === k ? 'aria-current="page"' : ''}>${ico(ADV[q][2])}</button>`).join('')}<button data-adv="explorer" title="Explorer" aria-label="Explorer">${ico('chart')}</button></nav><p class="lead">${lead}</p><div class="chips"><span>Show on map</span>${lens.map(l => `<button data-lens="${l}">${lensBy[l].name}</button>`).join('')}</div>${body}${cav ? note(cav) : ''}`, 'adv:' + k);
}

// ---------------------------------------------------------------- Explorer
const ex = { lv: 'com', x: 'elev', y: 'ch51', sort: 'y', asc: false };
const exCols = () => ex.lv === 'com' ? COL : LCOL, exRows = () => ex.lv === 'com' ? CITIES.map(c => ({ n: c.n, c: c.i, o: c, s: c.pop })) : M.locs.filter(l => l.p >= 20).map(l => ({ n: l.n, c: l.c, o: l, s: l.p, l: M.locs.indexOf(l) }));
function openExplorer() {
  st.sel = null; const C = exCols(); if (!C[ex.x]) ex.x = 'e'; if (!C[ex.y]) ex.y = 'old';
  const R = exRows().filter(r => r.o[ex.x] != null && r.o[ex.y] != null), X = R.map(r => r.o[ex.x]), Y = R.map(r => r.o[ex.y]), w = 520, h = 320, p = [34, 18, 46, 52], lab = [], fits = q => { const x = px(q.o[ex.x]), y = py(q.o[ex.y]) - 8 - 9 * Math.sqrt(q.s / sm), w = q.n.length * 2.800; if (lab.some(b => Math.abs(b[0] - x) < b[2] + w && Math.abs(b[1] - y) < 12)) return false; lab.push([x, y, w]); return true; }, rg = a => { const lo = Math.min(...a), hi = Math.max(...a), d = (hi - lo || 1) * .06; return [lo - d, hi + d]; }, [x0, x1] = rg(X), [y0, y1] = rg(Y), px = v => p[3] + (v - x0) / (x1 - x0) * (w - p[3] - p[1]), py = v => h - p[2] - (v - y0) / (y1 - y0) * (h - p[0] - p[2]);
  const n = R.length, mx = sum(X) / n, my = sum(Y) / n, sxy = sum(R, r => (r.o[ex.x] - mx) * (r.o[ex.y] - my)), sxx = sum(X, v => (v - mx) ** 2), syy = sum(Y, v => (v - my) ** 2), r = sxy / Math.sqrt(sxx * syy || 1), ar = Math.abs(r), ux = C[ex.x][1], uy = C[ex.y][1], sm = Math.max(...R.map(r => r.s));
  const opt = s => Object.entries(C).map(([k, v]) => `<option value="${k}" ${k === s ? 'selected' : ''}>${v[0]}</option>`).join(''), tk = (a, b) => [0, .5, 1].map(q => a + (b - a) * (.06 + q * .88));
  const S = R.slice().sort((a, b) => { const k = ex[ex.sort] || null, A = ex.sort === 'n' ? a.n : a.o[k], B = ex.sort === 'n' ? b.n : b.o[k]; return (A < B ? -1 : A > B ? 1 : 0) * (ex.asc ? 1 : -1); });
  const strength = ar < .2 ? 'almost no link' : ar < .4 ? 'a weak link' : ar < .65 ? 'a moderate link' : 'a strong link', dir = ar < .2 ? '' : r > 0 ? ': they rise together' : ': as one rises the other falls';
  setPanel(`<header class="ph"><div><p class="eyebrow">Cartographer</p><h2>Explorer</h2></div>${closeBtn}</header>
  <div class="exf"><div class="seg" role="group" aria-label="Level"><button data-exlv="com" aria-pressed="${ex.lv === 'com'}">12 comuni</button><button data-exlv="loc" aria-pressed="${ex.lv === 'loc'}">Settlements</button></div><label>Across <select data-ex="x">${opt(ex.x)}</select></label><label>Up <select data-ex="y">${opt(ex.y)}</select></label></div>
  <figure class="chart"><svg class="scat" viewBox="0 0 ${w} ${h}" role="img" aria-label="Scatter plot of ${esc(C[ex.y][0])} against ${esc(C[ex.x][0])}">${tk(y0, y1).map(v => `<line class="grid" x1="${p[3]}" x2="${w - p[1]}" y1="${py(v)}" y2="${py(v)}"/><text class="ax" x="${p[3] - 6}" y="${py(v) + 4}" text-anchor="end">${uy === 'y' ? Math.round(v) : short(+v.toFixed(Math.abs(y1 - y0) < 8 ? 1 : 0))}</text>`).join('')}${tk(x0, x1).map(v => `<text class="ax" x="${px(v)}" y="${h - 28}" text-anchor="middle">${ux === 'y' ? Math.round(v) : short(+v.toFixed(Math.abs(x1 - x0) < 8 ? 1 : 0))}</text>`).join('')}<text class="ax t" x="${w - p[1]}" y="${h - 8}" text-anchor="end">${esc(C[ex.x][0])} →</text><text class="ax t" x="6" y="13">↑ ${esc(C[ex.y][0])}</text>
  ${R.slice().sort((a, b) => b.s - a.s).map(q => `<circle cx="${px(q.o[ex.x])}" cy="${py(q.o[ex.y])}" r="${4 + 9 * Math.sqrt(q.s / sm)}" data-c="${q.c}" ${q.l != null ? `data-loc="${q.l}"` : ''} data-tip="${esc(`<h4>${esc(q.n)}</h4>${q.l != null ? `<p class="sub">${esc(CITIES[q.c].n)}</p>` : ''}${row(C[ex.x][0], fmt(ux, q.o[ex.x]))}${row(C[ex.y][0], fmt(uy, q.o[ex.y]))}`)}"/>`).join('')}${ex.lv === 'com' ? R.slice().sort((a, b) => b.s - a.s).filter(fits).map(q => `<text class="pl" x="${px(q.o[ex.x])}" y="${py(q.o[ex.y]) - 8 - 9 * Math.sqrt(q.s / sm)}" text-anchor="middle">${esc(q.n)}</text>`).join('') : ''}</svg><p class="src">Circle size shows population. ${ex.x === ex.y ? '' : `Across these ${n} places there is ${strength}${dir} (r = ${r.toFixed(2)}).`}${ex.lv === 'com' ? ' Twelve places are few, so read this as a hint.' : ' Settlements with 20 or more residents, 2021 census.'}</p></figure>
  <table class="tb ext"><thead><tr>${[['n', ex.lv === 'com' ? 'Comune' : 'Settlement'], ['x', C[ex.x][0]], ['y', C[ex.y][0]]].map(a => `<th><button data-sort="${a[0]}">${a[1]}${ex.sort === a[0] ? ex.asc ? ' ↑' : ' ↓' : ''}</button></th>`).join('')}</tr></thead><tbody>${S.map(q => `<tr data-c="${q.c}" ${q.l != null ? `data-loc="${q.l}"` : ''} tabindex="0"><td>${esc(q.n)}</td><td>${fmt(ux, q.o[ex.x])}</td><td>${fmt(uy, q.o[ex.y])}</td></tr>`).join('')}</tbody></table><p class="src">${ex.lv === 'com' ? `Sources: ${C[ex.x][2]}; ${C[ex.y][2]}` : 'Source: ISTAT 2021 census sections, added up by settlement'}</p>`, 'explorer');
}

// ---------------------------------------------------------------- lenses
const QUICK = ['pop', 'ch51', 'income', 'tree'];
function setLens(id) { st.lens = id; View.redraw(); dock(); legend(); save(); }
function dock() {
  $('#quick').innerHTML = `<button data-lens="" aria-pressed="${!st.lens}">${ico('peak')}<span>Terrain</span></button>` + [...new Set([...QUICK, ...(st.lens ? [st.lens] : [])])].slice(-5).map(id => `<button data-lens="${id}" aria-pressed="${st.lens === id}"><span>${lensBy[id].name}</span></button>`).join('');
  $('#picker').innerHTML = `<h3>Lenses</h3>${[...new Set(LENS.map(l => l.group))].map(g => `<h4>${g}</h4><div>${LENS.filter(l => l.group === g).map(l => `<button data-lens="${l.id}" aria-pressed="${st.lens === l.id}">${l.name}</button>`).join('')}</div>`).join('')}`;
  $('#layers').innerHTML = '<h3>Map layers</h3>' + [['res', 'Resources and wonders'], ['names', 'Place names'], ['rivers', 'Rivers'], ['roads', 'Roads and railway'], ['park', 'Parks and reserves'], ['trees', 'Trees, fields and houses']].map(a => `<label><input type="checkbox" data-layer="${a[0]}" ${st.layers[a[0]] ? 'checked' : ''}> ${a[1]}</label>`).join('');
}
function legend() {
  const l = st.lens && lensBy[st.lens], el = $('#legend'); el.hidden = !l; if (!l) return;
  const key = l.cat ? `<div class="key">${l.cat.map(c => `<span><i style="background:${c[1]}"></i>${c[0]}</span>`).join('')}</div>` : l.level === 'pts' ? '' : `<div class="grad" style="background:linear-gradient(90deg,${[0, .2, .4, .6, .8, 1].map(t => ramp(l.ramp, t)).join()})"></div><div class="gl"><span>${fmt(l.unit, l.lo)}</span>${l.mid != null ? `<span>${fmt(l.unit, l.mid)}</span>` : l.log ? `<span>${fmt(l.unit, Math.sqrt(l.lo * l.hi))}</span>` : `<span>${fmt(l.unit, (l.lo + l.hi) / 2)}</span>`}<span>${fmt(l.unit, l.hi)}${l.level === 'hex' ? ' +' : ''}</span></div>`;
  el.innerHTML = `<button class="x" data-lens="" aria-label="Turn lens off">✕</button><h3>${l.name}</h3>${key}<p>${l.desc}</p><p class="src">${l.level === 'com' ? 'One value per comune' : l.level === 'hex' ? 'One value per 500 m tile' : 'INGV catalogue'}</p>`;
}

// ---------------------------------------------------------------- timeline
const turn = $('#year'); let play = 0;
function setYear(y) { st.year = y; turn.value = y; $('#yearlab').textContent = y; topbar(); View.redraw(); }
turn.oninput = () => { stop(); setYear(+turn.value); };
const stop = () => { cancelAnimationFrame(play); play = 0; $('#play').textContent = '▶'; $('#play').setAttribute('aria-label', 'Play 1861 to 2026'); };
$('#play').onclick = () => { if (play) return stop(); let y = st.year >= 2026 ? 1861 : st.year, last = performance.now(); $('#play').textContent = '❚❚'; $('#play').setAttribute('aria-label', 'Pause'); const f = t => { y += (t - last) / 1000 * 14; last = t; setYear(Math.min(2026, Math.floor(y))); if (y >= 2026) return stop(); play = requestAnimationFrame(f); }; play = requestAnimationFrame(f); };
function topbar() { const p = sum(CITIES, c => View.popAt(c, st.year)); $('#yields').innerHTML = YIELDS.map(y => `<button data-yield="${y[0]}" aria-label="${y[1]}" data-tip="${esc(`<h4>${y[1]}</h4><p>The valley's ${y[2]}.</p>`)}">${ico(y[0], y[0])}<b>${y[3](y[0] === 'pop' ? p : VALLEY[y[0]])}</b></button>`).join(''); }
const YADV = { pop: 'ppl', food: 'land', prod: 'eco', gold: 'pros', sci: 'sci', cult: 'cult', faith: 'cult', tour: 'tour' };

// ---------------------------------------------------------------- Almanac and help
const SRC = [
  ['ISTAT', 'Comune boundaries, 1 January 2024', 'istat.it/it/archivio/222527'], ['ISTAT', '2021 census sections: geometry and indicators', 'istat.it/notizia/basi-territoriali-e-variabili-censuarie'], ['ISTAT', 'Population by age and sex, 1 January 2026 (POSAS)', 'esploradati.istat.it'], ['ISTAT', 'Permanent census 2018–2024: education, work, commuting, citizenship, homes', 'esploradati.istat.it'], ['ISTAT', 'Populations at the censuses of 1861–1991 (printed volume, scanned)', 'ebiblio.istat.it'], ['ISTAT', 'Municipal population projections to 2050', 'esploradati.istat.it'], ['ISTAT', 'ASIA register of local business units, 2012–2024', 'esploradati.istat.it'], ['ISTAT', 'Farm stays, bank branches and museums by comune', 'esploradati.istat.it'], ['ISTAT / ACI', 'Road crashes 2001–2025; vehicles 2024', 'esploradati.istat.it'], ['ISTAT', 'Composite fragility index, 2023', 'esploradati.istat.it'],
  ['Ministry of Finance (MEF)', 'Income tax returns by comune, 2012, 2016, 2020 and 2024', 'finanze.gov.it'], ['Ministry of Education (MIM)', 'State schools 2026/27', 'dati.istruzione.it'], ['Regione Toscana', 'Visitor arrivals, nights and beds by comune, 2024', 'dati.toscana.it'], ['ISPRA', 'Landslide and flood hazard by comune (IdroGEO)', 'idrogeo.isprambiente.it'], ['ISPRA / SNPA', 'Land sealed by building, 2025', 'snpambiente.it'], ['INGV', 'Earthquake catalogue since 1985', 'webservices.ingv.it'],
  ['Copernicus / ECMWF', 'ERA5 climate 2016–2025, through Open-Meteo', 'open-meteo.com'], ['ESA', 'WorldCover 10 m land cover, 2021', 'esa-worldcover.org'], ['Mapzen / AWS', 'Terrain Tiles elevation', 'registry.opendata.aws/terrain-tiles'], ['OpenStreetMap contributors', 'Buildings, roads, rivers, parks, churches, castles and more (ODbL), Geofabrik extract of December 2026', 'openstreetmap.org/copyright'], ['Wikidata', 'Monuments and people', 'wikidata.org'],
];
const PEDIA = {
  About: () => `<h2>The Casentino as a strategy map</h2><p>The Casentino is the upper valley of the Arno, in the province of Arezzo. This map draws its 12 comuni the way a Civilization-style game would, using real public data for everything you see.</p><p>The land is divided into ${nf(M.com.filter(c => c >= 0).length)} hexagonal tiles, each 500 m across. Land outside the valley is left in the fog.</p><h3>Which comuni?</h3><p>Ten comuni make up the Casentino proper. Capolona and Subbiano, at the southern gate of the valley, are often counted with it and sometimes with Arezzo. They are included here, so valley totals cover all 12.</p><p>Inspired by <a href="https://karpathy.ai/usaciv/" target="_blank" rel="noopener">usaciv</a>, Andrej Karpathy's map of the United States. The code and data here were made from scratch for the Casentino.</p>`,
  Yields: () => `<h2>Yields</h2><p>Each yield is a real quantity.</p><table class="tb">${YIELDS.map(y => `<tr><td>${ico(y[0], y[0])} ${y[1]}</td><td>${y[2][0].toUpperCase() + y[2].slice(1)}</td><td>${y[3](VALLEY[y[0]])}</td></tr>`).join('')}</table><p>Gold is income rather than GDP, because Italy does not publish GDP for single comuni.</p>`,
  Terrain: () => `<h2>Terrain</h2><p>The type comes from the 10 m satellite pixels inside each tile. The first rule that fits wins.</p><table class="tb">${[[6, 'More than 30% water'], [0, 'More than 20% built up'], [4, 'At least 50% trees, mean height 900 m or more'], [3, 'At least 50% trees, below 900 m'], [1, 'At least 25% crops, and more crops than grass'], [5, 'At least 35% grass or shrub, 1,000 m or higher'], [2, 'At least 35% grass or shrub, below 1,000 m'], [7, 'Anything else']].map(([i, r]) => `<tr><td><i class="sw" style="background:${TERRAIN[i][1]}"></i> ${TERRAIN[i][0]}</td><td>${r}</td><td>${nf(M.t.filter((t, j) => t === i && M.com[j] >= 0).length)} tiles</td></tr>`).join('')}</table><p>Tree shapes are decoration. The data does not say which species grow where.</p>`,
  Districts: () => `<h2>Districts</h2><p>An industry becomes a district when it has at least 20 jobs in the comune and at least 1.5 times its share of jobs in Italy. Each comune shows its four most specialised.</p><p>Three more come from other data: a <b>Preserve</b> when 20% or more of the land is protected, a <b>Holy Site</b> with 3 or more churches per 1,000 residents, and a <b>Campus</b> where there is an upper secondary school.</p>`,
  Wonders: () => `<h2>Wonders</h2><p>A monument is a wonder when it stands in one of the 12 comuni and has entries in at least three Wikimedia projects, according to Wikidata. Villages, stations and war-crime sites are left out. Two natural wonders are added: the source of the Arno and the highest summit inside the valley's comuni.</p><table class="tb">${M.wonders.map(w => `<tr><td>${ico(w.k)} ${esc(w.n)}</td><td>${esc(CITIES[w.c].n)}</td><td>${w.s ? w.s + ' entries' : 'natural'}</td></tr>`).join('')}</table>`,
  Sources: () => `<h2>Sources</h2><table class="tb">${SRC.map(s => `<tr><td>${s[0]}</td><td>${s[1]}</td><td><a href="https://${s[2]}" target="_blank" rel="noopener">${s[2].split('/')[0]}</a></td></tr>`).join('')}</table>`,
  'Read with care': () => `<h2>Read with care</h2><ul><li><b>Population per tile is an estimate.</b> Census sections are exact, but people are placed inside them by the footprint of mapped homes.</li><li><b>Temperature and rain are modelled</b> from 25 ERA5 points. Temperature follows the height of the tile; rain is smoothed.</li><li><b>Lenses with one value per comune</b> colour the whole comune, even where nobody lives.</li><li><b>Years differ</b> between sources. Each chart names its own.</li><li><b>Church, castle and spring counts</b> reflect what volunteers have mapped.</li><li><b>Between censuses</b> the timeline draws a straight line.</li><li><b>One census figure was read by eye:</b> the scan's text layer gives Montemignaio 1,161 residents in 1911, while the printed page says 1,761.</li><li><b>Wonder descriptions</b> were written for this map and are not taken from a dataset.</li></ul>`,
};
function pedia(k = 'About') { $('#modal').hidden = false; $('#modal-in').innerHTML = `<button class="x" data-mclose aria-label="Close">✕</button><nav>${Object.keys(PEDIA).map(p => `<button data-ped="${p}" ${p === k ? 'aria-current="page"' : ''}>${p}</button>`).join('')}</nav><article>${PEDIA[k]()}</article>`; $('#modal .x').focus(); }
function help() { $('#modal').hidden = false; $('#modal-in').innerHTML = `<button class="x" data-mclose aria-label="Close">✕</button><article class="solo"><h2>How to play</h2><table class="tb">${[['Drag, scroll or pinch', 'Move and zoom'], ['Point at a tile', 'See what is really there'], ['Tap a tile on a phone', 'Select it, then open its comune'], ['Click a banner or any land', 'Open its comune'], ['L', 'Next lens'], ['T', 'Back to terrain'], ['A', 'Advisors'], ['E', 'Explorer'], ['/', 'Search'], ['+ and −', 'Zoom'], ['0', 'Whole valley'], ['Esc', 'Close']].map(a => `<tr><td><kbd>${a[0]}</kbd></td><td>${a[1]}</td></tr>`).join('')}</table><p>Use the slider at the bottom to watch the population change from 1861.</p></article>`; $('#modal .x').focus(); }

// ---------------------------------------------------------------- search
const IDX = [...CITIES.map(c => ({ n: c.n, t: 'Comune', go: () => openCity(c.i) })), ...M.locs.map(l => ({ n: l.n, t: `Settlement, ${CITIES[l.c].n}`, go: () => View.fly(l.x, l.y, .11) })), ...M.wonders.map(w => ({ n: w.n, t: 'Wonder', go: () => View.fly(w.x, w.y, .1) })), ...M.sites.filter(s => s.n).map(s => ({ n: s.n, t: RES[s.k][0], go: () => View.fly(s.x, s.y, .12) })), ...LENS.map(l => ({ n: l.name, t: 'Lens', go: () => setLens(l.id) }))];
const plain = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ’']/g, ''); IDX.forEach(i => { i.k = plain(i.n); });
const q = $('#q'), ql = $('#ql'); let qr = [], qi = 0;
function search() { const s = plain(q.value.trim()); qr = s ? IDX.filter(i => i.k.includes(s)).sort((a, b) => b.k.startsWith(s) - a.k.startsWith(s)).slice(0, 9) : []; qi = 0; paintQ(); }
function paintQ() { ql.hidden = !q.value.trim(); ql.innerHTML = qr.map((r, i) => `<button role="option" aria-selected="${i === qi}" data-q="${i}"><b>${esc(r.n)}</b><span>${esc(r.t)}</span></button>`).join('') || '<p>Nothing by that name in the Casentino.</p>'; }
const pickQ = i => { const r = qr[i]; if (!r) return; q.value = ''; ql.hidden = true; q.blur(); r.go(); };
q.oninput = search; q.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); qi = (qi + (e.key === 'ArrowDown' ? 1 : -1) + qr.length) % (qr.length || 1); paintQ(); } else if (e.key === 'Enter') pickQ(qi); else if (e.key === 'Escape') { q.value = ''; ql.hidden = true; q.blur(); e.stopPropagation(); } };

// ---------------------------------------------------------------- wiring
const pop = (id, on) => { for (const p of ['picker', 'layers']) { const s = p === id && (on ?? $('#' + p).hidden); $('#' + p).hidden = !s; $('#btn-' + p).setAttribute('aria-expanded', s); } };
document.addEventListener('click', e => {
  if (!e.target.closest('#map,#tip')) hideTip();
  const t = e.target.closest('button,tr,circle,[data-lens]'); if (!e.target.closest('#picker,#layers,#btn-picker,#btn-layers')) pop(null); if (!e.target.closest('#search')) ql.hidden = true;
  if (e.target.id === 'modal') $('#modal').hidden = true; if (!t) return; const d = t.dataset;
  if (d.lens != null) { setLens(d.lens || null); pop(null); } else if ('close' in d) closePanel(); else if ('mclose' in d) $('#modal').hidden = true;
  else if (d.view) CityView.show(+d.view); else if (d.fly) { const c = CITIES[+d.fly]; View.fly(c.x, c.my, .055); } else if (d.adv) openAdvisor(d.adv); else if (d.yield) openAdvisor(YADV[d.yield]); else if (d.ped) pedia(d.ped); else if (d.q) pickQ(+d.q);
  else if (d.w) { const w = M.wonders[+d.w]; View.fly(w.x, w.y, .09); } else if (d.exlv) { ex.lv = d.exlv; ex.sort = 'y'; openExplorer(); } else if (d.sort) { ex.asc = ex.sort === d.sort ? !ex.asc : d.sort === 'n'; ex.sort = d.sort; openExplorer(); }
  else if (d.loc) { const l = M.locs[+d.loc]; View.fly(l.x, l.y, .09); } else if (d.c) openCity(+d.c);
});
document.addEventListener('change', e => { const d = e.target.dataset; if (d.layer) { st.layers[d.layer] = e.target.checked; View.redraw(); } if (d.ex) { ex[d.ex] = e.target.value; openExplorer(); } });
panel.addEventListener('pointerover', e => { const t = e.target.closest('[data-c]'); const i = t ? +t.dataset.c : null; if (st.hot !== i) hot(i); }); panel.addEventListener('pointerleave', () => hot(null));
$('#btn-council').onclick = () => mode && mode !== 'city' ? closePanel() : openCouncil(); $('#btn-help').onclick = help; $('#btn-pedia').onclick = () => pedia(); $('#btn-picker').onclick = () => pop('picker'); $('#btn-layers').onclick = () => pop('layers');
$('#zin').onclick = () => View.zoom(1.500); $('#zout').onclick = () => View.zoom(1 / 1.500); $('#zhome').onclick = () => View.home(true); $('#brand').onclick = () => { closePanel(); setLens(null); View.home(true); };
$('#city-close').onclick = () => CityView.hide(); $('#city-l').onclick = () => CityView.turn(.3); $('#city-r').onclick = () => CityView.turn(-.3); $('#city-in').onclick = () => CityView.turn(0, 1.300); $('#city-out').onclick = () => CityView.turn(0, 1 / 1.300);
document.addEventListener('keydown', e => {
  if (e.target.matches('input,select') && e.key !== 'Escape') return; if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key; if (k === 'Enter' && e.target.matches('tr[tabindex]')) return e.target.click();
  if (k === 'Escape') { if (!$('#modal').hidden) $('#modal').hidden = true; else if (CityView.open) CityView.hide(); else if (!$('#picker').hidden || !$('#layers').hidden) pop(null); else if (mode) closePanel(); else if (st.lens) setLens(null); return; }
  if (CityView.open) { if (k === 'ArrowLeft') CityView.turn(.2); if (k === 'ArrowRight') CityView.turn(-.2); return; }
  if (k === '/') { e.preventDefault(); q.focus(); } else if (k === 'l' || k === 'L') setLens(LENS[(LENS.findIndex(l => l.id === st.lens) + 1) % LENS.length].id); else if (k === 't' || k === 'T') setLens(null); else if (k === 'a' || k === 'A') openCouncil(); else if (k === 'e' || k === 'E') openExplorer(); else if (k === '?') help(); else if (k === '+' || k === '=') View.zoom(1.400); else if (k === '-') View.zoom(1 / 1.400); else if (k === '0') View.home(true);
});
// the address holds the view, so a copied link opens the same place
let sv = 0; function save() { clearTimeout(sv); sv = setTimeout(() => { try { history.replaceState(null, '', '#' + [`at=${st.x | 0},${st.y | 0},${st.k.toFixed(4)}`, st.lens && 'lens=' + st.lens, mode === 'city' && st.sel != null ? 'comune=' + st.sel : mode && mode !== 'city' && 'panel=' + mode].filter(Boolean).join('&')); } catch { } }, 250); }
View.move = save;
const h = Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
topbar(); dock(); View.home(); if (lensBy[h.lens]) st.lens = h.lens; dock(); legend();
if (h.comune && CITIES[+h.comune]) openCity(+h.comune, false); else if (h.panel === 'council') openCouncil(); else if (h.panel === 'explorer') openExplorer(); else if (h.panel && ADV[h.panel.slice(4)]) openAdvisor(h.panel.slice(4));
if (h.at) { const a = h.at.split(',').map(Number); if (a.every(isFinite)) { [st.x, st.y, st.k] = a; View.change(); } }
$('#loading').remove(); View.start();
