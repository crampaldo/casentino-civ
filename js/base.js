// Shared: data handles, icons, number formats, the column registry and the lens list.
'use strict';
const M = CAS.map, CITIES = CAS.comuni.list, ITALY = CAS.comuni.italy;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sum = (a, f = x => x) => a.reduce((t, x) => t + (f(x) || 0), 0);

// 24 x 24 stroke icons, used both in the page (svg) and on the map (Path2D)
const ICON = {
  castle: 'M5 20V8h3v2.5h2.5V8h3v2.5H16V8h3v12h-5v-4a2 2 0 0 0-4 0v4z',
  monastery: 'M4 20V10h16v10zM7 20v-4a2 2 0 0 1 4 0v4M13 20v-4a2 2 0 0 1 4 0v4M12 3v7M10 5h4',
  church: 'M12 2v6M10 4h4M6 20v-7l6-5 6 5v7zM11 20v-4h2v4',
  museum: 'M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16',
  ruins: 'M4 20h16M6 20V8M5 8h3M10 20v-9M14 20v-6M18 20V6M16 6h4',
  library: 'M12 6C10 4.500 7 4 4 4v14c3 0 6 .5 8 2 2-1.500 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14',
  theatre: 'M5 5h14v7a7 7 0 0 1-14 0zM9 9h1M14 9h1M9 14c1.500 1.500 4.500 1.500 6 0',
  hospital: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
  hut: 'M3 19L12 5l9 14zM10 19v-5h4v5',
  cave: 'M2 19h20M4 19c0-8 3-13 8-13s8 5 8 13M9 19c0-4 1-6 3-6s3 2 3 6',
  waterfall: 'M6 4v12M10 4v10M14 4v12M18 4v10M3 20c2-1.500 4 1 6 0s4-1 6 0 4 1 6 0',
  spring: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  wind: 'M12 11v10M12 11V3M12 11l7 4M12 11l-7 4',
  solar: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600l1.400 1.400M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400',
  hydro: 'M13 2L6 13h5l-1 9 8-12h-5z',
  mill: 'M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0M12 5v14M5 12h14M7 7l10 10M17 7L7 17',
  cement: 'M4 20V10l5 3v-3l5 3V4h5v16z', industry: 'M4 20V10l5 3v-3l5 3V4h5v16z',
  quarry: 'M5 9c4-4 10-4 14 0M12 6v15', wood: 'M8 8h11v8H8M8 8a4 4 0 0 0 0 8 4 4 0 0 0 0-8M8 12h.1M13 11h4',
  beer: 'M6 6h9v14H6zM15 9h3v7h-3M9 9v8M12 9v8',
  zoo: 'M8 16a4 3.500 0 1 0 8 0c0-2-2-4-4-4s-4 2-4 4M6 10v.5M10 6v1M14 6v1M18 10v.5',
  station: 'M6 4h12v12H6zM6 10h12M8 16l-2 4M16 16l2 4M9 13h.1M15 13h.1',
  battle: 'M4 4l12 12M20 4L8 16M14 18l4-4M6 14l4 4M5 19l2-2M19 19l-2-2',
  peak: 'M2 20L9 6l4 8 2-3 7 9z', wine: 'M8 3h8v5a4 4 0 0 1-8 0zM12 12v8M8 20h8',
  olive: 'M5 19C5 10 10 5 19 5c0 9-5 14-14 14zM5 19L14 10',
  pop: 'M6 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 20c0-4 2.500-7 6-7s6 3 6 7M15 5.500a3 3 0 0 1 0 5.500M17 13.500c2.500.8 4 3.300 4 6.500',
  food: 'M12 21V8M12 8c-2-1-3-3 0-6 3 3 2 5 0 6M12 13c-3 0-5-1-5-4 3 0 5 1 5 4M12 13c3 0 5-1 5-4-3 0-5 1-5 4M12 18c-3 0-5-1-5-4 3 0 5 1 5 4M12 18c3 0 5-1 5-4-3 0-5 1-5 4',
  prod: 'M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0M12 3v4M12 17v4M3 12h4M17 12h4M5.600 5.600l2.900 2.900M15.500 15.500l2.900 2.900M18.400 5.600l-2.900 2.900M8.500 15.500l-2.900 2.900',
  gold: 'M5 7c0-1.700 3-3 7-3s7 1.300 7 3-3 3-7 3-7-1.300-7-3zM5 7v5c0 1.700 3 3 7 3s7-1.300 7-3V7M5 12v5c0 1.700 3 3 7 3s7-1.300 7-3v-5',
  sci: 'M9 3h6M10 3v6L5 18c-.8 1.500.2 3 2 3h10c1.800 0 2.800-1.500 2-3l-5-9V3M7.500 15h9',
  cult: 'M5 5h14v7a7 7 0 0 1-14 0zM9 9h1M14 9h1M9 14c1.500 1.500 4.500 1.500 6 0',
  faith: 'M12 3v18M7 8h10', tour: 'M4 8h16v11H4zM9 8V5h6v3M8 8v11M16 8v11',
  layers: 'M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5', search: 'M4 10a6 6 0 1 0 12 0 6 6 0 1 0-12 0M15 15l6 6',
  council: 'M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16', help: 'M9 9a3 3 0 1 1 4 2.800c-1 .5-1 1.200-1 2.200M12 18h.1',
  book: 'M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12M9 8h6', quake: 'M2 12h4l2-6 4 13 3-10 2 3h5',
  tree: 'M12 3l5 7h-3l4 6H6l4-6H7zM12 16v5', shield: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z', home: 'M4 11l8-7 8 7v9h-5v-5h-6v5H4z',
  chart: 'M4 4v16h16M8 16v-4M12 16V8M16 16v-6', eye: 'M2 12c3-5 6-7 10-7s7 2 10 7c-3 5-6 7-10 7s-7-2-10-7zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0', time: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 7v5l3 2',
};
const ico = (k, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k] || ICON.eye}"/></svg>`;

