// Round-head cast for «Бан вживую» (from «Три сердечка»): huge circle head, egg body in a jacket, stick limbs, dot eyes.
// Local origin = between the feet. At s = 1 a kid is ~470 px tall (head r 100).
import { clamp, lerp, hash, TAU } from '/core/lib.js';
import { text, g, push, pop, translate, rotate, scale, shape, fillOnly, stroke, ell, arc, rr, rect, dot, noodle, spline, zoom, tx, INK, S } from './toon.js';

export const PAL = {
  skin: '#f8dcb4', skinS: '#e9c193',
  hero: '#d8473f', heroS: '#b03630', heroHair: '#2b2431',
  lyokha: '#3f7fc4', lyokhaS: '#2f62a0', lyokhaHair: '#d97a2e',
  palych: '#c9342f', palychS: '#9f2622', stripe: '#f4f1e6',
  dad: '#5d8a58', dadS: '#476d43',
  vovan: '#3aa66a', vovanS: '#2c8452', vovanHair: '#3b2a20',
  babulya: '#9b6bc4', babulyaS: '#7d52a3', babulyaHair: '#d6d6dc',
  pink: '#ff5fb4', pinkS: '#d93c90',
  sosed: '#ecebe4', sosedS: '#cfcdc2', pants: '#3a4166', shoe: '#f5f3ee',
  heart: '#ff3b4e', heartS: '#c81d33',
  ghost: '#b9bcc4', ghostS: '#9a9ea8', ghostInk: '#6e7280',
};

// line width that scales with shot size, like the reference (thick ink in close-ups)
const LW = k => clamp(5.5 * zoom() * k, 3, 22);

// —— heart (local, centred, size = half width) ——
export function heartPts(x, y, r) {
  const p = [];
  for (let i = 0; i < 48; i++) {
    const a = i / 48 * TAU, sx = 16 * Math.sin(a) ** 3, sy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
    p.push([x + sx * r / 16, y + sy * r / 16]);
  }
  return p;
}
// row of hearts. n = full hearts, total slots = 3; pop = 0..1 animation of the heart at index n (bursting); flick = blink of the last one
export function hearts(x, y, r, o = {}) {
  const { n = 3, slots = 3, pop: pp = -1, flick = 0, grey = 0, gap = 2.35, glow = 1 } = o;
  for (let i = 0; i < slots; i++) {
    const hx = x + (i - (slots - 1) / 2) * r * gap;
    const full = i < n;
    if (!full && !(i === n && pp >= 0 && pp < 1)) {
      shape(heartPts(hx, y, r * .92), { fill: 'rgba(40,44,70,.18)', lw: LW(.5), line: 'rgba(28,33,70,.45)' });
      continue;
    }
    let sc = 1, al = 1;
    if (i === n && pp >= 0) { sc = 1 + pp * .9; al = 1 - pp; }
    if (full && flick && i === n - 1) al = .35 + .65 * (Math.floor(flick * 10) % 2);
    const lw = LW(.6);
    if (glow && !grey) fillOnly(ell(hx, y, r * 1.55 * sc, r * 1.45 * sc), `rgba(255,80,100,${.18 * al})`, { boil: 0 });
    shape(heartPts(hx, y, r * sc), {
      fill: grey ? '#a8acb6' : PAL.heart, lw, alpha: al, line: grey ? PAL.ghostInk : INK,
      shade: () => { fillOnly(ell(hx + r * .35 * sc, y + r * .45 * sc, r * .9 * sc, r * .7 * sc), grey ? '#9599a4' : PAL.heartS, { boil: 0 }); fillOnly(ell(hx - r * .45 * sc, y - r * .35 * sc, r * .22 * sc, r * .15 * sc), 'rgba(255,255,255,.85)', { boil: 0 }); },
    });
    if (i === n && pp > 0) {   // shards
      for (let k = 0; k < 7; k++) {
        const a = k / 7 * TAU + .4, d = r * (1 + pp * 2.6);
        g.globalAlpha = 1 - pp;
        shape(heartPts(hx + Math.cos(a) * d, y + Math.sin(a) * d + pp * pp * r * 2, r * .22), { fill: PAL.heart, lw: LW(.3) });
        g.globalAlpha = 1;
      }
    }
  }
}

