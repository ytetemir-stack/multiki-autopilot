// Sets for «Бан вживую» (base sets from «Три сердечка»): soft "3D render" look under flat navy-ink characters.
// under flat navy-ink characters, like the reference short. World units: frame is 1080x1920 at zoom 1.
import { clamp, lerp, hash, TAU } from '/core/lib.js';
import { g, push, pop, translate, rotate, scale, shape, fillOnly, stroke, ell, arc, rr, rect, dot, tx, zoom, screenRect, text, W, H, INK } from './toon.js';

const B0 = { boil: 0 };
// gradient in world coordinates
export function lg(x0, y0, x1, y1, stops) {
  const [a, b] = tx(x0, y0), [c, d] = tx(x1, y1); const gr = g.createLinearGradient(a, b, c, d);
  stops.forEach(([o, col]) => gr.addColorStop(o, col)); return gr;
}
export function rg(x, y, r, stops) {
  const [a, b] = tx(x, y); const gr = g.createRadialGradient(a, b, 0, a, b, r * zoom());
  stops.forEach(([o, col]) => gr.addColorStop(o, col)); return gr;
}
const poly = (pts, fill, o = {}) => shape(pts, { lw: 4, line: 'rgba(28,33,70,.55)', boil: .15, ...o, fill });
const flat = (pts, fill) => fillOnly(pts, fill, B0);

export function sky(top = '#7fb3e6', bot = '#d9ecf7', y0 = -1200, y1 = 1100) {
  flat(rect(-2000, y0, 5000, y1 - y0 + 10), lg(0, y0, 0, y1, [[0, top], [1, bot]]));
}
export function clouds(t, y = 120, a = .85) {
  for (let i = 0; i < 4; i++) {
    const x = ((i * 420 + t * 8) % 1900) - 400, yy = y + hash(i) * 160, s = .7 + hash(i + 4) * .6;
    for (const [dx, dy, r] of [[0, 0, 70], [60, -25, 60], [120, 5, 65], [55, 20, 60]]) flat(ell(x + dx * s, yy + dy * s, r * s, r * .8 * s), `rgba(255,255,255,${a})`);
  }
}
function windowPane(x, y, w, h, lit = 0, frame = '#f1efe6') {
  poly(rect(x - 8, y - 8, w + 16, h + 16), frame, { lw: 3 });
  flat(rect(x, y, w, h), lit ? lg(x, y, x, y + h, [[0, '#ffd98a'], [1, '#f2a94a']]) : lg(x, y, x + w, y + h, [[0, '#9cc3e6'], [.5, '#5d86b8'], [1, '#41608f']]));
  if (!lit) flat([[x + w * .1, y + h], [x + w * .45, y], [x + w * .6, y], [x + w * .25, y + h]], 'rgba(255,255,255,.18)');
  stroke([[x + w / 2, y], [x + w / 2, y + h]], 3, { line: frame, boil: 0 }); stroke([[x, y + h * .4], [x + w, y + h * .4]], 3, { line: frame, boil: 0 });
}