// resources on the map: label, badge colour, zoom (px per km) from which they appear
const RES = {
  castle: ['Castle', '#8a5a3c', 22], monastery: ['Monastery', '#7a4f96', 16], museum: ['Museum', '#7a4f96', 45], ruins: ['Archaeological site', '#8a5a3c', 22], church: ['Church', '#7a4f96', 60],
  library: ['Library', '#2f6f96', 70], theatre: ['Theatre', '#7a4f96', 45], hospital: ['Hospital', '#b23b3b', 22], hut: ['Mountain hut', '#5f7a35', 40], cave: ['Cave', '#5b5b5b', 45], waterfall: ['Waterfall', '#2f7fa5', 30],
  spring: ['Spring', '#2f7fa5', 55], wind: ['Wind turbines', '#4c8a8a', 16], solar: ['Solar farm', '#b98512', 22], hydro: ['Hydro power', '#2f7fa5', 22], mill: ['Watermill', '#8a5a3c', 30], cement: ['Cement works', '#5b5b5b', 16],
  industry: ['Industrial zone', '#5b5b5b', 22], quarry: ['Quarry', '#5b5b5b', 22], wood: ['Sawmill', '#8a5a3c', 22], beer: ['Brewery', '#b98512', 22], zoo: ['Zoo', '#5f7a35', 22], station: ['Railway station', '#39424a', 34],
  battle: ['Battlefield', '#b23b3b', 12], peak: ['Summit', '#5b6b5f', 34], wine: ['Vineyard', '#8c2f55', 30], olive: ['Olive grove', '#6b7d2c', 34],
};
const TERRAIN = [['Town', '#c4ab8d'], ['Farmland', '#d3bd60'], ['Pasture', '#a9be63'], ['Hill woodland', '#6b9f52'], ['Montane forest', '#417a58'], ['High meadow', '#bdc587'], ['Water', '#4a90b8'], ['Mixed country', '#8fae5a']];

// ---------------------------------------------------------------- numbers
const nf = (v, d = 0) => v == null ? '–' : v.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
const short = v => v == null ? '–' : v >= 1e9 ? nf(v / 1e9, 2) + 'bn' : v >= 1e6 ? nf(v / 1e6, v < 1e8 ? 1 : 0) + 'M' : v >= 1e4 ? nf(v / 1e3, v < 1e5 ? 1 : 0) + 'k' : nf(v);
const U = {
  '': [v => nf(v)], '%': [v => nf(v, 1) + '%'], '+%': [v => (v > 0 ? '+' : '') + nf(v, 1) + '%'], '€': [v => '€' + nf(v)], '€M': [v => '€' + short(v)], m: [v => nf(v) + ' m'], km: [v => nf(v, 1) + ' km'],
  mm: [v => nf(v) + ' mm'], '°C': [v => nf(v, 1) + ' °C'], 'x': [v => nf(v, 1)], yr: [v => nf(v, 1) + ' yrs'], y: [v => String(v)],
};
const fmt = (u, v) => v == null ? 'no data' : U[u][0](v);

