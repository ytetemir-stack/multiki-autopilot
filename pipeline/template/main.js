import { clamp, lerp, seg, ss, eo, back, hash, TAU } from '/core/lib.js';
import { W, H, init, frame, g, push, pop, translate, rotate, scale, shape, fillOnly, stroke, ell, arc, rr, rect, dot, text, screenRect, reset, spline, tx, noodle } from './toon.js';
import { person, ball, backpack, router, plug, bike, ladder, kettle, tablet, postcard, PAL } from './chars.js';
import * as Wd from './worlds.js';
import { DUR, CUT, q, VO, SHOTS, shotAt, T, CUES } from './story.js';

init(document.getElementById('c'));
const Q = new URLSearchParams(location.search);
const J = async f => { try { const r = await fetch(f); if (r.ok) return await r.json(); } catch (e) { } return null; };
const LINES = await J('lines.json'), DURS = (await J('voices/dur.json')) || {}, LIPS = (await J('voices/lips.json')) || {}, WORDS = (await J('voices/words.json')) || {};
const LINE = Object.fromEntries(LINES.map(l => [l.id, l]));
const vdur = id => DURS[id] ?? LINE[id].text.length * .07;
// absolute time a word starts (prefix match, k-th occurrence)
const wt = (id, pre, k = 0, end = false) => {
  const ws = (WORDS[id] || []).filter(w => w.w.toLowerCase().replace(/[^а-яё0-9]/g, '').startsWith(pre));
  const w = ws[k]; return w ? VO[id] + (end ? w.t1 : w.t0) : VO[id] + 1;
};
// word-locked beats
const B = {
  mems: wt('n05', 'мемы'), voice: wt('n05', 'голосовой'), five40: wt('n05', 'пять'),
  c412: wt('n07', 'четыреста'), c900: wt('n07', 'девятьсот'), vovanSaid: wt('n07', 'вован'), tire: wt('n07', 'спущено'),
  kettle: (wt('n08', 'приходит', 0, true) + wt('n08', 'когда')) / 2, flash: wt('n08', 'свистит'),
  m4: wt('n09', 'четыре'), m2: wt('n09', 'два'), m0: wt('n09', 'ноль'),
  vot: wt('n04', 'вот'), vovanName: wt('n04', 'вован'), fifth: wt('n03', 'пятом'),
};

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

// —— subtitles: short uppercase word groups; number words merged and shown as digits ——
const MERGE = [['пять', 'сорок', '5:40'], ['четыреста', 'двенадцать', '412'], ['пятьдесят', 'семь', '57']];
const DIGIT = { 'девятьсот.': '900.', 'шести': '6:00', 'четыре': '4', 'два.': '2.', 'ноль.': '0.', 'три': '3', 'пятом': '5-м', 'минуту.': 'минуту.' };
const HL = /^(3|4|2\.|0\.|5:40|412|900|6:00|57|5-м|вживую|розочка|минуту|бан|роутер)/i;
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
const HERO = { sticker: 1 };   // the pink rank is always on, until the end

// 1. hook: close-up, pink sticker, report counter
sc.hook = (t, tq) => {
  cam(540, lerp(1330, 1250, ss(seg(t, 0, 5.3))), lerp(1, 1.12, ss(seg(t, 0, 5.3))));
  Wd.bedroom(t, 0);
  P(t, 'hero', 540, 2150, 2.6, { ...HERO, look: [0, tq > 3.4 ? .3 : 0], brow: tq > 3.4 ? .6 : .2, angry: tq > 3.4, mouth: { sm: tq > 3.4 ? -.1 : .2 } });
  Wd.grade({ vig: .5 });
  pill('РЕПОРТЫ:', 3, 540, 260, t, T.reports);
};

