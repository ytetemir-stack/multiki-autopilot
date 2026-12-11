import { clamp, lerp, seg, ss, eo, back, hash, TAU } from '/core/lib.js';
import { W, H, init, frame, g, push, pop, translate, rotate, scale, shape, fillOnly, stroke, ell, arc, rr, rect, dot, text, screenRect, reset, spline, tx, noodle } from './toon.js';
import { person, fridge, cat, olivier, cake, holodets, spoon, camcorder, PAL } from './chars.js';
import * as Wd from './worlds.js';
import { DUR, CUT, q, VO, SHOTS, shotAt, T, CUES } from './story.js';

init(document.getElementById('c'));
const Q = new URLSearchParams(location.search);
const J = async f => { try { const r = await fetch(f); if (r.ok) return await r.json(); } catch (e) { } return null; };
const LINES = await J('lines.json'), DURS = (await J('voices/dur.json')) || {}, LIPS = (await J('voices/lips.json')) || {}, WORDS = (await J('voices/words.json')) || {};
const LINE = Object.fromEntries(LINES.map(l => [l.id, l]));
const vdur = id => DURS[id] ?? LINE[id].text.length * .07;
const wt = (id, pre, k = 0, end = false) => {
  const ws = (WORDS[id] || []).filter(w => w.w.toLowerCase().replace(/[^а-яё0-9]/g, '').startsWith(pre));
  const w = ws[k]; return w ? VO[id] + (end ? w.t1 : w.t0) : VO[id] + 1;
};
const B = {
  rule20: wt('n01', 'двадцать'), lock: wt('n01', 'замок'),
  minus1: wt('n02', 'минус'), kot: wt('n02', 'кот'), sidit: wt('n02', 'сидит'), minus2: wt('n02', 'минус', 1),
  five: wt('n03', 'пять'), someone: wt('n03', 'кто'),
  seven: wt('n04', 'семь'), c19: wt('n04', 'девятнадцать'), oliv: wt('n04', 'оливье'), tort: wt('n04', 'торт'), holo: wt('n04', 'холодец'), guests: wt('n04', 'гости'), one: wt('n04', 'одно'),
  trog: wt('d02', 'трогает'), hol: wt('d02', 'холодильник'),
  camera: wt('n05', 'камеру'), three: wt('n05', 'три'), eto: wt('n05', 'это'), pij: wt('n05', 'пижаме'), lozh: wt('n05', 'ложкой'),
  open1: wt('n06', 'открыли'), vyn: wt('n06', 'вынесли'), c20: wt('n06', 'двадцать'), night: wt('n06', 'ночью'), notNeed: wt('n06', 'холодильник'), vse: wt('n06', 'всё', 1),
};
console.log(JSON.stringify(B));
function cam(cx, cy, z, shake = 0, t = 0) {
  reset(); translate(W / 2, H / 2);
  if (shake) { const f = Math.floor(t * 24); translate((hash(f) - .5) * shake * 2, (hash(f + 77) - .5) * shake * 2); }
  scale(z); translate(-cx, -cy);
}
function talk(t, who) {
  const tq = q(t);
  for (const [id, t0] of Object.entries(VO)) {
    if (LINE[id].who !== who) continue;
    if (tq >= t0 && tq < t0 + vdur(id)) {
      const k = Math.floor((tq - t0) * 24), lp = LIPS[id];
      return { o: lp ? (lp.o[k] ?? 0) : .5, talking: true };
    }
  }
  return { o: 0, talking: false };
}
const blinking = (t, k = 0) => { const ph = (q(t) + k * 3.1) % 3.4; return ph >= 0 && ph < .16; };
const gait = (t, amp = 30, rate = 13, ph = 0) => { const s = Math.sin(t * rate + ph); return { legL: [s * amp, Math.min(0, s * amp * .6)], legR: [-s * amp, Math.min(0, -s * amp * .6)] }; };
const bob = (t, rate = 13) => -Math.abs(Math.sin(t * rate)) * 10;
function P(t, kind, x, y, s, o = {}) {
  const who = o.who;
  const m = who ? talk(t, who) : { talking: false };
  const mouth = m.talking ? { ...(o.mouth || {}), o: Math.max(m.o, o.mouth?.o ?? 0), sealed: false, wavy: false } : o.mouth;
  person({ t, kind, x, y, s, blink: !o.closed && blinking(t, hash(x) * 5), ...o, mouth });
}
// head centre of a standing person
const headY = (y, s, kind = 'hero') => y - (kind === 'vovan' ? 256 : kind === 'babulya' ? 290 : 284) * s;
// arm target in world coords → arm.h relative to the shoulder
const reach = (x, y, s, px, py, side = 1, bend = 10, kind = 'hero') => ({ h: [(px - x) / s - side * 78 * (kind === 'babulya' ? 1.3 : kind === 'vovan' ? .9 : 1) * .82, (py - y) / s + (kind === 'vovan' ? 160 : 175)], bend });