// —— panel block entrance (подъезд): the respawn point ——
export function yard(t, o = {}) {
  const night = o.morning ? 0 : 0;
  sky(o.morning ? '#f3c79c' : '#86b9ea', o.morning ? '#fde9cf' : '#dff0fa', -1400, 760);
  clouds(t, -200, .8);
  // building wall (slight perspective: left face + front)
  flat([[-600, -900], [1500, -900], [1500, 1380], [-600, 1380]], lg(0, -900, 0, 1380, [[0, '#e6d3b3'], [1, '#c9b18d']]));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const x = -380 + c * 360, y = -820 + r * 330; if (c === 1 && r >= 2) continue;
    windowPane(x + 20, y, 150, 190, hash(r * 9 + c) > .85 && o.morning ? 1 : 0);
  }
  // panel seams
  for (let r = 0; r < 5; r++) stroke([[-600, -880 + r * 330 + 260], [1500, -880 + r * 330 + 260]], 3, { line: 'rgba(120,95,70,.35)', boil: 0 });
  // entrance: door + canopy
  poly(rect(210, 620, 330, 760), '#a48d6c');
  poly(rect(250, 760, 250, 620), lg(250, 760, 500, 760, [[0, '#7b4b33'], [1, '#5a3424']]), { lw: 5 });
  stroke([[375, 770], [375, 1380]], 4, { line: '#3d241a' });
  dot(470, 1080, 9, '#d4b25b');
  shape(rr(300, 800, 150, 46, 8), { fill: '#2d5ea8', lw: 4 }); // house-number plate
  g.font = '900 30px Nunito';
  // canopy slab
  poly([[150, 690], [600, 690], [640, 740], [110, 740]], lg(0, 690, 0, 740, [[0, '#d8d3c8'], [1, '#a9a297']]), { lw: 5 });
  flat(rect(150, 740, 450, 40), 'rgba(40,30,30,.18)');
  stroke([[140, 740], [140, 1390]], 10, { line: '#5c5f66', boil: 0 }); stroke([[610, 740], [610, 1390]], 10, { line: '#5c5f66', boil: 0 });
  // ground: asphalt with perspective cracks
  flat(rect(-600, 1380, 2200, 900), lg(0, 1380, 0, 2300, [[0, '#8d8f93'], [1, '#5e6066']]));
  flat(rect(-600, 1370, 2200, 40), '#b8b4aa');
  stroke([[-600, 1410], [1600, 1410]], 4, { line: 'rgba(28,33,70,.45)', boil: 0 });
  for (const [a, b] of [[[700, 1600], [820, 1700]], [[820, 1700], [790, 1830]], [[60, 1750], [180, 1690]]]) stroke([a, b], 3, { line: 'rgba(30,30,40,.4)', boil: 0 });
  // bench
  if (!o.noBench) {
    poly(rr(720, 1240, 300, 26, 8), '#c0733b'); poly(rr(720, 1290, 300, 22, 8), '#c0733b');
    stroke([[745, 1312], [745, 1400]], 8, { line: '#3e3f48', boil: 0 }); stroke([[995, 1312], [995, 1400]], 8, { line: '#3e3f48', boil: 0 });
  }
  // tree trunk & crown on the left
  poly(rect(-160, 700, 70, 720), '#7a5434');
  for (const [x, y, r] of [[-120, 560, 230], [-10, 640, 170], [-230, 680, 160]]) poly(ell(x, y, r, r * .9), o.morning ? '#6f9e45' : '#5f9440', { lw: 5 });
  flat(ell(-60, 520, 150, 100), 'rgba(255,255,255,.08)');
}

// —— plain street for the bubble-wrap kids ——
export function street(t) {
  sky('#7fb3e6', '#e3f1fa', -600, 1300);
  clouds(t, 140, .85);
  // receding houses left & right (one-point toward 540,820)
  const VPx = 540, VPy = 820;
  const house = (x0, x1, y0, y1, col, side) => {
    const k = .62;
    const nx0 = lerp(VPx, x0, k), nx1 = lerp(VPx, x1, k);
    poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], col);
    for (let i = 0; i < 2; i++) windowPane(x0 + 40 + i * ((x1 - x0) / 2), y0 + 60, (x1 - x0) / 2 - 80, 130);
    poly([[x0 - 20, y0], [x1 + 20, y0], [(x0 + x1) / 2, y0 - 160]], '#b4523d');
  };
  house(-200, 250, 640, 1280, '#e8c98f'); house(830, 1280, 600, 1280, '#a9c6d8');
  house(250, 420, 760, 1060, '#d9a98a'); house(660, 830, 740, 1060, '#e3d7a6');
  // road
  flat([[-400, 1280], [1480, 1280], [1480, 2300], [-400, 2300]], lg(0, 1060, 0, 2300, [[0, '#7c7f86'], [1, '#4f525a']]));
  flat([[-400, 1280], [1480, 1280], [VPx + 140, 1060], [VPx - 140, 1060]], lg(0, 1060, 0, 1280, [[0, '#9a9ca1'], [1, '#8a8c92']]));
  for (let i = 0; i < 5; i++) { const y = 1100 + i * i * 60 + i * 50, w = 8 + i * 9; flat(rect(540 - w / 2, y, w, 20 + i * 18), '#eeeae0'); }
  // fences
  for (let i = 0; i < 16; i++) { const x = -260 + i * 34; poly(rect(x, 1180 + i * 2, 24, 120), '#f3f0e7', { lw: 3 }); }
  for (let i = 0; i < 16; i++) { const x = 1300 - i * 34; poly(rect(x - 24, 1180 + i * 2, 24, 120), '#f3f0e7', { lw: 3 }); }
}

