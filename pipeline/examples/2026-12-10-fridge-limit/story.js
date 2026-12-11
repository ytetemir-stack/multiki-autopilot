export const DUR = 57.2;
export const CUT = 56.6;
export const q = t => Math.floor(t * 12 + 1e-6) / 12;

// voice start times (s)
export const VO = { n01: .3, n02: 5.9, n03: 14.3, d01: 18.3, n04: 20.5, d02: 31.6, n05: 35.4, n06: 43.1, d03: 54.4 };

// [t0, t1, scene, place]
export const SHOTS = [
  [0, 5.9, 'hook', 'kitchen'],
  [5.9, 9.4, 'dad', 'kitchen'],
  [9.4, 14.1, 'cat', 'kitchen'],
  [14.1, 18.1, 'morning', 'kitchen'],
  [18.1, 20.3, 'draught', 'kitchen'],
  [20.3, 25.0, 'nye', 'kitchen'],
  [25.0, 31.4, 'inside', 'kitchen'],
  [31.4, 35.2, 'guard', 'kitchen'],
  [35.2, 38.0, 'setcam', 'kitchen'],
  [38.0, 42.9, 'footage', 'night'],
  [42.9, 47.9, 'carry', 'kitchen'],
  [47.9, 51.8, 'sleepwalk', 'night'],
  [51.8, 54.2, 'feast', 'night'],
  [54.2, CUT, 'final', 'kitchen'],
  [CUT, DUR, 'black', 'black'],
];
export const shotAt = t => SHOTS.find(([a, b]) => t >= a && t < b) ?? SHOTS.at(-1);

export const T = {};

// music cues
export const CUES = [
  { name: 'bounce', t0: 0, t1: 14.1 },
  { name: 'mystery', t0: 14.1, t1: 20.3 },
  { name: 'tension', t0: 20.3, t1: 35.2 },
  { name: 'mystery2', t0: 35.2, t1: 42.9 },
  { name: 'hero', t0: 42.9, t1: 47.9 },
  { name: 'warm', t0: 47.9, t1: 54.2 },
];