// —— faces ——
function eyes(p, cx, cy, r, ink) {
  const [lx, ly] = p.look || [0, 0];
  const ex = r * .3, ew = r * .1, eh = r * .14;
  for (const sgn of [-1, 1]) {
    const x = cx + sgn * ex + lx * r * .13, y = cy - r * .02 + ly * r * .1;
    if (p.blink || p.closed) { stroke([[x - ew * 1.3, y], [x + ew * 1.3, y + (p.closed ? eh * .35 : 0)]], LW(.75), { line: ink }); continue; }
    if (p.dizzy) { stroke(spline([[x - ew, y], [x, y - eh], [x + ew, y], [x, y + eh], [x - ew * .5, y]], false, 5), LW(.5), { line: ink }); continue; }
    const big = p.eyeS ?? 1;
    fillOnly(ell(x, y, ew * big, eh * big), ink, { boil: 0 });
    fillOnly(ell(x - ew * .3, y - eh * .35, ew * .32, ew * .32), '#ffffff', { boil: 0 });
  }
  // brows
  const b = p.brow ?? 0, w = p.worry ?? 0;
  if (p.browsOn !== false) for (const sgn of [-1, 1]) {
    const x = cx + sgn * ex + lx * r * .1, y = cy - r * .27 - b * r * .06;
    stroke([[x - sgn * r * .1, y + w * r * .07 * -1 + (b < 0 ? 0 : 0)], [x + sgn * r * .1, y + w * r * .06 - b * r * .02 * -1 + (p.angry ? r * .07 : 0)]], LW(.6), { line: ink });
  }
  if (p.sweat) {
    const x = cx + r * .72, y = cy - r * .35;
    shape([[x, y - r * .14], [x + r * .07, y + r * .02], [x, y + r * .08], [x - r * .07, y + r * .02]], { fill: '#bfe6ff', lw: LW(.4), line: ink });
  }
  if (p.tear) {
    const x = cx - r * .3 + lx * r * .13, y = cy + r * .1;
    fillOnly(ell(x, y + p.tear * r * .18, r * .045, r * .07), '#8fd0ff', { boil: 0 });
  }
}
function mouth(p, cx, cy, r, ink) {
  const m = p.mouth || {}, o = m.o ?? 0, sm = m.sm ?? 0, y = cy + r * .33, w = r * .16 * (m.w ?? 1);
  if (m.wavy) {  // the reference's nervous zig-zag mouth
    const pts = []; for (let i = 0; i <= 8; i++) pts.push([cx - w * 1.1 + i * w * 2.2 / 8, y + (i % 2 ? -1 : 1) * r * .035]);
    stroke(pts, LW(.55), { line: ink }); return;
  }
  if (m.sealed) { // lips pressed: tight line + puffed cheeks
    stroke([[cx - w * .9, y], [cx + w * .9, y + r * .01]], LW(.8), { line: ink });
    stroke(arc(cx - w * 1.15, y, r * .05, r * .05, -1.2, 1.2, 6), LW(.4), { line: ink });
    stroke(arc(cx + w * 1.15, y, r * .05, r * .05, Math.PI - 1.2, Math.PI + 1.2, 6), LW(.4), { line: ink });
    return;
  }
  if (o > .08) {
    const hh = r * (.05 + .2 * o), ww = w * (.8 + .3 * o);
    shape(ell(cx, y + hh * .3, ww, hh), { fill: '#5b1d2a', lw: LW(.55), line: ink, shade: () => fillOnly(ell(cx, y + hh * 1.05, ww * .6, hh * .45), '#e2626f', { boil: 0 }) });
    return;
  }
  stroke(spline([[cx - w, y - sm * r * .06], [cx, y + sm * r * .06], [cx + w, y - sm * r * .06]], false, 6), LW(.55), { line: ink });
}

// —— hair / hats per character ——
const HAIR = {
  hero(r, col, ink) { // messy spikes
    const pts = [];
    const sp = [[-1.02, .05], [-.98, -.45], [-.82, -.58], [-.7, -.95], [-.45, -.8], [-.3, -1.18], [-.05, -.92], [.15, -1.2], [.35, -.9], [.62, -1.05], [.7, -.68], [.95, -.62], [.98, -.3], [1.02, .05], [.78, -.18], [.4, -.36], [0, -.3], [-.4, -.36], [-.78, -.18]];
    for (const [x, y] of sp) pts.push([x * r, y * r]);
    shape(pts, { fill: col, lw: LW(1), line: ink, shade: () => fillOnly(ell(-r * .3, -r * .75, r * .35, r * .1), 'rgba(255,255,255,.12)', { boil: 0 }) });
  },
  lyokha(r, col, ink) { // ginger bowl + cowlick
    shape([...arc(0, -r * .05, r * 1.03, r * 1.0, Math.PI, TAU, 22), [r * .9, -r * .1], [r * .5, -r * .3], [0, -r * .38], [-r * .5, -r * .3], [-r * .9, -r * .1]], { fill: col, lw: LW(1), line: ink });
    stroke(spline([[r * .05, -r * 1.0], [r * .12, -r * 1.25], [r * .35, -r * 1.22]], false, 6), LW(.8), { line: ink });
  },
  palych(r, col, ink) { // bald with side fringe; shine
    shape([...arc(0, 0, r * 1.02, r * 1.02, Math.PI * .95, Math.PI * 1.12, 6), [-r * .78, -r * .1]], { fill: '#6b5a4a', lw: LW(.7), line: ink });
    shape([...arc(0, 0, r * 1.02, r * 1.02, -Math.PI * .12, Math.PI * .05, 6), [r * .78, -r * .1]], { fill: '#6b5a4a', lw: LW(.7), line: ink });
    fillOnly(ell(-r * .35, -r * .7, r * .22, r * .09), 'rgba(255,255,255,.55)', { boil: 0, alpha: 1 });
  },
  sosed(r, col, ink) { // comb-over
    stroke(spline([[-r * .8, -r * .45], [-r * .2, -r * .95], [r * .5, -r * .85], [r * .85, -r * .4]], false, 8), LW(.7), { line: '#4a3c33' });
    stroke(spline([[-r * .75, -r * .3], [-r * .1, -r * .85], [r * .6, -r * .7]], false, 8), LW(.7), { line: '#4a3c33' });
  },
  vovan(r, col, ink) { // neat side part, slicked
    shape([...arc(0, -r * .05, r * 1.04, r * 1.0, Math.PI, TAU, 22), [r * 1.0, -r * .05], [r * .7, -r * .42], [r * .1, -r * .5], [-r * .35, -r * .62], [-r * .9, -r * .2]], { fill: col, lw: LW(1), line: ink });
    stroke([[-r * .35, -r * .62], [-r * .25, -r * .98]], LW(.5), { line: ink });
  },
  babulya(r, col, ink) { // grey hair + bun + curlers
    shape([...arc(0, -r * .05, r * 1.05, r * 1.0, Math.PI * 1.02, TAU - .02, 20), [r * .85, -r * .25], [r * .3, -r * .45], [-r * .3, -r * .45], [-r * .85, -r * .25]], { fill: col, lw: LW(1), line: ink });
    shape(ell(0, -r * 1.12, r * .32, r * .26), { fill: col, lw: LW(.9), line: ink });
    for (const [x, y, a] of [[-.62, -.62, -.7], [-.2, -.9, -.2], [.25, -.9, .2], [.65, -.6, .7]]) {
      push(); translate(x * r, y * r); rotate(a);
      shape(rr(-r * .17, -r * .08, r * .34, r * .16, r * .07), { fill: '#ff8fc4', lw: LW(.6), line: ink });
      pop();
    }
  },
  dad(r, col, ink) {
    shape([...arc(0, -r * .05, r * 1.02, r * .98, Math.PI * 1.02, TAU - .02, 18), [r * .85, -r * .3], [0, -r * .55], [-r * .85, -r * .3]], { fill: '#3e3430', lw: LW(1), line: ink });
  },
};