// —— kitchen ——
export function kitchen(t) {
  flat(rect(-800, -600, 2700, 3200), lg(0, -600, 0, 1500, [[0, '#f4e7c9'], [1, '#e3cfa2']]));
  for (let r = 0; r < 12; r++) for (let c = 0; c < 14; c++) if ((r + c) % 2) flat(rect(-600 + c * 140, 300 + r * 70, 140, 70), 'rgba(255,255,255,.25)');
  windowPane(600, 220, 380, 420);
  flat(rect(560, 640, 470, 30), '#efe9df');
  // fridge left
  poly(rr(-120, 220, 320, 1200, 30), lg(-120, 0, 200, 0, [[0, '#f8f8f5'], [1, '#d7d8d6']]), { lw: 5 });
  stroke([[-90, 620], [170, 620]], 4, { line: 'rgba(28,33,70,.5)', boil: 0 });
  // table
  flat(rect(-800, 1500, 2700, 900), lg(0, 1500, 0, 2300, [[0, '#cfa979'], [1, '#a7804f']]));
  poly([[-100, 1450], [1180, 1450], [1240, 1560], [-160, 1560]], '#e9e3d8');
}

// —— neighbour's room ——
export function room(t) {
  flat(rect(-800, -600, 2700, 3200), lg(0, -600, 0, 1600, [[0, '#9fbf9b'], [1, '#7e9f7a']]));
  for (let i = 0; i < 14; i++) for (let k = 0; k < 12; k++) dot(-500 + i * 120 + (k % 2) * 60, -400 + k * 140, 7, 'rgba(255,255,255,.28)');
  // door frame left
  poly(rect(-40, 180, 360, 1260), '#e9e0cc', { lw: 5 }); flat(rect(10, 230, 260, 1210), lg(10, 0, 270, 0, [[0, '#3a3f52'], [1, '#262a39']]));
  // nightstand right
  poly(rr(720, 1140, 260, 300, 12), '#a2683f', { lw: 5 }); stroke([[720, 1280], [980, 1280]], 4, { line: INK }); dot(850, 1215, 8, '#d9b34e'); dot(850, 1360, 8, '#d9b34e');
  poly(rr(790, 1040, 80, 100, 10), '#e8d8a3'); poly([[760, 1040], [900, 1040], [870, 960], [790, 960]], '#f3e3b0');
  // floor
  flat(rect(-800, 1440, 2700, 900), lg(0, 1440, 0, 2300, [[0, '#b98a5c'], [1, '#875e3a']]));
  for (let i = 0; i < 12; i++) stroke([[540 + (i - 6) * 60, 1440], [540 + (i - 6) * 260, 2300]], 3, { line: 'rgba(70,40,20,.3)', boil: 0 });
  flat(rect(-800, 1430, 2700, 20), '#5b4029');
}

// —— school gym ——
export function gym(t) {
  flat(rect(-800, -800, 2700, 3400), lg(0, -800, 0, 1300, [[0, '#d8e2ea'], [1, '#b9c8d2']]));
  for (let i = 0; i < 4; i++) windowPane(-300 + i * 420, -520, 300, 360);
  flat(rect(-800, 460, 2700, 820), lg(0, 460, 0, 1280, [[0, '#6a9bc4'], [1, '#4c7aa3']]));   // painted lower wall
  // wall bars (шведская стенка)
  for (let i = 0; i < 4; i++) stroke([[-260 + i * 90, 160], [-260 + i * 90, 1290]], 14, { line: '#c58a4a', boil: .2 });
  for (let k = 0; k < 12; k++) stroke([[-270, 210 + k * 92], [10, 210 + k * 92]], 9, { line: '#b37838', boil: .2 });
  // basketball hoop right
  poly(rect(820, 120, 360, 260), '#f2f2ee', { lw: 5 }); poly(rect(930, 240, 140, 110), 'rgba(0,0,0,0)', { line: '#d4452e', lw: 6 });
  stroke(arc(1000, 400, 80, 18, 0, Math.PI, 14), 7, { line: '#d4452e' });
  // floor: varnished planks in perspective
  flat(rect(-800, 1280, 2700, 1100), lg(0, 1280, 0, 2300, [[0, '#e2ab6b'], [1, '#b97b3f']]));
  for (let i = 0; i < 18; i++) stroke([[540 + (i - 9) * 50, 1280], [540 + (i - 9) * 240, 2300]], 3, { line: 'rgba(110,60,20,.25)', boil: 0 });
  stroke([[-800, 1700], [1900, 1700]], 8, { line: '#f5f2e8', boil: 0 });
  flat(ell(540, 1500, 700, 120), 'rgba(255,255,255,.15)');
}

