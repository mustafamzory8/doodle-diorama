'use strict';
// The Pills Against the Comet. Halley's comet, May 1910. Facts and sources: facts.md
const over = (t, a, b) => { const u = clamp((t - a) / (b - a)); return u < 1 ? 1 - Math.pow(1 - u, 3) * Math.cos(u * 5) : 1; };   // comes with a small swing over the end
const toss = (t, t0, d, a, b, h) => { const u = clamp((t - t0) / d); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + h * 4 * u * (1 - u), lerp(a[2], b[2], u)]; };
const SM = SETS.pillshop.marks.seller, STAND = { eye: [-.9, 1.5, -.95], at: [-1.02, 1.42, 2.5], fov: 45 }, BOX = { eye: [-1.42, 1.54, .86], at: [-1.5, 1.52, 2.5], fov: 45 };
const FAMILY = SETS.parlour.marks, CROWD = [['father', -1.42, .55], ['mother', -.86, .5], ['granny', -1.98, -.05], ['banker', -1.16, -.2], ['cook', -.5, -.15], ['grandpa', -1.72, -.85], ['woman', -.9, -.95], ['farmer', -1.32, -1.2]];
const cash = { k: 'cash' };

film({
  title: 'The Pills Against the Comet',
  music: { mood: 'sly', marks: ['2.5u', '4.93n', '9.33r', '10.6u'] },
  shots: [
    // 1. the thing itself, then the man who sells it, and what it is for behind him in the window
    { say: 'He sold', set: 'pillshop', cam: [{ ...BOX, t: .05 }, { ...STAND, t: .55, ease: 'land' }], focus: 'seller', blur: .2,
      who: (t) => [
        { who: 'seller', at: SM, pose: act(t, [{ t: 0, face: 'grin', look: [.6, 0], armR: { to: [50, -134], bend: 8, hold: 'pillbox', front: 1 }, armL: 'hip' }, { t: .36, face: 'sly', look: [.1, 0], lean: 3 }, { t: .66, face: 'scared', look: [-.8, -.3], turn: -.3, armL: { to: [-60, -170], bend: 8 }, lean: 6 }, { t: 1.1, face: 'shock', look: [-.4, -.2], armL: 'cheeks' }, { t: 1.32, face: 'grin', look: [.2, 0], turn: 0, lean: -3 }], { seed: 2 }) },
      ],
      sfx: [[.02, 'pop', .3], [.68, 'gasp', .22], [1.34, 'chuckle', .25]] },
    // 2. over his shoulder: everybody wants one
    { say: 'and people', set: 'pillshop', come: { k: 'whip', d: .2 }, cam: [{ eye: [-1.4, 2.16, 3.4], at: [-1.2, 1.3, .1], fov: 53, t: 0 }, { eye: [-1.38, 2.12, 3.22], at: [-1.2, 1.32, .1], fov: 52, t: 1.1, ease: 'line' }], focus: [-1.2, 1.4, .1], blur: .2,
      who: (t) => [
        { who: 'seller', at: [SM[0] + .07, 0, SM[2]], minor: true, pose: { back: true, armL: { to: [-46, -150 - 14 * Math.sin(t * 16)], bend: 8 }, armR: { to: [48, -146 + 14 * Math.sin(t * 16)], bend: 8 }, lean: 1.6 * Math.sin(t * 9) } },
        ...CROWD.map(([who, x, z], i) => ({ who, at: [x, 0, z], minor: i > 1, pose: { ...act(t + i * .07, [{ t: 0, face: ['scared', 'worried', 'shock', 'scared', 'worried', 'shock', 'scared', 'worried'][i], look: [.1, -.3] }, { t: .34 + .03 * i, face: ['joy', 'star', 'grin', 'happy', 'love', 'laugh', 'joy', 'star'][i], look: [0, -.2] }], { seed: i + 4 }), armR: i % 2 ? { k: 'up', hold: t > .5 + i * .04 ? { k: 'pillbox', s: .66 } : cash } : { to: [36, -190 + 8 * Math.sin(t * 14 + i)], bend: 8, hold: t > .56 + i * .03 ? { k: 'pillbox', s: .66 } : cash }, armL: i % 3 ? { to: [-40, -178 + 10 * Math.sin(t * 13 + i * 2)], bend: 8 } : 'cheer', air: i > 1 ? 58 * Math.max(0, Math.sin(t * 7.4 + i * 2.1)) : 9 * Math.abs(Math.sin(t * 9 + i * 1.7)) } })), // the ones behind jump to be seen
        ...[0, 1, 2, 3].map(i => { const t0 = .1 + i * .15; return t > t0 && t < t0 + .4 && { who: 'flybox', id: 'fb' + i, size: .6, at: toss(t, t0, .4, [SM[0] + .32 - .5 * (i % 2), 2.12, SM[2] - .75], [[-1.9, -.7, -1.5, -1.0][i], 2.12, -.9], .42), pose: { a: (t - t0) * 700 * (i % 2 ? 1 : -1) } }; }),
      ].filter(Boolean),
      sfx: [[.1, 'cheer', .32], [.22, 'coins', .45], [.55, 'cash', .5]] },
    // 3. three keyholes, three eyes, three plugs
    { say: 'They plugged', set: 'door', come: 'cut', cam: [{ eye: [.24, 1.52, 2.75], at: [.02, 1.45, 0], fov: 41, t: 0 }, { eye: [.02, 1.5, 2.45], at: [0, 1.46, 0], fov: 41, t: 1.23, ease: 'line' }], focus: [0, 1.5, 0], blur: .2,
      o: (t) => ({ in: [over(t, .27, .4), over(t, .57, .7), over(t, .85, .98)] }),
      who: (t) => KEYS.map(([x, y, s], i) => { const T = t + i * .06, look = T < .16 ? [.5, -.9] : T < .3 ? [-.8, -.1] : T < .5 ? [.8, .1] : T < .66 ? [-.4, .8] : [.6, -.6]; return { who: 'peep', id: 'eye' + i, at: [x, y, -.2], size: s * (i === 1 ? .98 : 1), shadow: false, minor: true, pose: { px: look[0], py: look[1], big: [1, .94, 1.12][i], shut: T > .16 && T < .22, brow: T < .3 ? 2 : 0, lash: i === 1, hair: ['#6b4329', '#a8502a', '#a8502a'][i] } }; }),
      shake: [[.3, .14, .14], [.6, .14, .14], [.88, .18, .16]], sfx: [[.3, 'pop', .6, -.1], [.6, 'squeak', .3], [.62, 'pop', .55, .1], [.88, 'paper', .4], [.9, 'pop', .6]] },
    // 4. down with the pill, and now they sit there
    { say: 'swallowed', set: 'parlour', cam: { eye: [.02, 1.4, 2.8], at: [0, 1.12, -.5], fov: 44 }, creep: .06, blur: .3, focus: [0, 1.3, -.5],
      who: (t) => [['father', 0, 1], ['mother', .05, -1], ['child', .1, 1]].flatMap(([who, d, k], i) => { const g = t - d, at = FAMILY[who]; return [
        { who, at, pose: { ...act(g, [{ t: 0, face: { ...LOOKS.plain, m: 'open' }, look: [0, -.8], head: k * -8, armR: 'mouth', armL: 'down' }, { t: .24, face: 'pain', look: [0, .2], head: 0, armR: 'chest' }, { t: .46, face: 'plain', look: [0, 0], armR: 'down' }, { t: .66, face: 'worried', look: [k * .9, 0] }, { t: .88, face: 'scared', look: [-k * .9, -.1], armL: i === 1 ? 'cheeks' : 'down', armR: i === 1 ? 'cheeks' : 'down' }], { seed: i + 2 }), legs: 'sit', seat: who === 'child' ? 50 : 46, squash: g > .2 && g < .34 ? -.06 : 0 } },
        g < .2 && { who: 'flypill', id: 'p' + i, at: toss(g, -.04, .24, [at[0] + .34, .98, at[2] + .12], [at[0], who === 'child' ? 1.02 : 1.14, at[2] + .12], .2), shadow: false },
      ].filter(Boolean); }),
      sfx: [[.24, 'gulp', .6], [.62, 'clock', .5], [.88, 'owl', .22]] },
    // 5. the man with the telescope sees what the tail is made of
    { say: 'You see', set: 'cometnight', cam: [{ eye: [.62, 1.5, 6.0], at: [.42, 1.62, 3.1], fov: 45, t: 0 }, { eye: [.58, 1.48, 5.75], at: [.4, 1.64, 3.1], fov: 45, t: .84, ease: 'line' }, { eye: [.42, 1.0, 8.6], at: [.2, 2.24, 3.25], fov: 52, t: 1.32, ease: 'land' }, { eye: [.38, 1.06, 8.3], at: [.12, 2.42, 3.25], fov: 50, t: 2.52, ease: 'line' }], creep: 0, focus: 'stargazer', blur: .08,
      o: (t) => ({ skull: smooth(.95, 1.3, t), flies: 0 }),
      who: (t) => [{ who: 'stargazer', at: SETS.cometnight.marks.star, pose: { ...act(t, [{ t: 0, face: 'think', look: [-.9, -.1], turn: -.8, armL: { to: [-40, -140], bend: 8 }, armR: 'back', lean: -7 }, { t: .3, face: 'happy', look: [-.9, -.2], armR: 'pointup' }, { t: .84, face: 'shock', look: [-.8, -.4], turn: -.5, lean: 10, armL: 'cheeks', armR: 'cheeks', extra: ['shock'] }, { t: 1.3, face: 'scared', look: [-.5, -.8], armL: { to: [-52, -168], bend: 6 }, armR: 'scared' }, { t: 1.75, face: 'sick', look: [.2, -.4], armL: 'mouth', armR: 'mouth' }, { t: 2.14, face: 'scared', look: [-.5, -.9], armL: 'ears', armR: 'ears' }], { seed: 6 }), air: 26 * Math.max(0, Math.sin(clamp((t - .84) / .26) * PI)) } }],
      sfx: [[.2, 'shine', .3], [.86, 'gasp', .4], [.95, 'boom', .45], [1.0, 'wind', .3]] },
    // 6. Earth holds its breath
    { say: 'and Earth', set: 'space', cam: [{ eye: [.1, 1.62, 4.3], at: [0, 1.5, 0], fov: 44, t: 0 }, { eye: [-.05, 1.55, 3.9], at: [.05, 1.55, 0], fov: 43, t: .9, ease: 'line' }, { eye: [.3, 1.5, 4.2], at: [.12, 1.52, 0], fov: 46, t: 1.88, ease: 'line' }], creep: 0, focus: 'earth', blur: .1,
      o: (t) => { const g = clamp((t - .93) / .95), k = g * g * (1.6 - .6 * g); return { x: lerp(.62, .3, clamp(t / .93)) - 2.6 * k, go: t * .5 + 4 * k }; },
      who: (t) => { const f = t < .36 ? 'happy' : t < .7 ? 'wide' : t < .95 ? 'gasp' : 'hold', g = clamp((t - .93) / .95), sh = (t > .34 && t < .41) || (t > .68 && t < .73); return [{ who: 'earth', at: [lerp(-.3, -.12, eio(clamp(t / .9))) + .28 * g, 1.12 + .05 * Math.sin(t * 6) + .1 * g, 0], size: 1.04 + (f === 'gasp' ? .09 * smooth(.7, .9, t) : f === 'hold' ? .05 : 0), lean: f === 'hold' ? 9 + 3 * Math.sin(t * 40) : 3 * Math.sin(t * 5), pose: { f, shut: sh, look: f === 'happy' ? [-.2, 0] : [.85, -.25], rot: t * 26 + 90 * g, arms: f === 'happy' ? .15 : .8, sick: smooth(1.3, 1.8, t) } }]; },
      more: (t) => N.glowline(t, catmull([[-4, .7, -.5], [-1.8, 1.35, -.45], [0, 1.66, -.4], [2, 1.78, -.4], [4.5, 1.7, -.6]], 8), { w: .05, c: '#ff7a2c', c2: '#ffe9a0', power: 5, k: 1 }),
      sfx: [[.36, 'gulp', .3], [.72, 'gasp', .4], [.95, 'whoosh', .5], [1.4, 'steam', .4], [1.5, 'bubbles', .3]] },
    // 7. same frame, one change: it is morning
    { say: 'But nothing', set: 'parlour', come: 'cut', cam: { eye: [.02, 1.4, 2.75], at: [0, 1.12, -.5], fov: 44 }, creep: .06, look: 'morning', blur: .3, focus: [0, 1.3, -.5],
      who: (t) => [['father', 1], ['mother', -1], ['child', 1]].map(([who, k], i) => ({ who, at: FAMILY[who], pose: { ...act(t, [{ t: 0, face: 'scared', look: [0, 0], extra: ['bags'] }, { t: .24 + .05 * i, face: 'suspicious', look: [k * .9, 0], extra: [] }, { t: .52 + .04 * i, face: ['confused', 'surprised', 'happy'][i], look: [i === 2 ? 0 : k * .4, 0], armL: 'shrug', armR: 'shrug' }], { seed: i + 2 }), legs: 'sit', seat: who === 'child' ? 50 : 46 } })),
      sfx: [[.0, 'rooster', .4], [.3, 'birds', .3]] },
    // 8. first picture again, by day. The next comet is already on the board
    { say: 'So the pills', set: 'pillshop', cam: [{ ...STAND, t: 0 }, { eye: [-.98, 1.5, -.55], at: [-1.08, 1.46, 2.5], fov: 45, t: 1.62, ease: 'line' }], look: 'morning', focus: 'seller', blur: .2, creep: 0,
      o: (t) => ({ day: 1, flip: over(t, .62, .86) }),
      who: (t) => [
        { who: 'father', at: [SM[0] + .64, 0, SM[2] + .3], minor: true, pose: { ...act(t, [{ t: 0, face: 'joy', look: [.6, 0], turn: .3, armR: { to: [44, -118], bend: 6 }, armL: 'cheer' }, { t: .5, face: 'cry', look: [.7, 0] }, { t: .9, face: 'love', look: [.6, 0] }], { seed: 3 }), air: 7 * Math.abs(Math.sin(t * 8)) } },
        { who: 'child', at: [SM[0] + .66, .98 + .07 * Math.abs(Math.sin(t * 8)), SM[2] + .33], minor: true, pose: { ...act(t, [{ t: 0, face: 'joy', look: [.4, -.2], armL: 'cheer', armR: 'cheer' }, { t: .55, face: 'star', look: [.5, 0] }], { seed: 5 }), legs: 'sit', seat: 53 } },
        { who: 'seller', at: SM, pose: act(t, [{ t: 0, face: 'proud', look: [0, 0], armL: 'hip', armR: { to: [50, -134], bend: 8, hold: 'pillbox', front: 1 } }, { t: .38, face: 'smug', look: [.2, 0], armL: 'chest' }, { t: .84, face: 'wink', look: [0, 0], armL: 'hip', lean: 4 }, { t: 1.24, face: 'grin', look: [.4, 0], armL: 'hip', armR: { to: [44, -128], bend: 10, hold: { k: 'pillbox', s: 1.25 }, front: 1 }, lean: 0 }], { seed: 2 }) },
      ],
      sfx: [[.02, 'cheer', .32], [.62, 'swish', .4], [.8, 'bell', .4], [.9, 'cash', .5]] },
  ],
});