// —— full character ——
// p: {x,y,s, kind:'hero'|'lyokha'|'palych'|'sosed'|'dad'|'kid', jacket, look, blink, mouth, brow, worry, armL/armR:{h:[x,y] rel. shoulder, bend}, legL/legR: [dx,dy] foot offsets,
//     lean, tilt, face (-1 mirror), hearts:{n,pop,flick}, grey (0..1 ghost mix), wrap (bubble wrap), helmet, squash}
export function person(p) {
  const kind = p.kind || 'kid', grey = p.grey ?? 0, s = p.s ?? 1;
  const C = {
    hero: [PAL.hero, PAL.heroS, PAL.heroHair], lyokha: [PAL.lyokha, PAL.lyokhaS, PAL.lyokhaHair],
    palych: [PAL.palych, PAL.palychS, '#000'], vovan: [PAL.vovan, PAL.vovanS, PAL.vovanHair], babulya: [PAL.babulya, PAL.babulyaS, PAL.babulyaHair], sosed: [PAL.sosed, PAL.sosedS, '#000'], dad: [PAL.dad, PAL.dadS, '#000'],
    kid: [p.jacket || '#e7a83b', p.jacketS || '#c48a26', p.hairCol || '#5a3b2a'],
  }[kind];
  let [jk, jkS, hair] = C;
  let skin = PAL.skin, skinS = PAL.skinS, ink = INK, pants = PAL.pants, shoe = PAL.shoe;
  if (grey > 0) { const m = (a, b) => mix(a, b, grey); jk = m(jk, PAL.ghost); jkS = m(jkS, PAL.ghostS); hair = m(hair, '#8f939d'); skin = m(skin, '#cdd0d6'); skinS = m(skinS, '#b4b8c0'); ink = m(INK, PAL.ghostInk); pants = m(pants, '#8f939d'); }
  const big = kind === 'vovan' ? .85 : kind === 'palych' ? 1.18 : kind === 'sosed' ? 1.12 : kind === 'dad' ? 1.1 : 1;
  const bw = 78 * (kind === 'babulya' ? 1.3 : kind === 'vovan' ? .9 : kind === 'palych' ? 1.35 : kind === 'sosed' ? 1.4 : 1) , bh = 100 * big, legL = 85 * big, hr = 100 * (p.headS ?? 1);
  push(); translate(p.x, p.y); scale(s * (p.face === -1 ? -1 : 1), s);
  if (p.alpha != null) g.globalAlpha = p.alpha;
  const sq = p.squash ?? 1;
  scale(1 / Math.sqrt(sq), sq);
  // contact shadow
  if (!p.noShadow) fillOnly(ell(0, 4, 95 * big, 16), `rgba(20,24,50,${.22 * (1 - grey * .5)})`, { boil: 0 });
  rotate(p.lean ?? 0);
  const hipY = -legL, bodyCY = hipY - bh * .62, shY = bodyCY - bh * .42;
  // legs
  const lg = [p.legL || [0, 0], p.legR || [0, 0]];
  [-1, 1].forEach((sgn, i) => {
    const hx = sgn * bw * .38, fx = sgn * 30 * big + lg[i][0], fy = lg[i][1];
    if (p.sit) { stroke([[hx, hipY], [hx + 70, hipY + 5], [hx + 70, -4]], LW(1.25), { line: ink }); shape(ell(hx + 82, -4, 22, 11), { fill: shoe, lw: LW(.7), line: ink }); return; }
    shape(noodle([hx, hipY], [fx, fy - 6], sgn * -4, 13 * big, 12 * big), { fill: pants, lw: LW(.7), line: ink });
    shape(ell(fx + 8 * (p.face === -1 ? 1 : 1), fy - 6, 24 * big, 12 * big), { fill: shoe, lw: LW(.8), line: ink });
  });
  // back arm first (left), body, front arm
  const arm = (a, sgn) => {
    const sx = sgn * bw * .82, sy = shY + 14;
    const h = a?.h ?? [sgn * 24, 100];
    const hx = sx + h[0], hy = sy + h[1];
    shape(noodle([sx, sy], [hx, hy], (a?.bend ?? 18) * sgn, 13, 11), { fill: jk, lw: LW(.75), line: ink });
    shape(ell(hx, hy, 15 * big, 15 * big), { fill: skin, lw: LW(.75), line: ink });
  };
  arm(p.armL, -1);
  push(); translate(0, bodyCY); rotate(p.bodyTilt ?? 0);
  shape(ell(0, 0, bw, bh), {
    fill: jk, lw: LW(1.15), line: ink,
    shade: () => {
      fillOnly(ell(bw * .45, bh * .25, bw * .8, bh * .95), jkS, { boil: 0 });
      if (kind === 'palych') { stroke([[-bw * .55, -bh * .9], [-bw * .55, bh]], 10, { line: PAL.stripe, boil: 0 }); stroke([[bw * .55, -bh * .9], [bw * .55, bh]], 10, { line: PAL.stripe, boil: 0 }); }
      if (kind === 'sosed') { fillOnly(ell(0, -bh * .6, bw * .3, bh * .25), skin, { boil: 0 }); }
      if (kind === 'babulya') { // robe: collar + flower dots
        for (let i = 0; i < 9; i++) dot((hash(i * 3.3) - .5) * bw * 1.5, (hash(i * 7.1) - .5) * bh * 1.6, 7, '#f6d6ff');
        stroke([[0, -bh * .9], [-bw * .1, bh]], LW(.5), { line: ink });
      }
      if (kind === 'hero' || kind === 'kid' || kind === 'vovan') { // hoodie pocket + strings
        shape(rr(-bw * .45, bh * .15, bw * .9, bh * .45, 18), { fill: 'rgba(0,0,0,.08)', lw: LW(.5), line: ink });
        stroke([[-bw * .15, -bh * .75], [-bw * .17, -bh * .35]], LW(.4), { line: '#f4f1e6' }); stroke([[bw * .15, -bh * .75], [bw * .17, -bh * .35]], LW(.4), { line: '#f4f1e6' });
      }
      if (kind === 'lyokha') { stroke([[0, -bh], [0, bh]], LW(.5), { line: ink }); stroke([[-bw, -bh * .1], [bw, -bh * .1]], 8, { line: '#f4f1e6', boil: 0 }); }
    },
  });
  // hood ring / collar
  if (kind === 'hero' || kind === 'kid' || kind === 'vovan') shape(ell(0, -bh * .88, bw * .78, bh * .2), { fill: jk, lw: LW(1), line: ink });
  if (kind === 'palych') { stroke(spline([[-30, -bh * .95], [0, -bh * .55], [30, -bh * .95]], false, 6), LW(.4), { line: '#ddd' }); shape(rr(-12, -bh * .55, 24, 30, 6), { fill: '#c9c9c9', lw: LW(.6), line: ink }); }
  if (p.wrap) { // bubble wrap layer
    shape(ell(0, -4, bw * 1.18, bh * 1.12), { fill: 'rgba(225,240,255,.35)', lw: LW(.6), line: 'rgba(120,150,190,.9)' });
    for (let i = 0; i < 26; i++) { const a = hash(i * 3.1) * TAU, rr_ = Math.sqrt(hash(i * 7.7)) * .9; const x = Math.cos(a) * bw * rr_, y = Math.sin(a) * bh * rr_; fillOnly(ell(x, y, 10, 10), 'rgba(255,255,255,.55)', { boil: 0 }); stroke(arc(x, y, 10, 10, 3.6, 5.2, 5), 2, { line: 'rgba(110,140,180,.8)', boil: 0 }); }
  }
  pop();
  arm(p.armR, 1);
  // head
  const hy = shY - hr * .95;
  push(); translate(0, hy); rotate(p.tilt ?? 0);
  if (p.helmet) {
    shape(ell(0, 0, hr * 1.18, hr * 1.16), { fill: '#2e3440', lw: LW(1.2), line: ink, shade: () => fillOnly(ell(-hr * .5, -hr * .6, hr * .35, hr * .2), 'rgba(255,255,255,.35)', { boil: 0 }) });
    shape(rr(-hr * .78, -hr * .45, hr * 1.56, hr * .95, hr * .35), { fill: skin, lw: LW(.9), line: ink });
    eyes(p, 0, -hr * .02, hr * .9, ink); mouth({ ...p, mouth: { ...(p.mouth || {}), w: .7 } }, 0, -hr * .15, hr * .9, ink);
    stroke([[-hr * .9, hr * .55], [hr * .9, hr * .55]], LW(.6), { line: '#f2c230' });
    pop(); pop(); if (p.alpha != null) g.globalAlpha = 1; return;
  }
  shape(ell(0, 0, hr, hr), {
    fill: skin, lw: LW(1.25), line: ink,
    shade: () => fillOnly(ell(hr * .5, hr * .55, hr * .9, hr * .7), skinS, { boil: 0 }),
  });
  if (kind === 'lyokha') for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) dot(sx * hr * (.42 + k * .07), hr * (.2 + (k % 2) * .05), hr * .018, '#c8794a');
  if (p.blush) for (const sx of [-1, 1]) fillOnly(ell(sx * hr * .5, hr * .22, hr * .14, hr * .07), 'rgba(255,110,120,.45)', { boil: 0 });
  eyes(p, 0, 0, hr, ink); mouth(p, 0, 0, hr, ink);
  if (kind === 'palych' || kind === 'sosed') { // moustache
    shape(spline([[-hr * .3, hr * .2], [0, hr * .12], [hr * .3, hr * .2], [hr * .18, hr * .3], [0, hr * .24], [-hr * .18, hr * .3]], true, 5), { fill: '#5a4636', lw: LW(.6), line: ink });
  }
  (HAIR[kind] || HAIR.hero)(hr, hair, ink);
  if (kind === 'kid' && p.cap) shape([...arc(0, -hr * .1, hr * 1.02, hr * .95, Math.PI, TAU, 16), [hr * 1.45, -hr * .12], [hr * .9, -hr * .05]], { fill: p.cap, lw: LW(1), line: ink });
  if (p.glasses) for (const sx of [-1, 1]) shape(ell(sx * hr * .3, -hr * .02, hr * .2, hr * .17), { fill: 'rgba(220,240,255,.25)', lw: LW(.6), line: ink });
  if (p.glasses) stroke([[-hr * .1, -hr * .04], [hr * .1, -hr * .04]], LW(.5), { line: ink });
  if (p.headset) { stroke(arc(0, -hr * .1, hr * 1.08, hr * 1.05, Math.PI * 1.05, TAU - .15, 16), LW(1.4), { line: '#30333d' }); shape(rr(-hr * 1.2, -hr * .3, hr * .3, hr * .5, hr * .1), { fill: '#30333d', lw: LW(.7), line: ink }); shape(rr(hr * .9, -hr * .3, hr * .3, hr * .5, hr * .1), { fill: '#30333d', lw: LW(.7), line: ink }); stroke(spline([[hr * 1.0, hr * .15], [hr * .7, hr * .5], [hr * .3, hr * .42]], false, 6), LW(.6), { line: '#30333d' }); }
  if (p.tape) { push(); translate(0, hr * .36); rotate(-.08); shape(rr(-hr * .38, -hr * .1, hr * .76, hr * .2, 4), { fill: '#d9c9a0', lw: LW(.6), line: ink }); pop(); }
  if (p.crown) {
    const cpts = [[-hr * .62, -hr * .62], [-hr * .62, -hr * 1.25], [-hr * .32, -hr * .95], [0, -hr * 1.38], [hr * .32, -hr * .95], [hr * .62, -hr * 1.25], [hr * .62, -hr * .62]];
    shape(cpts, { fill: '#e8b84a', lw: LW(.9), line: ink, shade: () => fillOnly(rect(-hr, -hr * .8, hr * 2, hr * .2), '#c99634', { boil: 0 }) });
    dot(0, -hr * .8, hr * .06, '#e33a45');
  }
  if (p.sticker != null && p.sticker > 0) { // pink "МОДЕР" sticker on the forehead (sticker = 0..1 alpha; stickerOff = peel 0..1)
    const off = p.stickerOff ?? 0;
    push(); translate(off * hr * 1.6, -hr * .48 - off * hr * .4); rotate(-.06 + off * .9); g.globalAlpha = p.sticker;
    fillOnly(rr(-hr * .48, -hr * .16, hr * .96, hr * .32, hr * .08), 'rgba(255,95,180,.35)', { boil: 0 });
    shape(rr(-hr * .42, -hr * .13, hr * .84, hr * .26, hr * .07), { fill: PAL.pink, lw: LW(.6), line: ink });
    tx; g.globalAlpha = p.sticker;
    textW('МОДЕР', 0, hr * .01, hr * .2);
    g.globalAlpha = 1; pop();
  }
  if (p.bump) { shape(ell(hr * .2, -hr * .98, hr * .16, hr * .12), { fill: '#f3b4a0', lw: LW(.6), line: ink }); }
  pop();
  pop();
  if (p.alpha != null) g.globalAlpha = 1;
  // hearts float above the head (not mirrored, not tilted)
  if (p.hearts) {
    const top = (shY - hr * .95 - hr - 60) * s * (p.squash ?? 1);
    hearts(p.x, p.y + top + Math.sin((p.t ?? 0) * 2.2) * 6, 26 * s * (p.heartS ?? 1), { ...p.hearts, grey: grey > .5 });
  }
}