// —— bathroom mirror ——
export function bathroom(t) {
  flat(rect(-800, -800, 2700, 3400), '#cfe4e6');
  for (let r = 0; r < 26; r++) for (let c = 0; c < 18; c++) poly(rect(-400 + c * 110, -600 + r * 110, 106, 106), r % 2 === c % 2 ? '#d8eeef' : '#c4dfe1', { lw: 2, line: 'rgba(80,110,120,.35)' });
}
export function mirrorFrame(x, y, w, h) {
  poly(rr(x - 30, y - 30, w + 60, h + 60, 40), '#e8e4da', { lw: 8 });
}
export function sink(y) {
  poly(rr(80, y, 920, 120, 30), lg(0, y, 0, y + 120, [[0, '#ffffff'], [1, '#d5dadd']]), { lw: 7 });
  poly(rr(480, y - 90, 40, 100, 10), '#c2c8cf', { lw: 5 }); poly(rr(440, y - 100, 140, 30, 10), '#c2c8cf', { lw: 5 });
}

// —— bedroom (day / night) ——
export function bedroom(t, night = 0) {
  const wall = night ? lg(0, -600, 0, 1500, [[0, '#2c3560'], [1, '#1e2546']]) : lg(0, -600, 0, 1500, [[0, '#f0d7a6'], [1, '#d9b47c']]);
  flat(rect(-900, -800, 2900, 3400), wall);
  // window
  if (night) { poly(rect(620, 160, 360, 440), '#3d4675', { lw: 5 }); flat(rect(640, 180, 320, 400), lg(640, 180, 640, 580, [[0, '#0f1633'], [1, '#2b3a6e']])); fillOnly(ell(880, 260, 40, 40), '#f6f0c8', B0); for (let i = 0; i < 9; i++) dot(660 + hash(i) * 280, 200 + hash(i + 3) * 360, 3, '#e8ecff'); }
  else windowPane(640, 180, 320, 400);
  // poster
  poly(rect(-60, 220, 280, 380), night ? '#4a3f6a' : '#e36b52', { lw: 5 });
  // bed: frame with a nasty corner at the front
  poly(rr(-300, 1080, 900, 200, 30), night ? '#3f4f86' : '#6c8fd6', { lw: 6 });  // blanket
  poly(rr(-280, 1020, 300, 110, 40), night ? '#9ea6c8' : '#f5f2ea', { lw: 6 }); // pillow
  poly(rect(-320, 1270, 960, 120), night ? '#4c3a33' : '#8b5a3c', { lw: 6 });
  poly(rect(600, 1250, 70, 330), night ? '#5c463d' : '#9c6744', { lw: 6 });   // the corner post
  flat(rect(-900, 1580, 2900, 900), night ? lg(0, 1580, 0, 2300, [[0, '#2a2f4d'], [1, '#161a30']]) : lg(0, 1580, 0, 2300, [[0, '#b88b5a'], [1, '#8a6038']]));
  flat(rect(-900, 1570, 2900, 18), night ? '#141830' : '#6b4a2e');
  if (night) flat([[640, 580], [960, 580], [1300, 2300], [500, 2300]], 'rgba(170,190,255,.08)');
}