CITIES.forEach((c, i) => {
  c.i = i; c.jobspc = 100 * c.jobs / c.pop; c.crashpc = 1000 * c.crashes / c.pop;
  c.y = { pop: c.pop, food: c.farmha, prod: c.ind, gold: c.gold, sci: c.grads, cult: c.sites, faith: c.churches, tour: c.nights, _y: c.y };
  c.my = c.y._y;                                    // map y (c.y holds the yields)
});
const YIELDS = [
  ['pop', 'Population', 'residents, 1 January 2026 (ISTAT)', short], ['food', 'Food', 'hectares of cropland seen by satellite (ESA WorldCover 2021)', v => short(v) + ' ha'],
  ['prod', 'Production', 'jobs in industry, energy and construction (ISTAT ASIA 2024)', short], ['gold', 'Gold', 'taxable income declared by residents, 2024 (Ministry of Finance)', v => '€' + short(v)],
  ['sci', 'Science', 'residents with a degree, 2024 (ISTAT census)', short], ['cult', 'Culture', 'castles, museums, libraries, theatres and historic sites (OpenStreetMap)', nf],
  ['faith', 'Faith', 'named churches and monasteries (OpenStreetMap)', nf], ['tour', 'Tourism', 'nights spent by visitors, 2024 (Regione Toscana)', short],
];
const VALLEY = Object.fromEntries(YIELDS.map(([k]) => [k, sum(CITIES, c => c.y[k])]));