// colour mix
export function mix(a, b, t) {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map(sh => Math.round(lerp((A >> sh) & 255, (B >> sh) & 255, t)));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}

// props
export function ball(x, y, r, rot = 0) {
  push(); translate(x, y); rotate(rot);
  shape(ell(0, 0, r, r), { fill: '#f08a2c', lw: LW(.9), shade: () => fillOnly(ell(r * .35, r * .4, r * .8, r * .6), '#c96a1a', { boil: 0 }) });
  stroke([[-r, 0], [r, 0]], LW(.5)); stroke(arc(-r * 1.4, 0, r * .9, r * .9, -.8, .8, 8), LW(.5)); stroke(arc(r * 1.4, 0, r * .9, r * .9, Math.PI - .8, Math.PI + .8, 8), LW(.5));
  pop();
}
export function umbrella(x, y, s, col = '#3b6fb5', rot = 0) {
  push(); translate(x, y); rotate(rot); scale(s);
  stroke([[0, 0], [0, 150]], LW(.6)); stroke(arc(-14, 150, 14, 14, 0, Math.PI, 8), LW(.6));
  shape([[-12, 0], [12, 0], [26, 120], [-26, 120]], { fill: col, lw: LW(.7) });
  pop();
}
export function jar(x, y, s, open = 0) {
  push(); translate(x, y); scale(s);
  shape(rr(-45, -110, 90, 110, 18), { fill: 'rgba(200,230,200,.55)', lw: LW(.8) });
  for (const [a, b] of [[-20, -70], [12, -50], [-8, -30], [18, -85]]) shape(ell(a, b, 11, 22), { fill: '#6f9a3a', lw: LW(.4) });
  shape(rr(-48, -130 - open * 60, 96, 24, 6), { fill: '#d8b23a', lw: LW(.8) });
  pop();
}
export function backpack(x, y, s, col = '#2f9a68') {
  push(); translate(x, y); scale(s);
  shape(rr(-55, -70, 110, 140, 30), { fill: col, lw: LW(.9), shade: () => fillOnly(rr(-40, 0, 80, 50, 14), 'rgba(0,0,0,.15)', { boil: 0 }) });
  stroke(arc(0, -70, 30, 25, Math.PI, TAU, 10), LW(.8));
  pop();
}