// 2. ban = yank the router at someone's home, at night
sc.ban = (t, tq) => {
  const pull = tq >= T.plugBan;
  cam(600, 1300, lerp(1.1, 1.18, seg(t, 5.3, 10.6)), pull && tq < T.plugBan + .25 ? 6 : 0, t);
  Wd.gamerRoom(t);
  if (pull) fillOnly(rr(545, 905, 510, 310, 8), '#0a0a12', { boil: 0 });   // monitor dies
  // router on the shelf, plug in the wall
  shape(rect(80, 1020, 330, 26), { fill: '#3a3348', lw: 4 });
  router(250, 1020, .9, pull ? 0 : 1, t);
  stroke(spline([[310, 1010], [380, 1120], [350, 1250], pull ? [lerp(400, 480, seg(tq, T.plugBan, T.plugBan + .2)), 1270] : [360, 1300]], false, 8), 5, { line: '#2e313a' });
  shape(rr(330, 1270, 60, 80, 10), { fill: '#f0efe8', lw: 4 });   // wall socket
  // gamer at the desk, back to us
  P(t, 'kid', 860, 1560, 1.0, { sit: 1, face: 1, jacket: '#6a8fd8', jacketS: '#4f70b0', headset: 1, look: [1, -.2], mouth: pull ? { o: .8 } : { sm: .2 }, eyeS: pull ? 1.3 : 1, armL: { h: [90, 10], bend: -20 }, armR: { h: [60, 30], bend: -20 } });
  // the hero sneaks in from the left with a courier bag and a torch
  const inx = lerp(-100, 420, ss(seg(tq, 5.4, 7.6)));
  const plugAt = pull ? [lerp(390, 480, seg(tq, T.plugBan, T.plugBan + .2)), lerp(1300, 1260, seg(tq, T.plugBan, T.plugBan + .2))] : [360, 1300];
  const handR = tq > 8.4 ? reach(inx, 1700, 1.05, plugAt[0] + 30, plugAt[1], 1, -20) : { h: [60, 20], bend: 20 };
  backpack(inx - 95, 1500, .8, '#e0a43a');
  P(t, 'hero', inx, 1700, 1.05, { ...HERO, look: [-.6, -.4], brow: .6, angry: true, mouth: { sealed: true }, ...(tq < 7.6 ? gait(t, 18, 7) : {}), armR: handR, armL: { h: [100, -60], bend: -20 } });
  if (tq > 8.4) plug(plugAt[0], plugAt[1], 1.0, pull ? 1.2 : .2);
  if (tq < 8.6) torch(inx + 120, 1440, 820, 1200);
  boom('ЧПОК!', 360, 900, t, T.plugBan, { s: .6, fill: '#3a9a4a' });
  bubble('МАМ, ИНЕТ!!!', 760, 640, t, T.plugBan + .35, 10.6, { tail: 40 });
  night(.18); Wd.grade({ vig: .65 });
};

// 3a. mute = tape over the mic of a sleeping gamer
sc.mute = (t, tq) => {
  cam(700, 1200, 1.7);
  Wd.gamerRoom(t);
  const taped = tq >= T.tapeMute;
  P(t, 'kid', 700, 1650, 1.2, { sit: 1, jacket: '#c95a8a', jacketS: '#a24470', hairCol: '#2e2a2a', headset: 1, closed: true, mouth: { o: .25 }, tilt: .18, armL: { h: [120, -20], bend: -40 }, armR: { h: [-30, -10], bend: 40 } });
  // mic tip at the right of the head: tape strip
  const hy = headY(1650, 1.2) + 12, mx = 700 + 52 * 1.2, my = hy + 50 * 1.2;
  if (tq > 11.6) {
    const u = ss(seg(tq, 11.6, T.tapeMute));
    const tx0 = lerp(1100, mx, u), ty0 = lerp(1500, my, u);
    push(); translate(tx0, ty0); rotate(-.5);
    shape(rr(-55, -16, 110, 32, 5), { fill: '#d9c9a0', lw: 5 });
    pop();
    if (!taped) { const hs = 1.2; shape(ell(tx0 + 60, ty0 + 30, 26 * hs, 26 * hs), { fill: PAL.skin, lw: 6 }); }   // the hero's hand
    // roll of tape
    shape(ell(1080, 1650, 80, 80), { fill: '#d9c9a0', lw: 6 }); shape(ell(1080, 1650, 40, 40), { fill: '#2b2540', lw: 5 });
  }
  if (tq > 11.6) for (let i = 0; i < 3; i++) text('z', 560 - i * 40, 980 - i * 60 - (tq * 30 % 40), { font: `900 ${50 + i * 14}px Nunito`, fill: '#cfd8ff', outlineW: 8 });
  boom('ХРЯСЬ!', 840, 880, t, T.tapeMute, { s: .4, fill: '#c98a2a' });
  night(.15); Wd.grade({ vig: .6 });
};

// 3b. warn = knock three times on the window... of the 5th floor
sc.warn = (t, tq) => {
  const pb = ss(seg(tq, T.pullBack, T.pullBack + 1.3));
  const wy = 1400 - 4 * 900 - 650;   // 5th-floor window top
  cam(lerp(450, 540, pb), lerp(wy + 380, -800, pb), lerp(1.2, .3, pb));
  Wd.facade(t, { night: 1 });
  ladder(450, 1520, wy + 300, 1.3);
  const hx = 300, hy0 = wy + 640;
  const k = T.knocks1.findIndex(h => tq >= h && tq < h + .2);
  // window glass + face of someone sleeping? just the hero knocking
  P(t, 'hero', hx + 140, hy0, 1.15, { ...HERO, face: 1, look: [.3, -.3], brow: .4, mouth: { sealed: true }, armR: reach(hx + 140, hy0, 1.15, 560, wy + 230 + (k >= 0 ? 0 : -30), 1, -10), armL: { h: [-60, 40], bend: 20 } });
  T.knocks1.forEach((h, i) => boom('ТУК', 700 + i * 60, wy + 150 - i * 50, t, h, { s: .35, fill: '#7a4a2a', d: .5 }));
  if (pb > .4) { reset(); push(); translate(820, 360); scale(back(seg(t, T.pullBack + .7, T.pullBack + .9), 2)); text('5 ЭТАЖ', 0, 0, { font: '900 90px Nunito', fill: '#ffd23f', outlineW: 16 }); pop(); }
  night(.12); Wd.grade();
};