// ---------------------------------------------------------------- columns for comuni and localities
const COL = {
  pop: ['Population 2026', '', 'ISTAT POSAS'], ch51: ['Population change since 1951', '+%', 'ISTAT censuses'], ch01: ['Population change since 2001', '+%', 'ISTAT censuses'], peak: ['Most populous census', 'y', 'ISTAT censuses'], dens: ['Residents per km²', 'x', 'ISTAT'],
  area: ['Area, km²', 'x', 'ISTAT boundaries'], meanage: ['Mean age', 'yr', 'ISTAT 2026'], old: ['Aged 65 and over', '%', 'ISTAT 2026'], ageing: ['Over-65s per 100 under-15s', '', 'ISTAT 2026'], forn: ['Foreign residents', '%', 'ISTAT census 2024'],
  income: ['Taxable income per taxpayer', '€', 'MEF 2024'], incgr: ['Income growth 2012–2024, nominal', '+%', 'MEF'], gold: ['Total taxable income', '€M', 'MEF 2024'], emprate: ['Employed, share of over-15s', '%', 'ISTAT census 2024'], unemp: ['Unemployment rate', '%', 'ISTAT census 2024'],
  pens: ['Pensioners, share of over-15s', '%', 'ISTAT census 2024'], jobs: ['Jobs in local businesses', '', 'ISTAT ASIA 2024'], jobspc: ['Jobs per 100 residents', 'x', 'ISTAT ASIA 2024'], firms: ['Business premises', '', 'ISTAT ASIA 2024'], ind: ['Jobs in industry', '', 'ISTAT ASIA 2024'], indpct: ['Industry share of jobs', '%', 'ISTAT ASIA 2024'],
  commute: ['Commuters who leave the comune', '%', 'ISTAT census 2019'], deg: ['Graduates, share of over-9s', '%', 'ISTAT census 2024'], grads: ['Graduates', '', 'ISTAT census 2024'],
  homes: ['Homes', '', 'ISTAT census 2023'], empty: ['Homes with no resident', '%', 'ISTAT census 2023'], cars: ['Cars', '', 'ACI/ISTAT 2024'], carspc: ['Cars per 1,000 residents', '', 'ACI/ISTAT 2024'], oldcars: ['Cars Euro 3 or older', '%', 'ACI/ISTAT 2024'],
  crashes: ['Injury crashes 2016–2025', '', 'ISTAT/ACI'], deaths: ['Road deaths 2016–2025', '', 'ISTAT/ACI'], crashpc: ['Injury crashes per 1,000 residents, 10 yrs', 'x', 'ISTAT/ACI'],
  nights: ['Visitor nights 2024', '', 'Regione Toscana'], arrivals: ['Visitor arrivals 2024', '', 'Regione Toscana'], nightspc: ['Visitor nights per resident', 'x', 'Regione Toscana 2024'], fshare: ['Nights by foreign visitors', '%', 'Regione Toscana 2024'], beds: ['Tourist beds', '', 'Regione Toscana 2024'], agrit: ['Farm stays (agriturismi)', '', 'ISTAT 2019'],
  slide: ['Land at high landslide hazard (P3–P4)', '%', 'ISPRA'], slidepop: ['Residents at high landslide hazard', '%', 'ISPRA'], flood: ['Land at medium flood hazard (P2)', '%', 'ISPRA'], floodpop: ['Residents at medium flood hazard', '%', 'ISPRA'], quakes: ['Earthquakes M2+ since 1985', '', 'INGV'],
  soil: ['Land sealed by building', '%', 'ISPRA/SNPA 2025'], tree: ['Tree cover', '%', 'ESA WorldCover 2021'], crop: ['Cropland', '%', 'ESA WorldCover 2021'], farmha: ['Cropland, hectares', '', 'ESA WorldCover 2021'], prot: ['Protected land', '%', 'OpenStreetMap'], elev: ['Mean elevation', 'm', 'Terrain Tiles'], maxel: ['Highest ground', 'm', 'Terrain Tiles'], temp: ['Mean temperature', '°C', 'ERA5 2016–2025'], rain: ['Rainfall per year', 'mm', 'ERA5 2016–2025'],
  heritage: ['Listed heritage assets', '', 'ISPRA/MiC'], churches: ['Churches and monasteries', '', 'OpenStreetMap'], faithpc: ['Churches per 1,000 residents', 'x', 'OpenStreetMap'], sites: ['Cultural sites', '', 'OpenStreetMap'], waste: ['Unsorted waste per resident, kg', '', 'ISTAT 2023'], minserv: ['Access time to essential services, minutes', 'x', 'ISTAT 2023'], frag: ['Fragility decile (10 = most fragile)', '', 'ISTAT 2023'],
};
const LCOL = { p: ['Residents 2021', ''], e: ['Elevation', 'm'], old: ['Aged 65 and over', '%'], young: ['Under 15', '%'], deg: ['Graduates', '%'], forn: ['Foreign residents', '%'], empty: ['Homes with no resident', '%'], emp: ['Employed, share of 15–64', '%'], single: ['One-person households', '%'] };
const cval = (c, k) => c[k];