// world text inside the person transform (font size in local units)
function textW(str, x, y, size) { text(str, x, y, { font: `900 ${Math.round(size)}px Nunito`, fill: '#ffffff', outlineW: size * .22, outlineCol: '#7a1450' }); }

// —— props for «Бан вживую» ——
export function router(x, y, s, lights = 1, t = 0) {
  push(); translate(x, y); scale(s);
  stroke([[-50, -40], [-70, -150]], LW(.9)); stroke([[50, -40], [70, -150]], LW(.9));
  shape(rr(-95, -50, 190, 70, 16), { fill: '#f0f0ea', lw: LW(.9), shade: () => fillOnly(rect(-95, 0, 190, 30), '#d2d2c8', { boil: 0 }) });
  for (let i = 0; i < 4; i++) dot(-48 + i * 32, -15, 6, lights && (Math.floor(t * 6 + i * 1.7) % 3) ? '#38e07a' : (lights ? '#1f8a48' : '#555a60'));
  pop();
}
export function plug(x, y, s, rot = 0) {
  push(); translate(x, y); rotate(rot); scale(s);
  shape(rr(-18, -28, 36, 56, 8), { fill: '#2e313a', lw: LW(.7) });
  stroke([[-8, -28], [-8, -48]], LW(.6)); stroke([[8, -28], [8, -48]], LW(.6));
  pop();
}
export function bike(x, y, s, flat = 0, rot = 0) {
  push(); translate(x, y); scale(s);
  const wheel = (cx, f) => { push(); translate(cx, -70 + f * 20); scale(1, 1 - f * .45); shape(ell(0, 0, 70, 70), { fill: 'rgba(0,0,0,0)', lw: LW(1.3) }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + rot; stroke([[0, 0], [Math.cos(a) * 62, Math.sin(a) * 62]], LW(.3)); } pop(); };
  wheel(-110, 0); wheel(110, flat);
  stroke([[-110, -70], [-20, -70], [40, -170], [-60, -170], [-110, -70]], LW(1.1), { line: '#d8473f' });
  stroke([[40, -170], [110, -70]], LW(1.1), { line: '#d8473f' }); stroke([[-20, -70], [-60, -170], [-70, -200]], LW(1), { line: '#d8473f' });
  shape(rr(-100, -212, 64, 18, 8), { fill: '#2e313a', lw: LW(.6) }); stroke([[40, -170], [30, -230], [70, -240]], LW(.9));
  pop();
}
export function ladder(x, y0, y1, s = 1) {
  stroke([[x - 45 * s, y0], [x - 30 * s, y1]], LW(1.2), { line: '#9aa0a8' }); stroke([[x + 45 * s, y0], [x + 30 * s, y1]], LW(1.2), { line: '#9aa0a8' });
  for (let k = y0 - 60 * s; k > y1; k -= 80 * s) { const u = (y0 - k) / (y0 - y1); stroke([[x - lerp(45, 30, u) * s, k], [x + lerp(45, 30, u) * s, k]], LW(.9), { line: '#9aa0a8' }); }
}
export function kettle(x, y, s, steam = 0, t = 0) {
  push(); translate(x, y); scale(s);
  shape([[-70, 0], [70, 0], [55, -110], [-55, -110]], { fill: '#e44b3f', lw: LW(.9), shade: () => fillOnly(rect(10, -110, 80, 110), '#b9352c', { boil: 0 }) });
  shape(ell(0, -115, 40, 12), { fill: '#2e313a', lw: LW(.6) });
  stroke([[55, -80], [110, -120], [125, -135]], LW(1.2), { line: '#e44b3f' });
  stroke(arc(0, -110, 55, 60, Math.PI * 1.1, Math.PI * 1.9, 10), LW(.9));
  if (steam > 0) for (let i = 0; i < 4; i++) { const u = (t * .9 + i / 4) % 1; fillOnly(ell(135 + u * 60 + Math.sin(u * 9 + i) * 12, -145 - u * 200, 20 + u * 30, 16 + u * 24), `rgba(255,255,255,${.75 * steam * (1 - u)})`, { boil: 0 }); }
  pop();
}
export function tablet(x, y, s, rot = 0, glow = 1) {
  push(); translate(x, y); rotate(rot); scale(s);
  shape(rr(-90, -65, 180, 130, 14), { fill: '#2e313a', lw: LW(.8) });
  fillOnly(rr(-78, -54, 156, 108, 8), glow ? '#ffd6e6' : '#3a3f4c', { boil: 0 });
  if (glow) { fillOnly(ell(-20, -5, 30, 26), '#ff5a7a', { boil: 0 }); fillOnly(ell(15, 0, 26, 22), '#ff8aa6', { boil: 0 }); fillOnly(rect(-60, 32, 120, 10), '#c0406a', { boil: 0 }); }
  pop();
}
// greeting card: roses + kitten + "Доброе утро!"
export function postcard(x, y, w, h, k = 0) {
  push(); translate(x, y);
  shape(rr(-w / 2, -h / 2, w, h, 14), { fill: ['#ffe3ef', '#fff1c9', '#e4f3ff'][k % 3], lw: LW(.7), shade: () => fillOnly(rect(-w / 2, h * .2, w, h * .3), 'rgba(255,170,200,.35)', { boil: 0 }) });
  for (let i = 0; i < 3; i++) { const rx = -w * .32 + i * w * .14, ry = -h * .08 + (i % 2) * h * .08; fillOnly(ell(rx, ry, w * .07, w * .065), '#e8344e', { boil: 0 }); stroke(arc(rx, ry, w * .035, w * .03, 0, 5, 8), 2, { line: '#9a1830', boil: 0 }); }
  // kitten
  fillOnly(ell(w * .25, h * .02, w * .12, w * .11), '#f2a24a', { boil: 0 });
  fillOnly([[w * .15, -h * .02], [w * .17, -h * .2], [w * .22, -h * .06]], '#f2a24a', { boil: 0 }); fillOnly([[w * .35, -h * .02], [w * .33, -h * .2], [w * .28, -h * .06]], '#f2a24a', { boil: 0 });
  dot(w * .21, h * .0, w * .012, INK); dot(w * .29, h * .0, w * .012, INK);
  text('Доброе утро!', 0, -h * .33, { font: `900 ${Math.round(h * .14)}px Nunito`, fill: '#d11d63', outlineW: h * .03, outlineCol: '#ffffff' });
  text('хорошего четверга', 0, h * .36, { font: `900 ${Math.round(h * .085)}px Nunito`, fill: '#7a4ab8' });
  // sparkles
  for (let i = 0; i < 5; i++) { const sx = (hash(i + k) - .5) * w * .9, sy = (hash(i * 3 + k) - .5) * h * .9; fillOnly([[sx, sy - 10], [sx + 3, sy - 3], [sx + 10, sy], [sx + 3, sy + 3], [sx, sy + 10], [sx - 3, sy + 3], [sx - 10, sy], [sx - 3, sy - 3]], '#ffd23f', { boil: 0 }); }
  pop();
}