// 4. Вован, the 11-year-old admin, on a throne of pillows
function vovanThrone(t, tq, o = {}) {
  Wd.throne(t);
  P(t, 'vovan', 540, 1500, 1.35, { who: 'vovan', crown: 1, look: o.look ?? [0, 0], lid: .4, brow: o.brow ?? .4, mouth: { sm: .25 }, armL: o.armL, armR: o.armR ?? { h: [-30, 40], bend: 30 } });
}
sc.vovan = (t, tq) => {
  cam(540, 1150, lerp(1.0, 1.1, seg(t, 17.4, 20.1)));
  vovanThrone(t, tq);
  if (tq > B.vovanName) { reset(); push(); translate(540, 420); scale(back(seg(t, B.vovanName, B.vovanName + .15), 2)); text('АДМИН ВОВАН, 11 ЛЕТ', 0, 0, { font: '900 66px Nunito', fill: '#ffffff', outlineW: 14 }); pop(); }
  Wd.grade();
};
sc.stickerClose = (t, tq) => {
  cam(540, lerp(950, 900, seg(t, 20.1, 21.6)), 2.0);
  Wd.bedroom(t, 0);
  P(t, 'hero', 540, 2150, 2.6, { ...HERO, look: [0, -1], eyeS: 1.1, mouth: { sm: .5 }, blush: true });
  // sparkle over the sticker
  if (tq > B.vot) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + tq * 3, r = 270; const x = 540 + Math.cos(a) * r, y = headY(2150, 2.6) - 120 + Math.sin(a) * r * .4; fillOnly([[x, y - 26], [x + 7, y - 7], [x + 26, y], [x + 7, y + 7], [x, y + 26], [x - 7, y + 7], [x - 26, y], [x - 7, y - 7]], '#ffd23f', { boil: 0 }); }
  Wd.grade({ vig: .5 });
};
sc.trust = (t, tq) => {
  cam(540, 1000, lerp(1.55, 1.65, seg(t, 21.6, 24.6)));
  vovanThrone(t, tq, { brow: .8, armR: { h: [-140, -150], bend: -20 }, look: [0, .1] });
  Wd.grade({ vig: .6 });
};

// 5. 5:40 a.m.: phone buzzes; through the door, the kettle in the kitchen
function wakeScene(t, tq, o = {}) {
  Wd.bedroom(t, 1);
  // open door on the left with a lit kitchen and a kettle
  shape(rect(-160, 560, 330, 1030), { fill: '#ffd98a', lw: 6 });
  shape(rect(-160, 1120, 330, 40), { fill: '#e8e6e0', lw: 4 });
  kettle(20, 1120, .7, o.steam ?? 1, t);
  if (o.ring) { push(); translate(20, 1010); const r = 180; stroke(ell(0, 0, r, r * .9), 10, { line: '#ff3b4e' }); pop(); }
  P(t, 'hero', 520, 1500, 1.2, { ...HERO, sit: 1, look: [.3, .3], eyeS: o.eyes ?? 1, closed: o.closed, brow: .3, mouth: { wavy: true }, armR: { h: [40, -40], bend: -30 }, armL: { h: [-40, -40], bend: 30 } });
  // phone glow in hands
  const px = 560, py = 1500 - 175 * 1.2 + 10;
  fillOnly(ell(px, py, 260, 200), 'rgba(120,170,255,.22)', { boil: 0 });
  shape(rr(px - 50, py - 80, 100, 150, 14), { fill: '#1d1f28', lw: 5 }); fillOnly(rr(px - 42, py - 70, 84, 128, 8), '#ffd6e6', { boil: 0 });
}
sc.wake = (t, tq) => {
  const buzz = Math.floor(tq * 10) % 2 && tq > 24.9 && tq < 26.4 ? 4 : 0;
  cam(380, 1250, 1.0, buzz, t);
  wakeScene(t, tq, { eyes: 1.0 });
  clock('05:40', 700, 900, .9);
  night(.12); Wd.grade({ vig: .6 });
};

