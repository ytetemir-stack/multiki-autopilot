export const DUR = 80.3;
export const CUT = 79.7;
export const q = t => Math.floor(t * 12 + 1e-6) / 12;

// voice start times (s)
export const VO = {
  n01: .3, n02: 5.6, n03: 10.8, n04: 17.6, v01: 21.7, n05: 24.8, n06: 34.6, v02: 37.5, n07: 41.0,
  n08: 51.4, n09: 57.8, b01: 61.6, n10: 65.0, b02: 67.0, n11: 69.3, v03: 73.8, b03: 77.2,
};

// [t0, t1, scene, place]
export const SHOTS = [
  [0, 5.3, 'hook', 'room'],
  [5.3, 10.6, 'ban', 'gamer'],
  [10.6, 13.7, 'mute', 'gamer'],
  [13.7, 17.4, 'warn', 'facade'],
  [17.4, 20.1, 'vovan', 'throne'],
  [20.1, 21.6, 'stickerClose', 'room'],
  [21.6, 24.6, 'trust', 'throne'],
  [24.6, 27.6, 'wake', 'bedroom'],
  [27.6, 34.4, 'feed', 'phone'],
  [34.4, 37.4, 'geo', 'phone'],
  [37.4, 40.8, 'legend', 'throne'],
  [40.8, 49.2, 'crisis', 'bedroom'],
  [49.2, 51.1, 'tire', 'yard'],
  [51.1, 57.6, 'realize', 'bedroom'],
  [57.6, 61.4, 'sneak', 'hall'],
  [61.4, 64.7, 'grandma', 'kitchen'],
  [64.7, 69.2, 'unplug', 'kitchen'],
  [69.2, 72.2, 'proud', 'kitchen'],
  [72.2, 77.0, 'window', 'kitchen'],
  [77.0, CUT, 'final', 'kitchen'],
  [CUT, DUR, 'black', 'black'],
];
export const shotAt = t => SHOTS.find(([a, b]) => t >= a && t < b) ?? SHOTS.at(-1);

// fixed beats (word-locked beats are computed in main.js from voices/words.json)
export const T = {
  reports: 2.6,
  plugBan: 9.25,
  tapeMute: 12.5,
  knocks1: [14.5, 14.8, 15.1], pullBack: 15.6,
  feed0: 27.85,
  doorOpen: 61.1,
  plug: 66.4,
  knocks2: [72.45, 72.75, 73.05], winOpen: 73.4, peel: 76.35,
  lastDing: 79.25,
};

// music cues (names are the score's cue slots)
export const CUES = [
  { name: 'mystery', t0: 0, t1: 17.4 },
  { name: 'bounce', t0: 17.4, t1: 24.6 },
  { name: 'mystery2', t0: 24.6, t1: 40.8 },
  { name: 'tension', t0: 40.8, t1: 51.1 },
  { name: 'hero', t0: 57.6, t1: 61.1 },
  { name: 'warm', t0: 69.2, t1: 72.2 },
];