// —— props for «Холодильник на 20 открытий» ——
export function olivier(x, y, s) {
  push(); translate(x, y); scale(s);
  shape([[-90, -60], [90, -60], [60, 0], [-60, 0]], { fill: '#ffffff', lw: LW(.8) });
  shape([...arc(0, -60, 85, 50, Math.PI, TAU, 14)], { fill: '#f3e29a', lw: LW(.7) });
  for (let i = 0; i < 9; i++) fillOnly(rr(-60 + hash(i) * 110, -95 + hash(i + 5) * 30, 16, 14, 3), ['#e86a5a', '#6bb35a', '#f6f1d8'][i % 3], { boil: 0 });
  pop();
}
export function cake(x, y, s) {
  push(); translate(x, y); scale(s);
  shape(ell(0, 0, 110, 18), { fill: '#e8e8ef', lw: LW(.6) });
  shape(rr(-90, -110, 180, 110, 16), { fill: '#f7c6d6', lw: LW(.8), shade: () => fillOnly(rect(20, -110, 80, 110), '#e7a8bd', { boil: 0 }) });
  shape(rr(-92, -118, 184, 26, 12), { fill: '#fff6f0', lw: LW(.6) });
  for (let i = 0; i < 4; i++) shape(ell(-60 + i * 40, -126, 13, 13), { fill: '#e8344e', lw: LW(.5) });
  pop();
}
export function holodets(x, y, s, t = 0) {
  push(); translate(x, y); scale(s);
  shape(ell(0, 0, 110, 20), { fill: '#ffffff', lw: LW(.6) });
  const j = 1 + Math.sin(t * 18) * .04;
  push(); scale(1 / j, j);
  shape(rr(-80, -95, 160, 95, 18), { fill: 'rgba(214,190,140,.85)', lw: LW(.8) });
  for (let i = 0; i < 5; i++) fillOnly(ell(-45 + i * 22, -50 + hash(i) * 30, 10, 8), '#d9895a', { boil: 0 });
  pop(); pop();
}
export function spoon(x, y, s, rot = 0) {
  push(); translate(x, y); rotate(rot); scale(s);
  stroke([[0, 0], [0, -110]], LW(1.2), { line: '#9aa0a8' });
  shape(ell(0, -135, 22, 32), { fill: '#d9dde3', lw: LW(.6) });
  pop();
}
export function camcorder(x, y, s, rec = 0, t = 0) {
  push(); translate(x, y); scale(s);
  shape(rr(-70, -45, 120, 90, 14), { fill: '#2e313a', lw: LW(.8) });
  shape([[50, -30], [95, -45], [95, 45], [50, 30]], { fill: '#3a3f4c', lw: LW(.7) });
  shape(ell(98, 0, 10, 40), { fill: '#6aa6ff', lw: LW(.5) });
  if (rec && Math.floor(t * 2) % 2 === 0) dot(-45, -22, 11, '#ff3b4e');
  pop();
}
// cat: sits (origin = floor under the body)
export function cat(p) {
  const s = p.s ?? 1;
  push(); translate(p.x, p.y); scale(s * (p.face === -1 ? -1 : 1), s);
  const col = '#f0a24a', colS = '#d4832e';
  if (!p.noShadow) fillOnly(ell(0, 4, 80, 12), 'rgba(20,24,50,.22)', { boil: 0 });
  stroke(spline([[60, -20], [120, -30], [130, -110], [110 + Math.sin((p.t ?? 0) * 3) * 20, -150]], false, 8), LW(2.6), { line: col });
  shape(ell(0, -70, 75, 75), { fill: col, lw: LW(1), shade: () => fillOnly(ell(30, -60, 50, 60), colS, { boil: 0 }) });
  for (const sx of [-1, 1]) shape(ell(sx * 35, -8, 22, 12), { fill: col, lw: LW(.7) });
  push(); translate(0, -170);
  for (const sx of [-1, 1]) shape([[sx * 30, -40], [sx * 62, -98], [sx * 70, -20]], { fill: col, lw: LW(.8) });
  shape(ell(0, 0, 72, 64), { fill: col, lw: LW(1) });
  for (let k = 0; k < 3; k++) stroke([[-12 + k * 12, -60], [-12 + k * 12, -40]], LW(.5), { line: colS });
  const lk = p.look || [0, 0], eS = p.eyeS ?? 1;
  for (const sx of [-1, 1]) {
    if (p.closed) stroke(arc(sx * 26, -2, 12, 6, 0, Math.PI, 6), LW(.6));
    else { shape(ell(sx * 26, -4, 15 * eS, 18 * eS), { fill: '#fff', lw: LW(.5) }); dot(sx * 26 + lk[0] * 6, -4 + lk[1] * 6, 7 * eS, INK); }
  }
  fillOnly([[-8, 16], [8, 16], [0, 24]], '#e86a7a', { boil: 0 });
  stroke([[0, 24], [-10, 32]], LW(.4)); stroke([[0, 24], [10, 32]], LW(.4));
  for (const sx of [-1, 1]) for (const dy of [-4, 8]) stroke([[sx * 30, 22 + dy * .3], [sx * 80, 14 + dy]], LW(.3));
  pop();
  pop();
}
// fridge: origin = floor at the centre; open 0..1 swings the main door to the left; n = counter; o.lock
export function fridge(x, y, s, o = {}) {
  const t = o.t ?? 0, open = o.open ?? 0, w = 420, h = 1120;
  push(); translate(x, y); scale(s);
  fillOnly(ell(0, 6, 260, 26), 'rgba(20,24,50,.25)', { boil: 0 });
  shape(rr(-w / 2, -h, w, h, 34), { fill: '#f4f5f2', lw: LW(1.1), shade: () => fillOnly(rect(w * .25, -h, w * .25, h), '#dcdedb', { boil: 0 }) });
  stroke([[-w / 2, -h + 330], [w / 2, -h + 330]], LW(.6));
  stroke([[w / 2 - 50, -h + 120], [w / 2 - 50, -h + 260]], LW(2.2), { line: '#aeb3ba' });
  // interior (when open)
  if (open > 0) {
    shape(rr(-w / 2 + 16, -h + 346, w - 32, h - 370, 10), { fill: '#fff4c4', lw: LW(.7) });
    fillOnly(rr(-w / 2 + 16, -h + 346, w - 32, h - 370, 10), `rgba(255,236,150,${.35 + .15 * Math.sin(t * 7)})`, { boil: 0 });
    for (let k = 1; k < 3; k++) stroke([[-w / 2 + 20, -h + 346 + k * 250], [w / 2 - 20, -h + 346 + k * 250]], LW(.6), { line: '#c9cfd6' });
    const it = o.items ?? {};
    if (it.olivier) olivier(-70, -h + 590, .9);
    if (it.cake) cake(80, -h + 590, .85);
    if (it.holo) holodets(0, -h + 840, .9, t);
    if (it.bowl) shape([[-60, -h + 560], [60, -h + 560], [40, -h + 520], [-40, -h + 520]], { fill: '#ffffff', lw: LW(.6) });
    if (o.cat) cat({ x: -20, y: -h + 840, s: .75, t, closed: true });
    // door swung open to the left (foreshortened)
    const dw = w * (1 - open) + 60 * open, dx = -w / 2 - (open > .5 ? dw : 0);
    shape([[dx, -h + 340], [dx + dw, -h + 340 + (open > .5 ? 0 : 0)], [dx + dw, -20], [dx, -20 - 40 * open]], { fill: '#eceeea', lw: LW(1) });
  } else {
    stroke([[w / 2 - 50, -h + 400], [w / 2 - 50, -h + 680]], LW(2.2), { line: '#aeb3ba' });
    // counter display
    if (o.n != null) {
      const red = o.lock || o.n >= 19, bump = o.bumpAt != null && t >= o.bumpAt ? 1 + .35 * Math.exp(-(t - o.bumpAt) * 9) : 1;
      push(); translate(-20, -h + 470); scale(bump);
      shape(rr(-125, -62, 250, 124, 18), { fill: '#1d1f28', lw: LW(.8) });
      text(`${o.n}/20`, 0, 6, { font: '900 78px PT Mono', fill: red ? '#ff3b4e' : '#38e07a' });
      pop();
    }
    for (const m of o.magnets ?? []) shape(ell(m[0], m[1], 22, 22), { fill: m[2], lw: LW(.5) });
  }
  if (o.lock) {
    const u = o.lockIn ?? 1;
    stroke([[-w / 2 - 20, -h + 700 - (1 - u) * 300], [w / 2 + 20, -h + 640 - (1 - u) * 300]], LW(3.2), { line: '#8a8f99' });
    stroke([[-w / 2 - 20, -h + 700 - (1 - u) * 300], [w / 2 + 20, -h + 640 - (1 - u) * 300]], LW(1), { line: '#c9ced6', boil: 0 });
    push(); translate(40, -h + 700 - (1 - u) * 300);
    stroke(arc(0, -20, 40, 48, Math.PI, TAU, 10), LW(2), { line: '#8a8f99' });
    shape(rr(-60, -20, 120, 100, 16), { fill: '#e0b23a', lw: LW(1) }); dot(0, 25, 12, INK);
    pop();
  }
  pop();
}