// 6. the feed: 48 channels of greeting cards from РОЗОЧКА_57
const CH = ['общий', 'мемы', 'правила', 'клипы', 'музыка', 'флуд', 'скрины', 'голосовой'];
function phoneFrame(t) {
  screenRect('#14151b');
  reset();
  shape(rr(40, 70, 1000, 1800, 70), { fill: '#0f1014', lw: 10 });
  fillOnly(rr(70, 110, 940, 1720, 50), '#313338', { boil: 0 });
  fillOnly(rr(70, 110, 260, 1720, 50), '#2b2d31', { boil: 0 }); fillOnly(rect(230, 110, 100, 1720), '#2b2d31', { boil: 0 });
  fillOnly(rect(330, 110, 680, 120), '#2f3136', { boil: 0 });
  text('СЕРВЕР ВОВАНА', 200, 175, { font: '900 30px Nunito', fill: '#ffffff' });
}
function channel(i, active, hot) {
  const y = 300 + i * 92;
  if (active) fillOnly(rr(85, y - 34, 235, 68, 12), '#404249', { boil: 0 });
  if (CH[i] === 'голосовой') { shape([[110, y - 10], [124, y - 10], [140, y - 24], [140, y + 24], [124, y + 10], [110, y + 10]], { fill: '#b5bac1', lw: 0, line: null }); }
  else text('#', 122, y, { font: '900 40px Nunito', fill: '#8e9297' });
  text(CH[i], 155, y + 2, { font: '900 28px Nunito', fill: active ? '#ffffff' : '#a3a6aa', align: 'left' });
  if (hot) { fillOnly(rr(282, y - 16, 40, 32, 16), '#f23f43', { boil: 0 }); text(String(hot), 302, y + 1, { font: '900 24px Nunito', fill: '#fff' }); }
}
function msg(y, k) {
  fillOnly(ell(400, y + 30, 38, 38), '#ff8fc4', { boil: 0 }); fillOnly(ell(400, y + 30, 18, 16), '#e8344e', { boil: 0 });
  text('РОЗОЧКА_57', 455, y + 12, { font: '900 32px Nunito', fill: '#ff5fb4', align: 'left' });
  text('сегодня в 05:40', 680, y + 14, { font: '700 24px Nunito', fill: '#8e9297', align: 'left' });
  postcard(650, y + 190, 400, 260, k);
}
sc.feed = (t, tq) => {
  phoneFrame(t);
  const n = Math.max(0, Math.floor((tq - T.feed0) / .32) + 1);
  const act = tq >= B.voice ? 7 : tq >= B.mems ? 1 : 0;
  for (let i = 0; i < CH.length; i++) channel(i, i === act, Math.min(99, Math.floor(n * (1.3 + hash(i) * 2))));
  // messages column (clipped)
  g.save(); g.beginPath(); g.rect(330, 230, 680, 1590); g.clip();
  const shift = Math.min(n, 99) * 360;
  const scroll = shift - 360 * (1 - eo(seg((tq - T.feed0) % .32, 0, .18)));
  for (let k = Math.max(0, n - 5); k < n; k++) msg(1460 - (shift - 360 * k) + (shift - scroll) - 360 + 360, k);
  g.restore();
  if (tq >= B.voice) { // voice channel: a card speaking in voice
    reset(); push(); translate(820, 560); scale(back(seg(t, B.voice, B.voice + .15), 2)); shape(rr(-180, -90, 360, 180, 30), { fill: '#23a55a', lw: 6 }); text('В ЭФИРЕ: 🌹', 0, 0, { font: '900 40px Nunito', fill: '#fff' }); pop();
  }
  pill('ОТКРЫТКИ:', Math.min(n, 48), 540, 300 + 1450, t, T.feed0, { bumpAt: T.feed0 + (n - 1) * .32, bg: '#c0406a' });
};
// 7. geo: address not found, just "рядом"
sc.geo = (t, tq) => {
  screenRect('#14151b'); reset();
  shape(rr(40, 70, 1000, 1800, 70), { fill: '#0f1014', lw: 10 });
  fillOnly(rr(70, 110, 940, 1720, 50), '#e9efe2', { boil: 0 });
  // map blocks
  for (let i = 0; i < 6; i++) for (let k = 0; k < 9; k++) fillOnly(rr(110 + i * 150, 260 + k * 170, 120, 130, 14), (i + k) % 4 ? '#d3dcc8' : '#bcd5b0', { boil: 0 });
  fillOnly(rect(70, 920, 940, 50), '#ffffff', { boil: 0 }); fillOnly(rect(500, 110, 50, 1720), '#ffffff', { boil: 0 });
  shape(rr(110, 140, 860, 90, 45), { fill: '#ffffff', lw: 5 });
  text('Найти: РОЗОЧКА_57', 150, 186, { font: '800 38px Nunito', fill: '#6b6f78', align: 'left' });
  // pin pulses over the whole map
  const pr = 200 + 60 * Math.sin(tq * 6);
  fillOnly(ell(525, 945, pr * 1.6, pr * 1.6), 'rgba(255,60,90,.18)', { boil: 0 });
  shape([[525, 945], [485, 860], [525, 820], [565, 860]], { fill: '#ff3b4e', lw: 6 }); dot(525, 860, 14, '#fff');
  if (tq > 35.6) { push(); translate(540, 640); rotate(-.05); scale(back(seg(t, 35.6, 35.8), 2.2)); text('АДРЕС:', 0, -70, { font: '900 70px Nunito', fill: '#1c2146' }); text('«РЯДОМ»', 0, 30, { font: '900 120px Nunito', fill: '#ff3b4e', outlineW: 14, outlineCol: '#ffffff' }); pop(); }
};
sc.legend = (t, tq) => {
  cam(540, 1050, lerp(1.4, 1.5, seg(t, 37.4, 40.8)));
  vovanThrone(t, tq, { brow: .9, armL: { h: [140, -150], bend: 20 }, look: [-.3, -.2] });
  // a glowing framed postcard behind = "legend"
  if (tq > 38.6) { reset(); push(); translate(540, 420); scale(back(seg(t, 38.6, 38.8), 2)); text('ЛЕГЕНДА СЕРВЕРА', 0, 0, { font: '900 74px Nunito', fill: '#ffd23f', outlineW: 14 }); pop(); }
  Wd.grade({ vig: .6 });
};