// comic sound word
function boom(str, x, y, t, t0, o = {}) {
  const u = t - t0; if (u < 0 || u > (o.d ?? .9)) return;
  const p = back(seg(u, 0, .14), 2.4), a = 1 - seg(u, (o.d ?? .9) - .2, o.d ?? .9);
  reset(); g.globalAlpha = a; push(); translate(x, y); rotate(o.rot ?? -.12); scale(p * (o.s ?? 1));
  const n = 14; const star = []; for (let i = 0; i < n * 2; i++) { const r = i % 2 ? 120 : 175, an = i / (n * 2) * TAU; star.push([Math.cos(an) * r * 1.35 * (o.wide ?? 1), Math.sin(an) * r * .8]); }
  if (!o.noStar) shape(star, { fill: o.bg ?? '#fff3a8', lw: 7 });
  text(str, 0, 6, { font: `900 ${o.size ?? 92}px Nunito`, fill: o.fill ?? '#ff4a5a', outlineW: 16 });
  pop(); g.globalAlpha = 1;
}
// speech bubble (screen space)
function bubble(str, x, y, t, t0, t1, o = {}) {
  if (t < t0 || t > t1) return;
  const p = back(seg(t, t0, t0 + .15), 2.2);
  reset(); push(); translate(x, y); scale(p); rotate(o.rot ?? .04);
  g.font = `900 ${o.size ?? 64}px Nunito`; const w = g.measureText(str).width + 70;
  shape([...rr(-w / 2, -60, w, 120, 50)], { fill: '#ffffff', lw: 7 });
  shape([[o.tail ?? -40, 55], [(o.tail ?? -40) + 40, 55], [(o.tail ?? -40) - 20, 120]], { fill: '#ffffff', lw: 7 });
  fillOnly(rect(-w / 2 + 20, 40, w - 40, 22), '#ffffff', { boil: 0 });
  text(str, 0, 4, { font: `900 ${o.size ?? 64}px Nunito`, fill: o.fill ?? '#1c2146' });
  pop();
}
// HUD counter pill (screen space)
function pill(label, val, x, y, t, t0, o = {}) {
  if (t < t0) return;
  const p = back(seg(t, t0, t0 + .15), 2.5), bump = o.bumpAt != null && t >= o.bumpAt ? 1 + .25 * Math.exp(-(t - o.bumpAt) * 8) : 1;
  reset(); push(); translate(x, y); scale(p * bump); rotate(o.rot ?? -.03);
  g.font = '900 64px Nunito'; const w = g.measureText(label + ' ' + val).width + 80;
  shape(rr(-w / 2, -58, w, 116, 58), { fill: o.bg ?? '#1c2146', lw: 7, line: '#0c0e1c' });
  text(label, -w / 2 + 40 + g.measureText(label).width / 2, 2, { font: '900 64px Nunito', fill: '#ffffff' });
  text(val, w / 2 - 40 - g.measureText(String(val)).width / 2, 2, { font: '900 64px Nunito', fill: '#ffd23f' });
  pop();
}
function clock(str, x, y, s = 1, col = '#ff4a5a') {
  push(); translate(x, y); scale(s);
  shape(rr(-150, -70, 300, 140, 20), { fill: '#1d1f28', lw: 6 });
  text(str, 0, 6, { font: '900 96px PT Mono', fill: col });
  pop();
}
function sepia() {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,.75)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(255,170,90,.7)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
}
const night = (a = .2) => { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(20,30,90,${a})`; g.fillRect(0, 0, W, H); };
// flashlight cone from (x,y) toward (tx,ty), world space
function torch(x, y, tx_, ty_) {
  const a = Math.atan2(ty_ - y, tx_ - x), L = Math.hypot(tx_ - x, ty_ - y);
  push(); translate(x, y); rotate(a);
  fillOnly([[0, -14], [L, -L * .32], [L, L * .32], [0, 14]], 'rgba(255,240,170,.22)', { boil: 0 });
  shape(rr(-50, -14, 60, 28, 8), { fill: '#3a3f4c', lw: 5 });
  pop();
}


// —— subtitles: short uppercase word groups; numbers as digits (yellow) ——
const MERGE = [['двадцать', 'первый', '21-й'], ['тридцать', 'первое', '31']];
const DIGIT = { 'двадцать': '20', 'двадцати.': '20.', 'девятнадцать.': '19.', 'пять.': '5.', 'семь': '7', 'восемь.': '8.', 'три': '3', 'один.': '1.', 'два.': '2.', 'одно': '1' };
const HL = /^(\d|замок|сквозняк|я\.)/i;
const SUBS = [];
for (const [id, t0] of Object.entries(VO)) {
  let ws = (WORDS[id] || []).map(w => ({ ...w, t0: t0 + w.t0, t1: t0 + w.t1 }));
  for (let i = 0; i < ws.length - 1; i++) for (const [a, b, d] of MERGE) {
    const x = ws[i].w.toLowerCase(), y = ws[i + 1].w.toLowerCase().replace(/[^а-яё]/g, '');
    if (x === a && y === b) { const tail = ws[i + 1].w.replace(/[а-яёА-ЯЁ]/g, ''); ws.splice(i, 2, { w: d + tail, t0: ws[i].t0, t1: ws[i + 1].t1 }); }
  }
  ws = ws.map(w => ({ ...w, w: DIGIT[w.w.toLowerCase()] ? (w.w[0] === w.w[0].toUpperCase() && isNaN(+DIGIT[w.w.toLowerCase()][0]) ? DIGIT[w.w.toLowerCase()] : DIGIT[w.w.toLowerCase()]) : w.w }));
  let cur = [];
  const flush = () => { if (cur.length) { SUBS.push({ id, words: cur, t0: cur[0].t0 }); cur = []; } };
  for (const w of ws) {
    const len = cur.map(c => c.w).join(' ').length + w.w.length;
    if (cur.length && (cur.length >= 3 || len > 17)) flush();
    cur.push(w);
    if (/[.!?…»]$/.test(w.w) || (/[,:—]$/.test(w.w) && !/\d:\d/.test(w.w) && cur.map(c => c.w).join(' ').length > 6)) flush();
  }
  flush();
}
SUBS.forEach((s, i) => {
  const nx = SUBS[i + 1];
  const end = s.words.at(-1).t1 + .45;
  s.t1 = nx && nx.t0 < end + .3 ? Math.min(nx.t0, end + .3) : end;
  s.text = s.words.map(w => w.w).join(' ').replace(/[—]$/, '').replace(/ —$/, '').toUpperCase();
  s.hl = s.words.some(w => HL.test(w.w.replace(/[«»]/g, '')));
});
for (const s of SUBS) if (s.t1 > CUT) s.t1 = CUT;
function subs(t) {
  const s = SUBS.find(s => t >= s.t0 && t < s.t1); if (!s) return;
  reset(); g.setTransform(1, 0, 0, 1, 0, 0);
  const font = '900 68px Nunito'; g.font = font;
  let lines = [s.text];
  if (g.measureText(s.text).width > 900) { const k = s.text.lastIndexOf(' ', Math.floor(s.text.length / 2) + 3); lines = [s.text.slice(0, k), s.text.slice(k + 1)]; }
  const p = back(seg(t, s.t0, s.t0 + .1), 2);
  push(); translate(540, 1570); scale(.85 + .15 * p);
  lines.forEach((l, k) => text(l, 0, (k - (lines.length - 1) / 2) * 78, { font, fill: s.hl ? '#ffd23f' : '#ffffff', outlineW: 15, outlineCol: '#0c0e1c' }));
  pop();
}

const sc = {};
const FX = 250, FY = 1600, FS = .8;            // fridge placement
const FH = 1120 * FS;                          // fridge height in world units
const DISP = [FX - 20 * FS, FY - (1120 - 470) * FS];   // counter display centre
const PJ = { jacket: '#9bb8ee', jacketS: '#7a97d0', hairCol: PAL.heroHair };
const DADO = { glasses: 1 };
const F = (t, o = {}) => fridge(FX, FY, FS, { t, ...o });
const sleepArms = { armR: { h: [150, -40], bend: 0 }, armL: { h: [150, -60], bend: 0 } };
function label(str, x, y, t, t0, o = {}) {
  if (t < t0 || (o.t1 != null && t > o.t1)) return;
  reset(); push(); translate(x, y); rotate(o.rot ?? -.04); scale(back(seg(t, t0, t0 + .15), 2.4) * (o.s ?? 1));
  text(str, 0, 0, { font: `900 ${o.size ?? 96}px Nunito`, fill: o.fill ?? '#ffd23f', outlineW: 18, outlineCol: '#0c0e1c' });
  pop();
}
function garland(t) {
  for (let i = 0; i < 16; i++) { const x = -560 + i * 48, y = 230 + Math.sin(i * .9) * 14; dot(x, y, 11, ['#ff3b4e', '#ffd23f', '#38e07a', '#6aa6ff'][(i + Math.floor(t * 3)) % 4]); }
}
function calendar(x, y, str, s = 1) {
  push(); translate(x, y); scale(s);
  shape(rr(-90, -100, 180, 200, 12), { fill: '#ffffff', lw: 6 }); fillOnly(rr(-90, -100, 180, 60, 12), '#e44b3f', { boil: 0 });
  text(str[0], 0, -68, { font: '900 34px Nunito', fill: '#fff' }); text(str[1], 0, 30, { font: '900 96px Nunito', fill: '#1c2146' });
  pop();
}
function crumbs(x0, x1, y, n = 9) { for (let i = 0; i < n; i++) dot(lerp(x0, x1, i / (n - 1)) + (hash(i) - .5) * 30, y + (hash(i + 4) - .5) * 30, 6, '#f3e29a'); }
const nightVision = () => {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,1)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(120,255,140,1)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'screen'; g.fillStyle = 'rgba(20,60,20,.5)'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  for (let y = 0; y < H; y += 8) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, y, W, 3); }
};

// 1. the rule: 20 openings a day, the 21st locks it till midnight
sc.hook = (t, tq) => {
  cam(lerp(480, 380, ss(seg(t, 0, 5.9))), lerp(1250, 1180, ss(seg(t, 0, 5.9))), lerp(1.0, 1.15, ss(seg(t, 0, 5.9))));
  Wd.fkitchen(t);
  const locked = tq >= B.lock;
  F(t, { n: locked ? 20 : 0, bumpAt: locked ? B.lock : null, lock: locked, lockIn: ss(seg(tq, B.lock, B.lock + .2)), magnets: [[-120, -980, '#ff5a7a'], [110, -1040, '#6aa6ff']] });
  P(t, 'hero', 730, 1640, 1.2, { look: [-.8, -.2], brow: .3, mouth: { sm: 0 }, armL: { h: [60, 40], bend: 20 } });
  pill('ОТКРЫТИЙ В ДЕНЬ:', 20, 540, 240, t, B.rule20, { bumpAt: B.rule20 });
  label('21-Й = ЗАМОК', 540, 400, t, B.lock - .5, { size: 84, fill: '#ff3b4e' });
  boom('КЛАЦ!', 560, 900, t, B.lock, { s: .6, fill: '#6a7a8a' });
  Wd.grade({ vig: .45 });
};
// 2. dad opens it just to look
sc.dad = (t, tq) => {
  const opn = tq >= 6.4 && tq < 8.4;
  cam(430, 1200, 1.12);
  Wd.fkitchen(t);
  F(t, { n: tq >= B.minus1 ? 1 : 0, bumpAt: B.minus1, open: opn ? ss(seg(tq, 6.4, 6.7)) : 0, items: { bowl: 1, holo: 1 } });
  if (opn) fillOnly(ell(560, 1250, 300, 380), 'rgba(255,240,170,.18)', { boil: 0 });
  P(t, 'dad', 600, 1660, 1.15, { ...DADO, face: -1, look: [1, -.1], lid: .5, brow: .1, mouth: { sm: 0 }, armR: opn ? { h: [-40, 10], bend: 10 } : undefined });
  pill('МИНУС', 1, 540, 240, t, B.minus1, { bumpAt: B.minus1, bg: '#c0406a' });
  Wd.grade({ vig: .45 });
};
// 3. the cat opens it itself and sits inside
sc.cat = (t, tq) => {
  const op = ss(seg(tq, 11.0, 11.3)), inside = tq >= 11.35;
  cam(360, 1250, lerp(1.1, 1.25, seg(t, 9.4, 14.1)));
  Wd.fkitchen(t);
  F(t, { n: 1, open: op, items: { holo: 1 }, cat: inside });
  if (!inside) {
    const u = ss(seg(tq, 10.6, 11.35));
    cat({ x: lerp(620, FX, u), y: lerp(1600, 1600 - 290, u) - Math.sin(u * Math.PI) * 260, s: .9, t, look: [-1, -.4], face: 1 });
  }
  if (inside) { fillOnly(ell(FX, 1250, 260, 360), 'rgba(170,220,255,.15)', { boil: 0 }); for (let i = 0; i < 3; i++) text('❄', FX - 120 + i * 120, 980 - ((tq * 40 + i * 30) % 80), { font: '700 50px Nunito', fill: '#cfe8ff' }); }
  boom('ВЖУХ!', 640, 900, t, 11.0, { s: .55, fill: '#3a7ac4' });
  pill('МИНУС', 2, 540, 240, t, B.minus2, { bumpAt: B.minus2, bg: '#c0406a' });
  Wd.grade({ vig: .45 });
};
// 4. every morning the counter already says 5
sc.morning = (t, tq) => {
  cam(lerp(420, 330, ss(seg(t, 14.1, 18.1))), lerp(1260, 1120, ss(seg(t, 14.1, 18.1))), lerp(1.05, 1.35, ss(seg(t, 14.1, 18.1))));
  Wd.fkitchen(t);
  crumbs(FX + 140, 640, 1620);
  F(t, { n: 5, bumpAt: B.five });
  const shock = tq >= B.five;
  P(t, 'kid', 720, 1640, 1.2, { ...PJ, look: [-.9, -.5], eyeS: shock ? 1.35 : .9, lid: shock ? 0 : .5, brow: shock ? .8 : .1, mouth: shock ? { o: .3 } : { wavy: true } });
  reset(); clock('07:00', 840, 300, .7, '#ffd23f');
  label('?', 330, 520, t, B.someone, { size: 220, fill: '#ff3b4e', rot: .15 });
  Wd.grade({ vig: .5 });
};
// 5. dad: "it's the draught"
sc.draught = (t, tq) => {
  cam(700, 1150, 1.45);
  Wd.fkitchen(t, { flutter: 1 });
  P(t, 'dad', 720, 1660, 1.15, { ...DADO, who: 'dad', look: [.2, .5], lid: .5, brow: .1, mouth: { sm: -.1 }, armR: { h: [-40, -90], bend: -40 }, armL: { h: [40, -90], bend: 40 } });
  const px = 720, py = 1660 - 175 * 1.15 + 20;
  shape(rr(px - 45, py - 70, 90, 130, 12), { fill: '#1d1f28', lw: 5 }); fillOnly(rr(px - 37, py - 62, 74, 114, 6), '#8fd0ff', { boil: 0 });
  Wd.grade({ vig: .5 });
};
// 6. Dec 31, 19:00, 19/20
sc.nye = (t, tq) => {
  const pushIn = ss(seg(tq, B.c19 - .3, B.c19 + .4));
  cam(lerp(480, DISP[0], pushIn), lerp(1200, DISP[1] + 40, pushIn), lerp(1.0, 2.4, pushIn), tq > B.c19 && tq < B.c19 + .3 ? 8 : 0, t);
  Wd.fkitchen(t, { night: .0, snow: 1 });
  push(); translate(0, 0); garland(t); pop();
  F(t, { n: 19, bumpAt: B.c19, magnets: [[-120, -980, '#ff5a7a'], [110, -1040, '#6aa6ff']] });
  calendar(490, 520, ['ДЕКАБРЬ', '31'], .6);
  P(t, 'kid', 720, 1640, 1.2, { kind: 'hero', look: [-.9, -.3], brow: .7, worry: 1, sweat: tq > B.c19, mouth: { wavy: true } });
  Wd.grade({ vig: .55, tint: 'rgba(120,140,255,.25)' });
  reset(); clock('19:00', 540, 380, .8, '#ff3b4e');

};
// 7. x-ray: olivier, cake, aspic; guests at 8; one opening for everything
sc.inside = (t, tq) => {
  cam(FX, 1150, 1.55);
  Wd.fkitchen(t, { snow: 1 });
  fridge(FX, FY, FS, { t, open: .001, items: {} });
  // x-ray: draw the closed door semi-transparent over the interior
  push(); translate(FX, FY); scale(FS);
  const pop_ = (t0) => back(seg(tq, t0, t0 + .18), 2.6);
  if (tq >= B.oliv) { push(); translate(-80, -1120 + 590); scale(pop_(B.oliv)); olivier(0, 0, 1.0); pop(); }
  if (tq >= B.tort) { push(); translate(90, -1120 + 590); scale(pop_(B.tort)); cake(0, 0, .85); pop(); }
  if (tq >= B.holo) { push(); translate(0, -1120 + 840); scale(pop_(B.holo)); holodets(0, 0, 1.0, t); pop(); }
  pop();
  reset(); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(80,140,255,.12)'; g.fillRect(0, 0, W, H);
  text('РЕНТГЕН', 540, 1820, { font: '900 44px PT Mono', fill: '#9fd0ff' });
  pill('ГОСТИ В', '20:00', 540, 240, t, B.guests, { bumpAt: B.guests });
  pill('ОТКРЫТИЙ ОСТАЛОСЬ:', 1, 540, 400, t, B.one, { bumpAt: B.one, bg: '#c0406a' });
  Wd.grade({ vig: .6 });
};
// 8. dad guards the fridge
sc.guard = (t, tq) => {
  const hit = [31.6, B.trog, B.hol].filter(h => tq >= h).length;
  cam(FX + 120, 1180, 1.25 + hit * .08);
  Wd.fkitchen(t, { snow: 1 });
  garland(t);
  F(t, { n: 19 });
  P(t, 'dad', FX + 40, 1680, 1.2, { ...DADO, who: 'dad', look: [0, 0], brow: .9, angry: true, armL: { h: [-170, -40], bend: 10 }, armR: { h: [170, -40], bend: -10 } });
  Wd.grade({ vig: .6, tint: 'rgba(120,140,255,.2)' });
};
// 9. the hero hides a camera on the cabinet
sc.setcam = (t, tq) => {
  cam(460, 1050, 1.3);
  Wd.fkitchen(t, { night: 1 });
  F(t, { n: 19 });
  const placed = tq > 36.6;
  shape(rr(660, 1440, 160, 30, 8), { fill: '#a2683f', lw: 5 }); stroke([[680, 1470], [670, 1590]], 8); stroke([[800, 1470], [810, 1590]], 8);
  P(t, 'hero', 520, 1640, 1.2, { look: [.6, -.2], brow: .7, angry: true, mouth: { sealed: true }, armR: placed ? { h: [-60, 40], bend: 20 } : reach(520, 1640, 1.2, 690, 1400, 1, -10), armL: { h: [-40, 40], bend: 20 } });
  camcorder(placed ? 740 : lerp(640, 740, seg(tq, 35.5, 36.6)), placed ? 1395 : lerp(1300, 1395, ss(seg(tq, 35.5, 36.6))), .9, placed, t);
  label('ОПЕРАЦИЯ «ВОР»', 540, 300, t, B.camera, { size: 80, fill: '#ffffff' });
  night(.15); Wd.grade({ vig: .7 });
};
// 10. the footage: 03:00 ... it's me. In pajamas. With a spoon.
sc.footage = (t, tq) => {
  const z = tq >= B.eto ? ss(seg(tq, B.eto, B.eto + .25)) : 0;
  const hx = lerp(820, FX + 250, ss(seg(tq, 38.0, 39.6))), hy = 1640;
  cam(lerp(500, hx, z), lerp(1200, hy - 340, z), lerp(1.0, 2.3, z));
  Wd.fkitchen(t, { night: 1 });
  const op = ss(seg(tq, 39.6, 39.9));
  F(t, { n: 19, open: op, items: { olivier: 1, cake: 1, holo: 1 } });
  if (op > 0) fillOnly(ell(FX + 200, 1250, 320, 400), 'rgba(255,240,170,.25)', { boil: 0 });
  const eat = tq >= B.lozh;
  P(t, 'kid', hx, hy, 1.2, { ...PJ, face: -1, closed: true, look: [0, 0], mouth: eat ? { o: .5 + .3 * Math.sin(tq * 14) } : { sm: .3 }, ...(tq < 39.6 ? gait(t, 12, 5) : {}), ...(eat ? { armR: { h: [60, -120], bend: -40 } } : sleepArms) });
  if (eat) { const sx = hx - 70, sy = hy - 175 * 1.2 - 60; spoon(sx, sy + 150, .9, -.4); olivier(sx - 30, sy + 210, .55); }
  for (let i = 0; i < 3; i++) text('z', hx + 40 + i * 40, hy - 640 - i * 50 - (tq * 30 % 40), { font: `900 ${44 + i * 12}px Nunito`, fill: '#cfd8ff', outlineW: 8 });
  nightVision();
  reset();
  if (Math.floor(tq * 2) % 2 === 0) dot(90, 140, 18, '#ff3b4e');
  text('REC', 170, 142, { font: '900 52px PT Mono', fill: '#ffffff' });
  const sec = Math.floor((tq - 38) * 7) % 60;
  if (tq >= B.three - .2) text(`03:00:${String(sec).padStart(2, '0')}`, 790, 142, { font: '900 52px PT Mono', fill: '#ffffff' });
  label('ЭТО Я', 540, 380, t, B.eto, { size: 130, fill: '#ff3b4e' });
};
// 11. one opening: carry everything out at once
sc.carry = (t, tq) => {
  cam(520, 1200, 1.0);
  Wd.fkitchen(t, { snow: 1 });
  garland(t);
  Wd.table(t, { x: 560, y: 1520, w: 560 });
  const op = tq >= B.open1 && tq < B.c20 - .1 ? ss(seg(tq, B.open1, B.open1 + .25)) : 0;
  const done = tq >= B.c20 - .1, locked = tq >= B.c20 + .5;
  const taken = tq >= B.vyn;
  F(t, { n: done ? 20 : 19, bumpAt: B.c20, open: op, items: taken ? {} : { olivier: 1, cake: 1, holo: 1 }, lock: locked, lockIn: ss(seg(tq, B.c20 + .5, B.c20 + .7)) });
  if (op > 0) P(t, 'dad', FX - 230, 1680, 1.1, { ...DADO, face: 1, look: [.8, 0], brow: .8, mouth: { sealed: true }, armR: { h: [150, -120], bend: -10 } });
  const u = ss(seg(tq, B.vyn, B.vyn + 1.0));
  const hx = lerp(FX + 160, 760, u), carrying = taken && u < 1;
  P(t, 'hero', taken ? hx : 640, 1650, 1.2, { look: [taken ? 1 : -1, -.6], brow: .7, angry: true, mouth: { sealed: true }, ...(carrying ? { ...gait(t, 20, 14), armL: { h: [90, -150], bend: 0 }, armR: { h: [-30, -150], bend: 0 } } : {}) });
  if (taken) {
    const sx = carrying ? hx : 760, sy = carrying ? 1640 - 284 * 1.2 - 160 : 1500;
    if (carrying) { holodets(sx, sy, .7, t); cake(sx, sy - 75, .6); olivier(sx, sy - 160, .7); }
    else { olivier(660, 1500, .6); cake(800, 1505, .55); holodets(950, 1505, .6, t); }
  }
  pill('ОТКРЫТИЙ:', '20/20', 540, 240, t, B.c20, { bumpAt: B.c20, bg: '#c0406a' });
  boom('КЛАЦ!', 420, 700, t, B.c20 + .5, { s: .55, fill: '#6a7a8a' });
  Wd.grade({ vig: .5, tint: 'rgba(120,140,255,.2)' });
};
// 12. that night: the sleepwalker passes the locked fridge
sc.sleepwalk = (t, tq) => {
  cam(500, 1200, 1.0);
  Wd.fkitchen(t, { night: 1 });
  F(t, { n: 20, lock: true });
  Wd.table(t, { x: 640, y: 1520, w: 520, night: 1 });
  olivier(740, 1500, .6); cake(880, 1505, .55); holodets(1030, 1505, .6, t);
  const x = lerp(-100, 560, seg(tq, 47.9, 51.8));
  P(t, 'kid', x, 1660, 1.2, { ...PJ, closed: true, mouth: { sm: .3 }, ...gait(t, 12, 5), ...sleepArms });
  for (let i = 0; i < 3; i++) text('z', x + 40 + i * 40, 1020 - i * 50 - (tq * 30 % 40), { font: `900 ${44 + i * 12}px Nunito`, fill: '#cfd8ff', outlineW: 8 });
  reset(); clock('03:00', 540, 280, .8, '#38e07a');
  night(.2); Wd.grade({ vig: .7 });
};
// 13. everything was on the table
sc.feast = (t, tq) => {
  cam(760, 1250, 1.5);
  Wd.fkitchen(t, { night: 1 });
  const k = seg(tq, 52.0, 54.2);
  Wd.table(t, { x: 360, y: 1520, w: 800, night: 1 });
  P(t, 'kid', 600, 1700, 1.2, { ...PJ, sit: 1, closed: true, mouth: { o: .4 + .4 * Math.sin(tq * 16) }, armR: { h: [80, -110], bend: -40 } });
  spoon(720, 1500 - Math.abs(Math.sin(tq * 8)) * 40, .9, -.7);
  push(); translate(780, 1500); scale(1 - k * .6); olivier(0, 0, .8); pop();
  push(); translate(950, 1505); scale(1 - k * .8); cake(0, 0, .7); pop();
  cat({ x: 1100, y: 1520, s: .6, t, closed: true, face: -1 });
  holodets(1060, 1505, .45 * (1 - k * .9), t);
  label('ХРУМ', 860, 1000, t, 52.2, { size: 80, fill: '#ffffff' });
  night(.2); Wd.grade({ vig: .7 });
};
// 14. morning after: empty plates, the curtain flutters, dad: "it's the draught"
sc.final = (t, tq) => {
  cam(640, 1250, lerp(1.05, 1.15, seg(t, 54.2, CUT)));
  Wd.fkitchen(t, { flutter: 1, snow: 1 });
  F(t, { n: 20, lock: true });
  Wd.table(t, { x: 400, y: 1520, w: 760 });
  shape([[560, 1470], [700, 1470], [680, 1520], [580, 1520]], { fill: '#ffffff', lw: 5 });
  shape(ell(900, 1510, 90, 16), { fill: '#e8e8ef', lw: 5 });
  P(t, 'kid', 640, 1720, 1.2, { ...PJ, sit: 1, closed: true, tilt: .5, mouth: { sm: .6 }, armR: { h: [120, -60], bend: 0 } });
  spoon(780, 1520, .8, 1.3);
  P(t, 'dad', 960, 1680, 1.15, { ...DADO, who: 'dad', face: -1, look: [-.4, .4], lid: .5, brow: .1, mouth: { sm: -.1 } });
  cat({ x: 300, y: 1640, s: 1.0, t, closed: true });
  Wd.grade({ vig: .45 });
};
sc.black = () => screenRect('#000');

// cover: 3 a.m., the sleepwalker at the open fridge eating olivier with a spoon
function thumb(kind) {
  const t = 0.4;
  frame(t, { amp: .55 });
  cam(470, 1260, 1.3);
  Wd.fkitchen(t, { night: 1 });
  F(t, { open: 1, items: { cake: 1, holo: 1 } });
  fillOnly(ell(FX + 230, 1300, 420, 520), 'rgba(255,236,150,.28)', { boil: 0 });
  const hx = FX + 330, hy = 1660;
  P(t, 'kid', hx, hy, 1.25, { ...PJ, face: -1, closed: true, brow: .2, blush: true, mouth: { o: .55 }, armR: { h: [70, -130], bend: -40 }, armL: { h: [60, -40], bend: 30 } });
  olivier(hx - 95, hy - 175 * 1.25 + 40, .65);
  spoon(hx - 70, hy - 175 * 1.25 - 15, .9, -.5);
  for (let i = 0; i < 3; i++) text('z', hx + 110 + i * 45, hy - 700 - i * 60, { font: `900 ${56 + i * 16}px Nunito`, fill: '#cfd8ff', outlineW: 10 });
  if (kind === 'nv') nightVision(); else { night(.12); Wd.grade({ vig: .55 }); }
  reset();
  if (kind === 'nv') { dot(90, 1830, 18, '#ff3b4e'); text('REC  03:00', 260, 1832, { font: '900 56px PT Mono', fill: '#ffffff' }); }
  else pill('ОТКРЫТИЙ:', '19/20', 540, 1790, 1, 0, { bg: '#c0406a' });
}

function render(t) {
  if (Q.get('thumb')) return thumb(Q.get('thumb'));
  frame(t, { amp: .55 });
  screenRect('#000');
  const sh = shotAt(t);
  sc[sh[2]](t, q(t));
  if (!Q.get('nosubs')) subs(t);
}

function events() {
  const ev = [], add = (type, t, p = {}) => ev.push({ type, t, ...p });
  for (const [id, t] of Object.entries(VO)) add('vo', t, { id, who: LINE[id].who, place: shotAt(t)[3] });
  for (const s of SUBS) add('sub', s.t0, { t1: +s.t1.toFixed(3), text: s.text });
  for (const c of CUES) add('cue', c.t0, c);
  for (const [a, b, , place] of SHOTS) {
    const last = ev.at(-1);
    if (last?.type === 'amb' && last.w === place) last.d = b - last.t; else add('amb', a, { w: place, d: b - a });
  }
  add('blip', B.rule20); add('lock', B.lock);
  add('fridge', 6.4); add('fridgeclose', 8.4); add('blip', B.minus1);
  add('meow', 10.4); add('whoosh', 10.7); add('fridge', 11.0); add('blip', B.minus2);
  add('bonk', B.five); add('blip', B.someone);
  add('blip', 20.5); add('bonk', B.c19);
  add('sparkle', B.oliv); add('sparkle', B.tort); add('sparkle', B.holo); add('blip', B.guests); add('bonk', B.one);
  add('stamp', 31.6); add('stamp', B.trog); add('stamp', B.hol);
  add('blip', 36.6); add('blip', B.camera);
  add('steps', 38.0, { d: 1.6, rate: .5 }); add('fridge', 39.6); add('bonk', B.eto); add('munch', B.lozh);
  add('fridge', B.open1); add('whoosh', B.vyn); add('steps', B.vyn, { d: 1.0, rate: .18 }); add('fridgeclose', B.c20 - .1); add('bonk', B.c20); add('lock', B.c20 + .5);
  add('steps', 47.9, { d: 3.8, rate: .6 });
  add('munch', 52.2); add('munch', 53.0);
  add('window', 54.3);
  return ev.sort((a, b) => a.t - b.t);
}

window.DUR = DUR;
window.render = render;
window.EV = events();
await document.fonts.load('900 68px Nunito');
await document.fonts.load('900 96px PT Mono');
render(Number(Q.get('t') ?? 0));
window.READY = true;