// ---------------------------------------------------------------- lenses. Ramps run dark (low) to light (high), one hue each; diverging has a grey middle
const RAMP = {
  blue: ['#12283d', '#1d5a96', '#4f9be6', '#cfe5fd'], orange: ['#33200f', '#8a431a', '#e0732f', '#fbd9b8'], green: ['#12281d', '#24613f', '#57a86b', '#d3efcb'], violet: ['#241a3a', '#57408f', '#957fd8', '#e2dafb'],
  red: ['#321414', '#8a2c2c', '#da6055', '#fbd3c8'], gold: ['#2d230c', '#7d5c12', '#cf9f2c', '#faeab8'], teal: ['#0e2a2c', '#1d6467', '#4aaeab', '#cdf0ea'], div: ['#d2622a', '#e9a57e', '#8b9093', '#7fb3ea', '#2f7fd6'], land: ['#2f5f41', '#8da653', '#c9a865', '#9a7358', '#efe9df'],
};
const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
function ramp(name, t) {
  const r = RAMP[name]; t = clamp(t, 0, 1) * (r.length - 1); const i = Math.min(r.length - 2, t | 0), f = t - i, a = hx(r[i]), b = hx(r[i + 1]);
  return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * f)).join()})`;
}
// [id, name, group, level, column, unit, ramp, what it shows, options]
const LENS = [
  ['pop', 'Population', 'People', 'hex', 'pop', 'x', 'orange', 'Residents per tile. 2021 census sections, spread over real building footprints.', { log: 1 }],
  ['old', 'Over 65', 'People', 'hex', 'old', '%', 'violet', 'Share of residents aged 65 and over, 2021 census. Tiles with fewer than 5 residents are left blank.'],
  ['forn', 'Foreign residents', 'People', 'hex', 'forn', '%', 'teal', 'Share of residents without Italian citizenship, 2021 census.'],
  ['single', 'Living alone', 'People', 'hex', 'single', '%', 'violet', 'Share of households with one person, 2021 census.'],
  ['ch51', 'Change since 1951', 'People', 'com', 'ch51', '+%', 'div', 'Population change from the 1951 census to 2026. The mountain comuni emptied, while Bibbiena, Subbiano and Capolona grew.', { mid: 0 }],
  ['deg', 'Graduates', 'People', 'hex', 'deg', '%', 'blue', 'Share of residents aged 9 and over with a degree, 2021 census.'],
  ['income', 'Income', 'Economy', 'com', 'income', '€', 'gold', 'Taxable income per taxpayer, tax year 2024.'],
  ['incgr', 'Income growth', 'Economy', 'com', 'incgr', '+%', 'gold', 'Growth in taxable income per taxpayer 2012–2024, before inflation.'],
  ['emp', 'Employment', 'Economy', 'hex', 'emp', '%', 'blue', 'Share of residents aged 15–64 in work, 2021 census.'],
  ['jobs', 'Jobs per resident', 'Economy', 'com', 'jobspc', 'x', 'orange', 'Jobs at local business premises per 100 residents, 2024.'],
  ['ind', 'Industry', 'Economy', 'com', 'indpct', '%', 'orange', 'Share of private-sector jobs in industry, energy and construction, 2024.'],
  ['commute', 'Commuters', 'Economy', 'com', 'commute', '%', 'teal', 'Of residents who travel daily for work or study, the share who leave their comune. 2019.'],
  ['nights', 'Visitor nights', 'Economy', 'com', 'nightspc', 'x', 'teal', 'Nights spent by visitors per resident, 2024. Short lets are not counted.'],
  ['fshare', 'Foreign visitors', 'Economy', 'com', 'fshare', '%', 'blue', 'Share of visitor nights spent by guests from abroad, 2024.'],
  ['empty', 'Homes with no resident', 'Places', 'hex', 'empty', '%', 'red', 'Share of homes that are empty or used only by non-residents, such as second homes. 2021 census.'],
  ['soil', 'Land sealed', 'Places', 'com', 'soil', '%', 'red', 'Share of land covered by buildings, roads and other artificial surfaces, 2025.'],
  ['road', 'Away from roads', 'Places', 'hex', 'road', 'm', 'green', 'Straight-line distance from the middle of each tile to the nearest public road.'],
  ['pharm', 'Distance to a pharmacy', 'Places', 'hex', 'pharm', 'km', 'red', 'Straight-line distance to the nearest pharmacy on OpenStreetMap.'],
  ['minserv', 'Essential services', 'Places', 'com', 'minserv', 'x', 'red', "ISTAT's accessibility measure for essential services, in minutes. Higher is further away."],
  ['oldcars', 'Older cars', 'Places', 'com', 'oldcars', '%', 'red', 'Share of registered cars that meet only Euro 3 or an older standard, 2024.'],
  ['faith', 'Churches', 'Places', 'com', 'faithpc', 'x', 'violet', 'Named churches and monasteries per 1,000 residents.'],
  ['elev', 'Elevation', 'Land', 'hex', 'elev', 'm', 'land', 'Mean height above sea level.'],
  ['tree', 'Forest', 'Land', 'hex', 'tree', '%', 'green', 'Share of each tile under trees, from 10 m satellite land cover, 2021.'],
  ['crop', 'Farmland', 'Land', 'hex', 'crop', '%', 'gold', 'Share of each tile under crops, from 10 m satellite land cover, 2021.'],
  ['prot', 'Protected land', 'Land', 'hex', 'prot', '', 'green', 'National park and nature reserves.', { cat: [['Not protected', '#26333a'], ['Reserve or local protected area', '#8fbf6a'], ['National park', '#3f9a63']] }],
  ['temp', 'Temperature', 'Land', 'hex', 'temp', '°C', 'orange', 'Mean air temperature 2016–2025. Modelled: ERA5 values adjusted for the height of each tile.'],
  ['rain', 'Rainfall', 'Land', 'hex', 'rain', 'mm', 'blue', 'Mean yearly rainfall 2016–2025, interpolated from 25 ERA5 points. Local differences are smoothed out.'],
  ['slide', 'Landslide hazard', 'Hazards', 'com', 'slide', '%', 'red', 'Share of land in the high and very high landslide hazard classes (P3–P4).'],
  ['flood', 'Flood hazard', 'Hazards', 'com', 'flood', '%', 'blue', 'Share of land in the medium flood hazard zone (P2).'],
  ['quake', 'Earthquakes', 'Hazards', 'pts', 'quake', '', 'red', 'Earthquakes of magnitude 2 and over since 1985. Larger circles are stronger quakes.'],
  ['frag', 'Fragility', 'Hazards', 'com', 'frag', '', 'red', "ISTAT's composite fragility index, in national tenths. 10 is the most fragile tenth of Italian comuni."],
].map(([id, name, group, level, key, unit, rmp, desc, o = {}]) => ({ id, name, group, level, key, unit, ramp: rmp, desc, ...o }));
for (const l of LENS) {
  const vals = (l.level === 'com' ? CITIES.map(c => c[l.key]) : l.level === 'hex' ? M[l.key].filter((v, i) => M.com[i] >= 0 && v != null && (l.key !== 'pop' || v >= 1)) : [0]).slice().sort((a, b) => a - b);
  l.lo = l.level === 'com' ? vals[0] : vals[vals.length * .02 | 0]; l.hi = l.level === 'com' ? vals[vals.length - 1] : vals[vals.length * .98 | 0];
  if (l.mid != null) { const m = Math.max(Math.abs(l.lo), Math.abs(l.hi)); l.lo = -m; l.hi = m; }
  l.color = v => v == null || (l.key === 'pop' && v < 1) ? null : l.cat ? l.cat[v][1] : ramp(l.ramp, l.log ? Math.log(v / l.lo) / Math.log(l.hi / l.lo) : (v - l.lo) / (l.hi - l.lo || 1));
}
const lensBy = Object.fromEntries(LENS.map(l => [l.id, l]));
const CAT6 = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23'];      // checked for colour-blind separation
const BRANCH = ['Farming', 'Industry & building', 'Shops, hotels, food', 'Transport & IT', 'Finance & professional', 'Public, health, other'];

// Districts: rule published in the Almanac
const DISTRICT = { 'Electrical & electronics': ['Electrical Works', 'hydro'], 'Metal & machinery': ['Forge', 'prod'], 'Cement, stone & glass': ['Stoneworks', 'quarry'], 'Textiles & clothing': ['Weavers’ Quarter', 'layers'], 'Wood & furniture': ['Carpenters’ Yard', 'wood'], 'Paper & printing': ['Paper Mill', 'book'], 'Food & drink': ['Larder', 'food'], 'Plastics & chemicals': ['Chemical Works', 'sci'], 'Other manufacturing': ['Workshops', 'industry'], 'Energy, water & waste': ['Waterworks', 'spring'], Construction: ['Builders’ Yard', 'home'], 'Shops & trade': ['Commercial Hub', 'gold'], Transport: ['Carters’ Yard', 'station'], Hospitality: ['Inns', 'tour'], 'Professional & IT': ['Offices', 'chart'], 'Finance & property': ['Counting House', 'gold'], 'Business services': ['Services Hub', 'council'], 'Health & care': ['Infirmary', 'hospital'], 'Education (private)': ['Schoolhouse', 'book'], 'Arts, sport & personal': ['Entertainment Complex', 'theatre'] };
const districts = c => {
  const d = c.sect.filter(s => s[2] >= 1.5 && s[1] >= 20).sort((a, b) => b[2] - a[2]).slice(0, 4).map(s => ({ n: DISTRICT[s[0]][0], k: DISTRICT[s[0]][1], why: `${nf(s[1])} jobs in ${s[0].toLowerCase()}, ${nf(s[2], 1)} times the national share` }));
  if (c.prot >= 20) d.push({ n: 'Preserve', k: 'tree', why: `${nf(c.prot)}% of the comune is protected land` });
  if (c.faithpc >= 3) d.push({ n: 'Holy Site', k: 'monastery', why: `${c.churches} churches and monasteries, ${nf(c.faithpc, 1)} per 1,000 residents` });
  if (c.schools.some(s => s[1].startsWith('High'))) d.push({ n: 'Campus', k: 'sci', why: 'Home to upper secondary schools' });
  return d;
};