// 8. Wednesday, 5:52: the numbers
sc.crisis = (t, tq) => {
  cam(500, 1260, lerp(1.0, 1.25, ss(seg(t, 40.8, 49.2))));
  Wd.bedroom(t, 1);
  P(t, 'hero', 520, 1500, 1.2, { ...HERO, sit: 1, look: [.2, .4], eyeS: tq > B.c900 ? 1.3 : 1, worry: 1, sweat: tq > B.c900, brow: .5, mouth: { wavy: true }, armR: { h: [40, -40], bend: -30 }, armL: { h: [-40, -40], bend: 30 } });
  const px = 560, py = 1500 - 175 * 1.2 + 10;
  fillOnly(ell(px, py, 260, 200), 'rgba(120,170,255,.22)', { boil: 0 });
  shape(rr(px - 50, py - 80, 100, 150, 14), { fill: '#1d1f28', lw: 5 }); fillOnly(rr(px - 42, py - 70, 84, 128, 8), '#ffd6e6', { boil: 0 });
  reset(); clock(tq > 46 ? '05:58' : '05:52', 840, 1060, .8);
  night(.12); Wd.grade({ vig: .6 });
  pill('СРЕДА', '', 540, 220, t, 41.0, { bg: '#3a3f4c' });
  pill('ОТКРЫТКИ:', 412, 540, 380, t, B.c412, { bg: '#c0406a', bumpAt: B.c412 });
  pill('РЕПОРТЫ:', 900, 540, 540, t, B.c900, { bumpAt: B.c900 });
  if (tq > B.vovanSaid) { // message from Вован
    reset(); push(); translate(540, 760); scale(back(seg(t, B.vovanSaid, B.vovanSaid + .15), 2)); rotate(.03);
    shape(rr(-420, -80, 840, 160, 40), { fill: '#3aa66a', lw: 7 });
    text('ВОВАН: до 6:00 или ник всё', 0, 4, { font: '900 48px Nunito', fill: '#ffffff' }); pop();
  }
};
sc.tire = (t, tq) => {
  cam(540, 1300, 1.25, tq > B.tire && tq < B.tire + .3 ? 4 : 0, t);
  Wd.yard(t, { morning: 1, noBench: true });
  const fl = seg(tq, B.tire, B.tire + .5);
  bike(540, 1600, 1.6, fl, 0);
  boom('ПШШШ…', 700, 900, t, B.tire, { s: .85, fill: '#6a7a8a', d: 1.4 });
  Wd.grade({ tint: 'rgba(120,140,220,.25)' });
};

// 9. realisation: the kettle whistles... every time
sc.realize = (t, tq) => {
  const fl = tq >= B.flash && tq < B.flash + .9;
  if (fl) { cam(160, 1150, 1.5); wakeScene(t, tq, { steam: 1, ring: true }); night(.08); Wd.grade(); sepia(); return; }
  cam(540, lerp(1200, 1120, seg(t, 51.1, 57.6)), lerp(2.0, 2.3, seg(t, 51.1, 57.6)));
  Wd.bedroom(t, 1);
  const heard = tq > B.kettle;
  P(t, 'hero', 540, 1800, 1.8, { ...HERO, sit: 1, look: heard ? [-.9, -.2] : [.1, .3], eyeS: heard ? 1.35 : 1, brow: heard ? .8 : .3, mouth: { sm: 0 } });
  boom('ФЬЮЮЮ!', 380, 700, t, B.kettle, { s: .85, fill: '#e44b3f', d: 1.3, rot: .1 });
  night(.1); Wd.grade({ vig: .75 });
};