// —— garages ——
export function garages(t, o = {}) {
  sky(o.evening ? '#e99a6d' : '#79aee2', o.evening ? '#f9d3a1' : '#e8f3fa', -900, 900);
  clouds(t, -100, .8);
  // far trees
  for (let i = 0; i < 9; i++) poly(ell(-200 + i * 170, 860 - hash(i) * 50, 120, 110), '#5c8c46', { lw: 4 });
  // garages row
  const cols = ['#8a8f7a', '#7a8796', '#9a7a62', '#86907f', '#8e8598'];
  for (let i = 0; i < 5; i++) {
    const x = -420 + i * 400;
    poly(rect(x, 780, 400, 640), lg(x, 780, x, 1420, [[0, '#c9c3b5'], [1, '#a49d8c']]), { lw: 5 });
    poly(rect(x + 50, 900, 300, 520), cols[i], { lw: 5 });
    for (let k = 0; k < 13; k++) stroke([[x + 60 + k * 22, 905], [x + 60 + k * 22, 1415]], 3, { line: 'rgba(0,0,0,.15)', boil: 0 });
    flat(ell(x + 120 + hash(i) * 150, 1220, 50, 30), 'rgba(140,70,30,.35)');  // rust
    // roof slab (slate)
    poly([[x - 10, 780], [x + 410, 780], [x + 420, 740], [x - 20, 740]], '#6d7178', { lw: 5 });
    for (let k = 0; k < 10; k++) stroke([[x + k * 42, 742], [x + k * 42 + 8, 780]], 2, { line: 'rgba(255,255,255,.2)', boil: 0 });
  }
  // ground: dirt + puddle
  flat(rect(-900, 1420, 2900, 900), lg(0, 1420, 0, 2300, [[0, '#9a8b6e'], [1, '#6e624c']]));
  for (let i = 0; i < 30; i++) dot(-400 + hash(i * 2) * 1900, 1460 + hash(i * 5) * 800, 4 + hash(i) * 5, 'rgba(60,50,40,.35)');
  if (o.puddle !== false) {
    const [px, py] = o.puddleAt || [560, 1720];
    shape(ell(px, py, 260, 60), { fill: lg(px, py - 60, px, py + 60, [[0, '#7fa6c9'], [1, '#4e6f93']]), lw: 4, line: 'rgba(28,33,70,.5)' });
    fillOnly(ell(px - 60, py - 15, 120, 12), 'rgba(255,255,255,.3)', B0);
  }
}

// —— concrete fence (Палыч walks by) ——
export function fence(t) {
  sky('#79aee2', '#e8f3fa', -900, 1000);
  clouds(t, 100, .8);
  for (let i = 0; i < 6; i++) poly(ell(-200 + i * 260, 980, 170, 150), '#6a9a4b', { lw: 4 });
  for (let i = 0; i < 4; i++) {
    const x = -300 + i * 470;
    poly(rect(x, 1000, 460, 420), lg(x, 1000, x, 1420, [[0, '#cfcbc2'], [1, '#aaa69c']]), { lw: 5 });
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) poly(rr(x + 30 + c * 105, 1040 + r * 120, 80, 90, 30), '#bdb8ad', { lw: 3 });
  }
  flat(rect(-900, 1420, 2900, 900), lg(0, 1420, 0, 2300, [[0, '#9a8b6e'], [1, '#6e624c']]));
}