// 10. corridor: 4 m… 2 m… 0
sc.sneak = (t, tq) => {
  const open = ss(seg(tq, T.doorOpen, T.doorOpen + .3));
  cam(lerp(400, 700, ss(seg(t, 57.6, 61.4))), 1250, lerp(1.0, 1.2, seg(t, 57.6, 61.4)));
  Wd.hallway(t, open);
  const x = lerp(-80, 520, seg(tq, 57.7, 60.9));
  P(t, 'hero', x, 1760, 1.15, { ...HERO, look: [.8, 0], brow: .6, angry: true, mouth: { sealed: true }, ...gait(t, 14, 5), lean: .12, armR: { h: [80, -90], bend: -30 } });
  const d = tq >= B.m0 ? '0 М' : tq >= B.m2 ? '2 М' : tq >= B.m4 ? '4 М' : '';
  if (d) { reset(); push(); translate(540, 420); const k = tq >= B.m0 ? B.m0 : tq >= B.m2 ? B.m2 : B.m4; scale(back(seg(t, k, k + .15), 2.4)); shape(rr(-200, -100, 400, 200, 40), { fill: '#1d1f28', lw: 8 }); text(d, 0, 6, { font: '900 120px Nunito', fill: tq >= B.m0 ? '#ff3b4e' : '#ffd23f' }); pop(); }
  night(.06); Wd.grade({ vig: .7 });
};

// 11. kitchen: it's Бабуля
function kitchenScene(t, tq, o = {}) {
  Wd.kitchen2(t, { open: o.open ?? 0 });
  if (o.vovan) {   // Вован outside the window on a ladder; only the part above the sill shows
    const vx = 540, vy = 860, vs = 1.3;
    const [ax, ay] = tx(-2000, 120), [bx, by] = tx(2000, 772);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(ax, ay, bx - ax, by - ay); g.clip();
    P(t, 'vovan', vx, vy, vs, { who: 'vovan', crown: 1, look: o.vovanLook ?? [0, .4], brow: .9, mouth: { sm: -.1 }, armR: { h: [20, 60], bend: -20 }, armL: { h: [-20, 60], bend: 20 } });
    g.restore();
    if (o.vovanArm) {   // rubber arm reaching into the kitchen
      const sx = vx + 78 * .9 * .82 * vs, sy = vy - 160 * vs, [hx, hy] = o.vovanArm;
      shape(noodle([sx, sy], [hx, hy], -30, 13 * vs, 11 * vs), { fill: PAL.vovan, lw: 6 });
      shape(ell(hx, hy, 15 * .85 * vs, 15 * .85 * vs), { fill: PAL.skin, lw: 6 });
    }
  }
  router(-100, 420, .9, o.routerOn ?? 1, t);
  stroke(spline([[-50, 400], [60, 430], [90, 900], [o.plugX ?? 130, o.plugY ?? 1320]], false, 8), 5, { line: '#2e313a' });
  shape(rr(100, 1300, 60, 80, 10), { fill: '#f0efe8', lw: 4 });
  kettle(1000, 1000, .9, o.steam ?? 1, t);
}
const flat_ = (pts, c) => fillOnly(pts, c, { boil: 0 });
sc.grandma = (t, tq) => {
  cam(540, 1250, lerp(1.0, 1.08, seg(t, 61.4, 64.7)));
  kitchenScene(t, tq);
  const send = tq >= 62.3;
  P(t, 'babulya', 560, 1560, 1.15, { who: 'babulya', glasses: 1, look: [-.2, .1], mouth: { sm: .7 }, blush: true, armL: { h: [80, -20], bend: -30 }, armR: { h: [-80, -20], bend: 30 } });
  tablet(560, 1560 - 175 * 1.15 + 40, .9, .05, 1);
  boom('ДЗИНЬ!', 820, 880, t, 62.3, { s: .5, fill: '#ff5fb4' });
  // the hero in the doorway, frozen
  P(t, 'hero', 120, 1900, 1.4, { ...HERO, look: [.6, -.1], eyeS: 1.4, mouth: { o: .3 }, worry: .5 });
  Wd.grade({ tint: 'rgba(255,200,140,.25)' });
};
// 12. rules are rules: unplug at 5:59
sc.unplug = (t, tq) => {
  const pull = tq >= T.plug;
  cam(lerp(420, 360, ss(seg(t, 64.7, 66.0))), 1250, lerp(1.0, 1.1, seg(t, 64.7, 69.2)), pull && tq < T.plug + .25 ? 6 : 0, t);
  const px = pull ? lerp(130, 300, seg(tq, T.plug, T.plug + .2)) : 130, py = pull ? lerp(1340, 1250, seg(tq, T.plug, T.plug + .2)) : 1340;
  kitchenScene(t, tq, { routerOn: pull ? 0 : 1, plugX: px, plugY: py });
  plug(px, py, 1.0, pull ? 1.0 : 0);
  P(t, 'babulya', 700, 1560, 1.15, { who: 'babulya', glasses: 1, look: pull ? [0, .4] : [-.6, -.1], eyeS: pull ? 1.2 : 1, worry: pull ? 1 : 0, mouth: { sm: pull ? -.2 : .5 } });
  tablet(700, 1560 - 175 * 1.15 + 40, .9, .05, pull ? 0 : 1);
  const look = tq < 65.9;   // looks at router, then at camera
  P(t, 'hero', 360, 1720, 1.2, { ...HERO, look: look ? [-1, -.6] : [0, 0], brow: look ? .3 : .9, angry: !look, mouth: { sealed: !look }, armR: tq > 65.9 ? reach(360, 1720, 1.2, px + 25, py + 25, -1, 10) : undefined, face: -1 });
  reset(); clock('05:59', 820, 260, .8, '#38e07a');
  boom('ЧПОК!', 360, 900, t, T.plug, { s: .6, fill: '#3a9a4a' });
  Wd.grade({ tint: 'rgba(255,200,140,.25)' });
};
// 13. "I protected the server"
sc.proud = (t, tq) => {
  cam(540, 1150, lerp(1.3, 1.4, seg(t, 69.2, 72.2)));
  kitchenScene(t, tq, { routerOn: 0, plugX: 300, plugY: 1250 });
  P(t, 'hero', 540, 1800, 1.35, { ...HERO, look: [0, 0], brow: .5, mouth: { sm: .7 }, blush: true, armL: { h: [70, 30], bend: -40 }, armR: { h: [40, -120], bend: -30 } });
  // phone in the raised hand with a spinner
  const hx = 540 + (78 * .82 + 40) * 1.35, hy = 1800 - (175 + 120) * 1.35 + 20;
  shape(rr(hx - 55, hy - 90, 110, 170, 14), { fill: '#1d1f28', lw: 5 }); fillOnly(rr(hx - 46, hy - 80, 92, 150, 8), '#313338', { boil: 0 });
  stroke(arc(hx, hy - 5, 26, 26, tq * 8, tq * 8 + 4.2, 10), 7, { line: '#ffffff', boil: 0 });
  Wd.grade({ tint: 'rgba(255,200,140,.3)' });
};
// 14. knock-knock: Вован at the window, peels the rank off
sc.window = (t, tq) => {
  const k = T.knocks2.some(h => tq >= h && tq < h + .2);
  cam(540, 920, lerp(1.12, 1.18, seg(t, 72.2, 77.0)));
  const open = ss(seg(tq, T.winOpen, T.winOpen + .4));
  const peel = ss(seg(tq, T.peel, T.peel + .5));
  // Вован's hand reaches the hero's forehead at the peel
  const heroX = 540, heroY = 1900, hs = 1.25, fh = headY(heroY, hs) - 60 * hs;
  const reachIn = ss(seg(tq, T.peel - .6, T.peel - .2)) * (1 - ss(seg(tq, T.peel + .6, T.peel + 1.0)));
  const arm = k ? [690, 430] : reachIn > 0 ? [lerp(700, heroX + 20 + peel * 90, reachIn), lerp(700, fh - 20 - peel * 60, reachIn)] : (tq > T.winOpen ? [700, 700] : null);
  kitchenScene(t, tq, { vovan: 1, open, vovanArm: arm, routerOn: 0, plugX: 300, plugY: 1250 });
  T.knocks2.forEach((h, i) => boom('ТУК', 780 + i * 50, 420 - i * 50, t, h, { s: .35, fill: '#7a4a2a', d: .5 }));
  P(t, 'hero', heroX, heroY, hs, { sticker: tq > T.peel + .5 ? 0 : 1, stickerOff: peel, look: [0, -.8], eyeS: tq > T.peel ? 1.3 : 1, brow: .3, worry: tq > T.peel ? 1 : 0, mouth: tq > T.peel + .2 ? { wavy: true } : { o: .2 } });
  // the sticker travels to Вован's hand after the peel
  if (tq > T.peel + .5) {
    const u = ss(seg(tq, T.peel + .5, T.peel + .7));
    push(); translate(lerp(heroX + 120, 700, u), lerp(fh - 80, 680, u)); rotate(.8);
    shape(rr(-60, -18, 120, 36, 9), { fill: PAL.pink, lw: 5 }); pop();
  }
  Wd.grade({ tint: 'rgba(255,200,140,.25)' });
};
sc.final = (t, tq) => {
  cam(540, 920, 1.18);
  kitchenScene(t, tq, { vovan: 1, open: 1, vovanArm: [700, 700], routerOn: 0, plugX: 300, plugY: 1250 });
  push(); translate(700, 680); rotate(.8); shape(rr(-60, -18, 120, 36, 9), { fill: PAL.pink, lw: 5 }); pop();
  P(t, 'hero', 540, 1900, 1.25, { look: [0, -.8], worry: 1, brow: .5, mouth: { wavy: true } });
  const wave = Math.sin(tq * 12) * 40;
  P(t, 'babulya', 850, 1900, 1.1, { who: 'babulya', glasses: 1, look: [-.6, -.6], mouth: { sm: .8 }, blush: true, armL: { h: [-60 + wave, -230], bend: 10 } });
  tablet(930, 1640, .7, -.2, 1);
  boom('ДЗИНЬ!', 800, 520, t, T.lastDing, { s: .5, fill: '#ff5fb4' });
  Wd.grade({ tint: 'rgba(255,200,140,.25)' });
};
sc.black = () => screenRect('#000');