// —— finishing: soft light + vignette (screen space) ——
export function grade(o = {}) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  const v = g.createRadialGradient(W / 2, H * .45, H * .28, W / 2, H * .5, H * .78);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(10,12,30,${o.vig ?? .55})`);
  g.fillStyle = v; g.fillRect(0, 0, W, H);
  if (o.tint) { g.globalCompositeOperation = 'soft-light'; g.fillStyle = o.tint; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
  if (o.flash) { g.fillStyle = `rgba(255,255,255,${o.flash})`; g.fillRect(0, 0, W, H); }
}

// ———————— «Бан вживую» sets ————————
// stairwell landing at night: a stranger's door, a router on a shelf by it
export function landing(t) {
  flat(rect(-900, -800, 2900, 3400), lg(0, -800, 0, 1500, [[0, '#3f5f6e'], [1, '#2c4552']]));
  flat(rect(-900, 900, 2900, 600), lg(0, 900, 0, 1500, [[0, '#2f6e5a'], [1, '#245847']]));   // painted lower wall
  stroke([[-900, 900], [2000, 900]], 5, { line: 'rgba(10,20,30,.4)', boil: 0 });
  // door
  poly(rect(180, 380, 460, 1110), '#5a4030', { lw: 6 });
  poly(rect(215, 410, 390, 1080), lg(215, 0, 605, 0, [[0, '#8a5a3e'], [1, '#6b432e']]), { lw: 5 });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) poly(rr(250 + c * 180, 450 + r * 250, 150, 210, 10), 'rgba(0,0,0,.08)', { lw: 3 });
  dot(560, 960, 14, '#d4b25b'); dot(410, 620, 10, '#cfd6dd');
  // number plate
  shape(rr(360, 300, 100, 56, 8), { fill: '#c8343b', lw: 4 }); 
  // light bulb
  stroke([[540, -400], [540, 60]], 4, { line: '#222', boil: 0 }); fillOnly(ell(540, 110, 60, 70), '#fff3b0', B0);
  flat(ell(540, 110, 300, 300), rg(540, 110, 380, [[0, 'rgba(255,240,170,.35)'], [1, 'rgba(255,240,170,0)']]));
  // floor
  flat(rect(-900, 1490, 2900, 900), lg(0, 1490, 0, 2300, [[0, '#7a7466'], [1, '#4e493f']]));
  for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) poly(rect(-400 + i * 260 + (k % 2) * 130, 1500 + k * 120, 250, 115), k % 2 === i % 2 ? '#6e685b' : '#857e6f', { lw: 2, line: 'rgba(0,0,0,.2)' });
}

// gamer's room at night: monitor glow, posters
export function gamerRoom(t) {
  flat(rect(-900, -800, 2900, 3400), lg(0, -800, 0, 1500, [[0, '#2a2350'], [1, '#1b1738']]));
  for (const [x, y, c] of [[-200, 200, '#6a3fb0'], [820, 260, '#2f7fb0']]) poly(rect(x, y, 260, 360), c, { lw: 5 });
  stroke([[-900, 520], [2000, 520]], 14, { line: '#ff4fd1', boil: 0 }); flat(rect(-900, 500, 2900, 40), 'rgba(255,80,210,.18)');
  // desk + monitor
  poly(rect(-300, 1350, 1700, 60), '#3a3348');
  poly(rr(520, 880, 560, 360, 16), '#15151f', { lw: 6 }); flat(rr(545, 905, 510, 310, 8), lg(545, 905, 1055, 1215, [[0, '#5ad1ff'], [1, '#7a5cff']]));
  flat(ell(800, 1060, 700, 500), rg(800, 1060, 800, [[0, 'rgba(110,170,255,.25)'], [1, 'rgba(110,170,255,0)']]));
  poly(rect(780, 1240, 40, 110), '#15151f');
  flat(rect(-900, 1410, 2900, 900), lg(0, 1410, 0, 2300, [[0, '#2b2540'], [1, '#17142a']]));
}

// panel building facade close: windows by floor, used for "5th floor" ladder gag
export function facade(t, o = {}) {
  sky(o.night ? '#1b2350' : '#86b9ea', o.night ? '#3a4a86' : '#dff0fa', -6000, 1500);
  flat(rect(-500, -6000, 2100, 8000), lg(0, -6000, 0, 2000, [[0, '#d9c6a6'], [1, '#bfa682']]));
  for (let f = 0; f < 6; f++) {
    const y = 1400 - f * 900;   // floor f+1 window top-left y
    for (const x of [-260, 300, 860]) windowPane(x, y - 650, 300, 380, o.night && (f + x) % 3 === 0 ? 1 : 0);
    stroke([[-500, y - 120], [1600, y - 120]], 4, { line: 'rgba(120,95,70,.35)', boil: 0 });
  }
  flat(rect(-900, 1500, 2900, 900), lg(0, 1500, 0, 2300, [[0, '#7c7f86'], [1, '#4f525a']]));
}

// Вован's throne room: pillows throne, LED strip, server-admin vibes
export function throne(t) {
  flat(rect(-900, -800, 2900, 3400), lg(0, -800, 0, 1500, [[0, '#4a2f6e'], [1, '#2f1e4a']]));
  stroke([[-900, 420], [2000, 420]], 14, { line: '#53e0a0', boil: 0 }); flat(rect(-900, 400, 2900, 40), 'rgba(80,230,160,.15)');
  // banner
  poly([[300, 120], [780, 120], [760, 380], [540, 330], [320, 380]], '#e8b84a', { lw: 5 });
  text('АДМИН', 540, 220, { font: '900 70px Nunito', fill: '#7a2a8a' });
  // throne of pillows
  for (const [x, y, rx, ry, c] of [[540, 1080, 330, 380, '#c0406a'], [300, 1330, 170, 140, '#ff8a3a'], [780, 1330, 170, 140, '#3a9ad8'], [540, 1460, 340, 120, '#8a5ad8']]) poly(ell(x, y, rx, ry), c, { lw: 6 });
  flat(rect(-900, 1500, 2900, 900), lg(0, 1500, 0, 2300, [[0, '#5a3f7a'], [1, '#3a2856']]));
}

// hallway of the hero's flat, dark, kitchen door with light leaking under it
export function hallway(t, doorOpen = 0) {
  flat(rect(-900, -800, 2900, 3400), lg(0, -800, 0, 1500, [[0, '#30365e'], [1, '#222846']]));
  for (let i = 0; i < 10; i++) stroke([[-600 + i * 220, -800], [-600 + i * 220, 1500]], 6, { line: 'rgba(255,255,255,.04)', boil: 0 });
  // coat hooks
  stroke([[-200, 520], [300, 520]], 10, { line: '#5a4636', boil: 0 }); poly(rr(-160, 540, 160, 420, 40), '#55607a'); poly(rr(60, 540, 150, 380, 40), '#7a5560');
  // kitchen door (right) with light
  poly(rect(560, 300, 440, 1210), '#4a4258', { lw: 6 });
  poly(rect(590, 330, 380, 1180), lg(590, 0, 970, 0, [[0, '#6a5e7e'], [1, '#544a66']]), { lw: 5 });
  flat(rect(590, 1490, 380, 22), '#ffd98a');
  if (doorOpen > 0) flat([[590, 330], [590 + 380 * doorOpen, 330], [590 + 380 * doorOpen, 1510], [590, 1510]], '#ffd98a');
  dot(640, 960, 12, '#d4b25b');
  flat(rect(-900, 1510, 2900, 900), lg(0, 1510, 0, 2300, [[0, '#3a3046'], [1, '#221c2c']]));
  flat([[590, 1512], [970, 1512], [1400, 2300], [300, 2300]], 'rgba(255,217,138,.14)');
}

// the hero's kitchen at dawn (5:59): window centre, router on the fridge, kettle on the stove
export function kitchen2(t, o = {}) {
  flat(rect(-800, -800, 2700, 3400), lg(0, -800, 0, 1500, [[0, '#f1dcb0'], [1, '#d9bd88']]));
  for (let r = 0; r < 12; r++) for (let c = 0; c < 14; c++) if ((r + c) % 2) flat(rect(-600 + c * 140, 560 + r * 70, 140, 70), 'rgba(255,255,255,.22)');
  // window (frame drawn by caller-side helper so a face can sit outside)
  windowDawn(270, 120, 540, 640, o.open ?? 0);
  flat(rect(230, 760, 620, 30), '#efe9df');
  // fridge left with router on top
  poly(rr(-330, 420, 360, 1100, 30), lg(-330, 0, 30, 0, [[0, '#f8f8f5'], [1, '#d7d8d6']]), { lw: 5 });
  stroke([[-300, 820], [0, 820]], 4, { line: 'rgba(28,33,70,.5)', boil: 0 });
  // stove right
  poly(rr(860, 980, 420, 540, 16), '#e8e6e0', { lw: 5 }); flat(rect(880, 1000, 380, 30), '#2e313a');
  // table
  flat(rect(-800, 1520, 2700, 900), lg(0, 1520, 0, 2300, [[0, '#b98a5c'], [1, '#875e3a']]));
}
export function windowDawn(x, y, w, h, open = 0) {
  poly(rect(x - 14, y - 14, w + 28, h + 28), '#f1efe6', { lw: 5 });
  flat(rect(x, y, w, h), lg(x, y, x, y + h, [[0, '#6f7fc0'], [.6, '#f4a77a'], [1, '#ffd59a']]));
  // far houses
  for (let i = 0; i < 4; i++) flat(rect(x + 20 + i * 130, y + h * .55 - hash(i) * 120, 110, 400), 'rgba(60,50,90,.55)');
  stroke([[x + w / 2, y], [x + w / 2, y + h]], 8, { line: '#f1efe6', boil: 0 });
  stroke([[x, y + h * .35], [x + w, y + h * .35]], 8, { line: '#f1efe6', boil: 0 });
}

// ———————— «Холодильник на 20 открытий» ————————
// home kitchen: window with curtains at right (flutter = draught), cabinets, floor. night = 0..1
export function fkitchen(t, o = {}) {
  const n = o.night ?? 0;
  flat(rect(-900, -800, 2900, 3400), n ? lg(0, -800, 0, 1500, [[0, '#2c3560'], [1, '#1e2546']]) : lg(0, -800, 0, 1500, [[0, '#f4e2bb'], [1, '#e1c690']]));
  for (let r = 0; r < 10; r++) for (let c = 0; c < 16; c++) if ((r + c) % 2) flat(rect(-700 + c * 120, 780 + r * 70, 120, 70), n ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.25)');
  // upper cabinets
  for (let i = 0; i < 3; i++) poly(rr(-620 + i * 250, 240, 230, 380, 14), n ? '#3a3f66' : '#8fb7a8', { lw: 5 });
  // window
  const wx = 560, wy = 260, ww = 420, wh = 520;
  poly(rect(wx - 14, wy - 14, ww + 28, wh + 28), n ? '#4a5280' : '#f1efe6', { lw: 5 });
  flat(rect(wx, wy, ww, wh), n ? lg(wx, wy, wx, wy + wh, [[0, '#0f1633'], [1, '#2b3a6e']]) : lg(wx, wy, wx, wy + wh, [[0, '#9cc3e6'], [1, '#d7ecf7']]));
  if (n) { fillOnly(ell(wx + 320, wy + 110, 36, 36), '#f6f0c8', B0); for (let i = 0; i < 8; i++) dot(wx + 20 + hash(i) * 380, wy + 20 + hash(i + 3) * 300, 3, '#e8ecff'); }
  else for (let i = 0; i < 5; i++) flat(rect(wx + 10 + i * 85, wy + wh * .6 - hash(i) * 120, 70, 400), 'rgba(90,110,150,.35)');
  if (o.snow) for (let i = 0; i < 30; i++) { const sx = wx + ((hash(i) * ww + t * 20) % ww), sy = wy + ((hash(i + 9) * wh + t * 90) % wh); dot(sx, sy, 4, '#ffffff'); }
  stroke([[wx + ww / 2, wy], [wx + ww / 2, wy + wh]], 6, { line: n ? '#4a5280' : '#f1efe6', boil: 0 });
  // curtains: flutter sways them inward
  const f = o.flutter ?? 0;
  for (const side of [0, 1]) {
    const x0 = side ? wx + ww + 30 : wx - 30, dir = side ? -1 : 1, sw = Math.sin(t * 9 + side) * 40 * f + 70 * f;
    poly([[x0, wy - 40], [x0 + dir * (110 + sw), wy - 40], [x0 + dir * (90 + sw * 1.6), wy + wh + 60], [x0 + dir * (sw * .8), wy + wh + 80]], n ? '#6b5a8a' : '#f2c7c7', { lw: 4 });
  }
  stroke([[wx - 60, wy - 40], [wx + ww + 60, wy - 40]], 10, { line: '#9a7a5a', boil: 0 });
  // counter under the window
  poly(rect(420, 840, 700, 40), n ? '#5a5f80' : '#efe9df', { lw: 4 });
  poly(rect(440, 880, 660, 700), n ? '#343a60' : '#9fc2b4', { lw: 4 });
  // floor
  flat(rect(-900, 1580, 2900, 900), n ? lg(0, 1580, 0, 2300, [[0, '#2a2f4d'], [1, '#161a30']]) : lg(0, 1580, 0, 2300, [[0, '#c99a66'], [1, '#93683e']]));
  flat(rect(-900, 1570, 2900, 16), n ? '#141830' : '#6b4a2e');
  if (n) flat([[wx, wy + wh], [wx + ww, wy + wh], [wx + ww + 300, 2300], [wx - 400, 2300]], 'rgba(170,190,255,.07)');
}
// the festive table (front), with a cloth
export function table(t, o = {}) {
  poly(rr(o.x ?? 100, o.y ?? 1500, o.w ?? 900, 60, 12), o.night ? '#7a6aa0' : '#f4f1ea', { lw: 5 });
  poly(rect((o.x ?? 100) + 20, (o.y ?? 1500) + 60, (o.w ?? 900) - 40, 300), o.night ? '#5a4c80' : '#e44b3f', { lw: 5 });
}