// cover: the hero yanks the plug, Бабуля shocked, title on top
function thumb() {
  frame(0, { amp: .55 });
  cam(400, 1250, 1.0);
  kitchenScene(0, 0, { routerOn: 0, plugX: 300, plugY: 1250 });
  plug(300, 1250, 1.0, 1.0);
  P(0, 'babulya', 700, 1560, 1.15, { glasses: 1, look: [-.6, -.3], eyeS: 1.4, worry: 1, mouth: { o: .6 } });
  tablet(700, 1560 - 175 * 1.15 + 40, .9, .05, 1);
  P(0, 'hero', 360, 1720, 1.2, { sticker: 1, face: -1, look: [-1, -.4], brow: .9, angry: true, mouth: { sealed: true }, armR: reach(360, 1720, 1.2, 325, 1275, -1, 10) });
  boom('ЧПОК!', 330, 900, .1, 0, { s: .5, fill: '#3a9a4a', rot: .1 });
  Wd.grade({ vig: .45, tint: 'rgba(255,200,140,.25)' });
  reset();
  push(); translate(540, 300); rotate(-.04);
  text('МОДЕР', 0, -80, { font: '900 150px Nunito', fill: '#ff5fb4', outlineW: 26, outlineCol: '#0c0e1c' });
  text('БАНИТ ВЖИВУЮ', 0, 70, { font: '900 108px Nunito', fill: '#ffffff', outlineW: 22, outlineCol: '#0c0e1c' });
  pop();
  push(); translate(540, 1780); rotate(.03);
  text('ДАЖЕ БАБУЛЮ?!', 0, 0, { font: '900 96px Nunito', fill: '#ffd23f', outlineW: 18, outlineCol: '#0c0e1c' });
  pop();
}

function render(t) {
  if (Q.get('thumb')) return thumb();
  frame(t, { amp: .55 });
  screenRect('#000');
  const sh = shotAt(t);
  sc[sh[2]](t, q(t));
  if (Q.get('poster')) {
    reset();
    text('БАН ВЖИВУЮ', 540, 330, { font: '900 130px Nunito', fill: '#ff5fb4', outlineW: 22, outlineCol: '#0c0e1c' });
  }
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
  add('blip', T.reports);
  add('steps', 5.4, { d: 2.2, rate: .4 }); add('chpok', T.plugBan); add('powerdown', T.plugBan + .05);
  add('tape', 11.7, { d: .8 }); add('tapeslap', T.tapeMute);
  for (const h of T.knocks1) add('knock', h);
  add('whoosh', T.pullBack);
  add('sparkle', B.vot);
  add('buzz', 24.9, { d: 1.5 }); add('kettle', 25.0, { d: 2.4, v: .35 });
  for (let k = 0; T.feed0 + k * .32 < 34.4; k++) add('notif', T.feed0 + k * .32);
  add('blip', 35.6);
  add('blip', 41.0); add('bonk', B.c412); add('bonk', B.c900); add('notif', B.vovanSaid);
  add('tire', B.tire);
  add('kettle', B.kettle, { d: 1.6, v: 1 });
  add('whoosh', B.flash);
  add('steps', 57.7, { d: 3.2, rate: .55 });
  add('blip', B.m4); add('blip', B.m2); add('blip', B.m0); add('door', T.doorOpen);
  add('notif', 62.3);
  add('chpok', T.plug); add('powerdown', T.plug + .05);
  for (const h of T.knocks2) add('knock', h);
  add('window', T.winOpen); add('peel', T.peel);
  add('notif', T.lastDing);
  return ev.sort((a, b) => a.t - b.t);
}

window.DUR = DUR;
window.render = render;
window.EV = events();
await document.fonts.load('900 68px Nunito');
await document.fonts.load('900 96px PT Mono');
render(Number(Q.get('t') ?? 0));
window.READY = true;
