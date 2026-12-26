'use strict';
// The Coat That Arrested a Mayor. Köpenick near Berlin, 16 October 1906. Facts and sources: facts.md
const REST = ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9'];
const fall = (t, t0, y0, g = 9.8, end = 0) => Math.max(end, y0 - .5 * g * Math.pow(Math.max(0, t - t0), 2));
const toss = (t, t0, d, a, b, h) => { const u = clamp((t - t0) / d); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) + h * 4 * u * (1 - u), lerp(a[2], b[2], u)]; };
const over = (t, a, b) => { const u = clamp((t - a) / (b - a)); return u < 1 ? 1 - Math.pow(1 - u, 3) * Math.cos(u * 5) : 1; };   // comes with a small swing over the end
const between = (cams, t) => { let c = cams[0]; for (const q of cams.slice(1)) c = mixCam(c, q, land(clamp((t - q.t) / q.d))); return c; };   // cameras that follow each other: each starts at t and takes d
// two files of soldiers left and right of the plinth
const FILES = REST.map((who, i) => { const r = Math.floor(i / 2); return { who, at: [(i % 2 ? 1 : -1) * (1.0 - r * .07), 0, -1.2 - r * 1.45 - (i % 2) * .12] }; });
const FRONT = { eye: [.03, .98, 3.55], at: [0, 1.5, -1.2], fov: 47 };
const plinth = () => ({ movers: [{ g: STAGE.sets.square.parts.plinth, copies: [{ m: place(0, 0, -1) }] }] });

film({
  title: 'The Coat That Arrested a Mayor',
  music: { mood: 'sly', marks: ['2.4u', '9.3n', '12.8r', '17.45u'] },
  rest: .72, // the last picture stays so long after the last word
  shots: [
    // 1. he falls in love with a used uniform, and is somebody else
    { say: 'He bought', set: 'rags', cam: [{ eye: [.14, 1.5, .85], at: [.3, 1.42, -1.3], fov: 46, t: .06 }, { eye: [0, 1.42, 2.95], at: [.08, 1.18, -1.4], fov: 47, t: .52, ease: 'land' }], focus: 'coat', blur: .2, creep: .05,
      who: (t) => [
        t < .8 && { who: 'coat', at: [.34, 0, -1.3], pose: { swing: t > .42 ? 26 * Math.exp(-(t - .42) * 3) * Math.sin((t - .42) * 15) : 0, cap: 5 * Math.max(0, Math.sin((t - .5) * 11)) * (t > .5 ? 1 : 0) } },
        t < .8 ? { who: 'voigt', at: [-.46, 0, -1.0], pose: act(t, [{ t: 0, face: 'surprised', look: [.8, 0], turn: .3, armR: 'show', armL: 'down' }, { t: .34, face: 'love', look: [.8, .1], turn: .3, armR: { to: [58, -90], bend: 8 } }], { seed: 2 }) }
          : { who: 'captain06', id: 'coat', at: [-.3, .1 * Math.max(0, Math.sin((t - .8) * 14)) * (t < 1.02 ? 1 : 0), -1.0], pose: { face: 'proud', armL: 'hip', armR: 'hip', squash: t < .9 ? -.08 : 0 } },
        { who: 'dealer', at: [1.0, 0, -1.8], minor: true, pose: act(t, [{ t: 0, face: 'happy', look: [-.8, 0], turn: -.3, armL: 'give' }, { t: .4, face: 'grin', look: [-.4, 0], turn: -.2, armL: 'chest', armR: 'cheer' }], { seed: 5 }) },
        t < .4 && { who: 'coin1', at: toss(t, .02, .36, [-.1, 1.05, -.9], [.72, 1.02, -1.2], .62), pose: { a: t * 30 } },
      ],
      more: (t) => ({ sprites: [...Array(10)].map((_, i) => { const u = clamp((t - .76) / .34), a = i * 2.4; return u > 0 && u < 1 ? { k: 'smoke', p: [-.3 + Math.cos(a) * (.2 + .6 * u), .95 + .5 * Math.sin(a), -.9], s: .26 + .4 * u, c: '#fff4dc', a: .85 * (1 - u), seed: i } : null; }).filter(Boolean) }),
      sfx: [[.02, 'coin', .3], [.4, 'cash', .4], [.78, 'pop', .5], [.82, 'shine', .25]] },
    // 2. and points at a mayor
    { say: 'and arrested', set: 'square', come: 'cut', cam: [{ eye: [.02, 1.3, -.1], at: [.02, 1.62, -5], fov: 50, t: 0 }, { eye: [.02, 1.34, -.38], at: [.03, 1.72, -5], fov: 49, t: .62, ease: 'land' }], focus: [.2, 1.3, -4.2], blur: .1, creep: .05,
      who: (t) => {
        const up = over(t, .2, .55), k = t * 2.6 % 1; return [
          { who: 'captain06', at: [-.42, 0, -3.6], pose: act(t, [{ t: 0, face: 'angry', look: [.8, -.1], turn: .35, armR: { to: [56, -132], bend: 6 }, armL: 'hip', mouth: 'open' }, { t: .66, face: 'smug', look: [.1, 0], armR: 'hip', turn: 0 }], { seed: 3 }) },
          { who: 'mayor', at: [.44, .02 + .4 * up, -4.62], pose: { ...act(t, [{ t: 0, face: 'confused', look: [-.8, 0] }, { t: .18, face: 'shock', look: [-.6, 0], extra: ['shock'] }, { t: .74, face: 'scared', look: [.5, .2] }], { seed: 4 }), ...(up > .05 ? { legs: 'run', phase: k, armL: { to: [-46, -122], bend: 6 }, armR: { to: [46, -122], bend: 6 } } : {}), dir: 1, lean: up > .1 ? 4 * Math.sin(t * 17) : 0 } },
          { who: 's0', at: [-.04, 0, -4.86], minor: true, pose: { face: 'stern', look: [.5, 0], armR: up > .05 ? { to: [34, -132], bend: 10 } : 'down', lean: 3 * up } },
          { who: 's6', at: [.92, 0, -4.86], minor: true, pose: { face: 'stern', look: [-.5, 0], armL: up > .05 ? { to: [-34, -132], bend: 10 } : 'down', lean: -3 * up } },
        ];
      },
      shake: [[.22, .35, .3]], sfx: [[0, 'whip', .3], [.2, 'gasp', .35], [.24, 'thud', .4], [.72, 'gulp', .3]] },
    // 3. ten strangers behind him: first all of them, then the faces, then all again
    { say: 'Ten soldiers', set: 'square', come: { k: 'whip', d: .35 }, focus: 'captain06', blur: .1, creep: 0,
      cam: (t) => { const z = -.9 + march.pace * 1.15 * t, A = { eye: [3.4, 4.6, z + 3.8], at: [0, .8, z - 2.2], fov: 50 }, B = { eye: [.62, .66, z + 2.3], at: [-.02, 1.36, z - .4], fov: 50 }; return between([A, { ...B, t: .75, d: .5 }, { ...A, eye: [3.0, 4.4, z + 3.9], t: 1.5, d: .62 }], t); },
      who: (t) => { const z = -.9 + march.pace * 1.15 * t, m = march(t, 1.15); return [
        { who: 'captain06', at: [0, 0, z], pose: both(act(t, [{ t: 0, face: 'proud' }, { t: .84, face: 'sly', look: [-.7, .1] }, { t: 1.4, face: 'smug', look: [0, 0] }, { t: 1.95, face: 'grin', look: [.6, 0] }, { t: 2.4, face: 'proud', look: [0, 0] }], { seed: 3 }), m) },
        ...REST.map((who, i) => { const r = Math.floor(i / 2), s = i % 2 ? 1 : -1, t0 = r * .07, a = act(t, i === 0 ? [{ t: 0, face: 'stern' }, { t: .8, face: 'confused', look: [.9, 0], turn: .3, extra: ['?'] }, { t: 1.5, face: 'stern', look: [0, 0], turn: 0, extra: [] }] : i === 1 ? [{ t: 0, face: 'stern' }, { t: .92, face: 'suspicious', look: [-.9, 0], turn: -.4 }, { t: 1.6, face: 'stern', look: [0, 0], turn: 0 }] : [{ t: 0, face: i % 3 ? 'stern' : 'plain' }], { seed: i + 10 }); return t < t0 ? null : { who, at: [s * (i ? .62 : .8) + (r % 2 ? .06 : 0), .3 * Math.max(0, 1 - (t - t0) / .14), z - .95 - r * 1.3], minor: i > 1, pose: both(a, march(t + (i === 7 ? .3 : .02 * r), 1.15)) }; }),
      ]; },
      sfx: [[.02, 'pop', .3], [.09, 'pop', .3], [.16, 'pop', .3], [.23, 'pop', .3], [.3, 'pop', .3], [.12, 'steps_stone', .5], [.75, 'whoosh', .35], [1.5, 'whoosh', .3], [1.55, 'drum_roll', .16]] },
    // 4. the money goes, the receipt stays
    { say: 'He took', set: 'cashdesk', cam: [{ eye: [-.01, 3.72, -.02], at: [-.01, .8, -.06], fov: 41, t: 0 }, { eye: [-.01, 3.62, -.02], at: [-.01, .8, -.06], fov: 41, t: .8 }, { eye: [.06, 2.4, .8], at: [.06, .8, .38], fov: 38, t: 1.36, ease: 'land' }], blur: .1, creep: .05,
      o: (t) => { const u = clamp((t - .72) / .5), k = u * u * (3 - 2 * u); return { box: [-1.9 * k * k - .02 * Math.sin(t * 60) * (u > 0 && u < .2 ? 1 : 0), 1.05 * k, -34 * k] }; },
      who: (t) => { const u = clamp((t - .72) / .5), k = u * u * (3 - 2 * u), r = eout(clamp((t - .12) / .34)), bx = -190 * k * k, bz = 105 * k, w = clamp((t - 1.28) / .66), p = signAt(w), go = eout(clamp((t - 1.0) / .26)); return [
        { who: 'arm', at: [0, 1.06, 0], id: 'armL', pose: { from: [-95 + bx * .4, 128], to: [lerp(-90, -44, r) + bx, lerp(110, -36, r) + bz], bend: 14, w: 1.5 } },
        { who: 'arm', at: [0, 1.06, 0], id: 'armR', pose: { from: [70 + bx * .4, 134], to: [lerp(80, 42, r) + bx, lerp(116, -34, r) + bz], bend: -14, w: 1.5 } },
        { who: 'signature', at: [.045, .817, .53], pose: { u: w }, shadow: false }, { who: 'cap06', id: 'cap', at: [-.36, .83, 1.78], size: .56, pose: { spin: -16 } },
        t > 1.0 && { who: 'arm', at: [.045, .835, .53], id: 'pen', pose: { from: [78, 92], to: t < 1.27 ? [lerp(74, p[0] + 1, go), lerp(70, p[1] - .5, go)] : [p[0] + 1 + 26 * Math.max(0, t - 1.98) * 6, p[1] - .5], bend: 12, hold: 'quill', a: 86, w: 1.2 } },
      ].filter(Boolean); },
      sfx: [[.4, 'thud', .35], [.72, 'stone_slide', .3], [.78, 'coins', .55], [1.28, 'pen', .55], [2.0, 'pop', .2]] },
    // 5. behind the hedge a captain disappears
    { say: 'changed', set: 'square', cam: [{ eye: [2.44, 1.06, 1.0], at: [2.72, 1.52, -3], fov: 46, t: 0 }, { eye: [2.5, 1.06, .35], at: [2.72, 1.54, -3], fov: 46, t: 1.9, ease: 'line' }], focus: [2.9, 1.3, -2.9], blur: .14, creep: 0,
      who: (t) => { const down = smooth(.32, .45, t), up = over(t, .98, 1.16), go = clamp((t - 1.42) / .36), gx = 3.1 * go * go, c = t - .48, hop = Math.max(0, Math.sin(clamp((t - 1.4) / .16) * PI)) * .07; return [
        t < .47 && { who: 'captain06', at: [2.72, -1.7 * down + .06 * Math.sin(PI * clamp((t - .24) / .1)), -3.0], pose: act(t, [{ t: 0, face: 'suspicious', look: [-.8, 0], turn: -.4 }, { t: .2, face: 'sly', look: [.8, 0], turn: .4 }], { seed: 3 }) },
        t > .42 && t < 1.25 && { who: 'tunic06', id: 'flying', at: [2.95 + (t - .42) * .4, -.55 + 5.3 * (t - .42) - 6.2 * Math.pow(t - .42, 2), -3.02], pose: { spin: 260 * (t - .42) } },
        t > .48 && { who: 'cap06', id: 'cap', at: c < .92 ? [2.62 - .21 * c, -.95 + 5.55 * c - 5.49 * c * c, lerp(-2.98, -2.4, clamp(c / .5))] : [2.43, -.5 + hop, -2.42], pose: { spin: c < .92 ? -360 * c / .92 + 6 : 6 } },
        t > .96 && { who: 'voigt', at: [3.03 + gx, lerp(-1.6, 0, up), -3.0 + .2 * go], pose: go > 0 ? { ...run(t, 1.5, 1), face: 'grin', look: [.6, 0], armR: { k: 'carry', hold: { k: 'bag', c: '#8a6a3a' } }, extra: ['speed'] } : act(t - .96, [{ t: 0, face: 'smug', look: [-.7, 0], turn: -.2, armR: { k: 'hold', hold: { k: 'bag', c: '#8a6a3a' } } }, { t: .24, face: 'sly', look: [.8, 0], turn: .5 }], { seed: 2 }) },
      ].filter(Boolean); },
      more: (t) => ({ sprites: [...Array(9)].map((_, i) => { const a = i * 2.4, u = clamp((t - .44 - i * .045) / .6); return u > 0 && u < 1 ? { k: 'smoke', p: [2.9 + Math.cos(a) * .55 * u, 1.15 + u * .55 + .1 * Math.sin(a), -2.75], s: .18 + .5 * u, c: '#f4ead2', a: .75 * (1 - u), seed: i } : null; }).filter(Boolean).concat([...Array(6)].map((_, i) => { const u = clamp((t - 1.46 - i * .03) / .5); return u > 0 && u < 1 ? { k: 'smoke', p: [3.0 + i * .24, 1.15 + u * .35, -2.7], s: .22 + .5 * u, c: '#efe2c4', a: .8 * (1 - u), seed: i + 20 } : null; }).filter(Boolean)) }),
      sfx: [[.32, 'swish', .35], [.46, 'zip', .35], [.55, 'steps_grass', .3], [1.0, 'pop', .45], [1.4, 'thud', .15], [1.42, 'run', .4], [1.46, 'swish', .4]] },
    // 6. a whole country laughs, one man does not
    { say: 'The whole', set: 'throne', cam: [{ eye: [.2, 1.86, -2.45], at: [-.02, 2.02, -5], fov: 44, t: 0 }, { eye: [.2, 1.86, -2.35], at: [-.02, 2.02, -5], fov: 44, t: .52 }, { eye: [.06, 2.45, 2.25], at: [0, 1.5, -4.2], fov: 49, t: 1.05, ease: 'land' }], focus: [0, 1.9, -3.6], blur: .1,
      who: (t) => { const k = smooth(.5, .66, t); return [
        { who: 'kaiser', at: [0, .684, -4.75], pose: t < .48 ? { face: 'think', look: [0, .4], armR: { k: 'read', hold: { k: 'extrablatt' }, by: [0, -22] }, armL: { k: 'help', by: [0, -22] } } : { ...laugh(t), armR: { to: [lerp(36, 44, k), lerp(-126, -78, k)], bend: 12, front: 1, hold: { k: 'extrablatt', s: lerp(1, .7, k), a: 26 * k } }, armL: 'belly', extra: ['tears'] } },
        ...[['guard', -1.18, -3.0], ['guard', 1.18, -3.0], ['queen', -.72, -2.35], ['mayor', .74, -2.3], ['officer06', -1.12, -1.55], ['lady', 1.12, -1.5], ['cook', -.6, -.75], ['boy', .62, -.8]].map(([who, x, z], i) => ({ who, id: 'c' + i, at: [x, .02, z], minor: true, pose: t < .6 + i * .03 ? { face: who === 'mayor' ? 'angry' : 'plain', look: [x < 0 ? .7 : -.7, -.2] } : who === 'mayor' ? { face: 'rage', lean: 2 * Math.sin(t * 40), armL: 'hip', armR: 'hip' } : { ...laugh(t + i * .37, 1.1), armL: i % 2 ? 'belly' : 'hip', armR: 'belly' } })),
      ]; },
      sfx: [[.02, 'page', .4], [.52, 'swish', .25], [.58, 'laugh', .62]] },
    // 7. and is forgiven: the camera flies through the court up to the throne
    { say: 'and the Kaiser', set: 'throne', come: { k: 'fly', d: .5, side: 0 }, cam: { eye: [.03, 2.0, -.8], at: [0, 1.84, -4.7], fov: 46 }, focus: [0, 2.0, -4.6], blur: .1, creep: .05,
      who: (t) => [
        { who: 'kaiser', at: [.46 * smooth(0, .3, t), .684, -4.72], pose: act(t, [{ t: 0, face: 'laugh', look: [-.6, 0], armL: { to: [-36, -112], bend: 10, front: 1, hold: { k: 'pardon' } }, armR: 'hip' }, { t: .3, face: 'happy', look: [-.8, 0], turn: -.3 }, { t: .56, face: 'laugh', look: [-.6, 0], armL: { to: [-38, -118], bend: 8, front: 1, hold: { k: 'pardon', s: 1.12, stamp: 1 } }, armR: 'belly' }], { seed: 9 }) },
        { who: 'voigt', at: [lerp(-1.6, -.52, eout(clamp((t - .08) / .3))), .684 + .3 * Math.max(0, Math.sin(clamp((t - .72) / .4) * PI)), -4.5], pose: act(t, [{ t: 0, face: 'worried', look: [.7, 0], turn: .3, armL: 'pray', armR: 'pray' }, { t: .6, face: 'shock', look: [.8, 0], extra: ['shock'], armL: 'cheeks', armR: 'cheeks' }, { t: .78, face: 'joy', look: [.2, 0], turn: 0, armL: 'cheer', armR: 'cheer' }], { seed: 2 }) },
      ],
      more: (t) => ({ sprites: t < .6 ? [] : [...Array(46)].map((_, i) => { const u = t - .6, a = hash(i) * 6.28, v = 1.4 + 2.2 * hash(i + 60); return { k: 'dust', p: [Math.cos(a) * v * u * .8, 2.2 + (2.6 + 1.6 * hash(i + 9)) * u - 3.2 * u * u, -4.4 + Math.sin(a) * .7 * u], s: .04 + .03 * hash(i + 3), c: ['#ffd23c', '#ff5a4a', '#5ac8ff', '#7fe06a', '#ff8ad0'][i % 5], a: 1 }; }) }),
      shake: [[.58, .4, .25]], sfx: [[.58, 'stamp', .7], [.64, 'tada', .3], [.7, 'cheer', .32]] },
    // 8. what the mirror knows
    { say: 'You see', set: 'rags', look: 'evening', cam: [{ eye: [1.74, 1.5, 1.35], at: [1.7, 1.27, -2.7], fov: 43, t: 0 }, { eye: [1.78, 1.5, .95], at: [1.74, 1.27, -2.7], fov: 43, t: 1.6, ease: 'line' }], creep: 0, focus: [1.98, 1.3, -2.7], blur: .22,
      env: (t) => ({ ambPower: lerp(1.1, .82, smooth(.9, 1.3, t)) }),
      who: (t) => { const k = smooth(.93, 1.17, t), b = act(t, [{ t: 0, back: true, armL: 'hip', armR: 'hip', head: 0 }, { t: 1.12, back: true, armL: 'limp', armR: 'limp', head: 9, squash: .03 }], { seed: 2, calm: true }); return [
        { who: 'voigt', id: 'real', at: [1.33, 0, -1.45], minor: true, pose: { ...b, back: true } },
        { who: 'cap06', id: 'lying', at: [2.17, -.13, -1.12], size: .7, minor: true, pose: { spin: 4 }, shadow: false },
        k < 1 && { who: 'captain06', at: [2.0, .36, -2.7], size: .84, a: k > 0 ? 1 - k : undefined, pose: act(t, [{ t: 0, face: 'proud', armL: 'hip', armR: 'hip' }, { t: .42, face: 'smug', look: [-.3, 0], armR: 'salute' }], { seed: 3 }), shadow: false },
        k > 0 && { who: 'voigt', id: 'glass', at: [2.0, .36, -2.71], size: .84, a: k < 1 ? k : undefined, pose: act(t, [{ t: .9, face: 'sad', look: [-.2, .2], armL: 'limp', armR: 'limp' }], { seed: 2 }), shadow: false },
      ].filter(Boolean); },
      sfx: [[.42, 'shine', .3], [.95, 'reverse', .28], [1.1, 'slide_down', .2]] },
    // 9. the shoemaker, half a life behind bars
    { say: 'He was a shoemaker', set: 'cellar', cam: [{ eye: [.2, 1.2, 1.75], at: [.12, .8, -1.05], fov: 46, t: 0 }, { eye: [.2, 1.2, 1.5], at: [.12, .82, -1.05], fov: 46, t: .85 }, { eye: [.06, 1.34, 2.35], at: [.08, 1.16, -1.1], fov: 47, t: 1.9, ease: 'land' }], focus: 'cobbler', blur: .2, creep: .05,
      o: (t) => ({ bars: t < 1.98 ? undefined : fall(t, 1.98, 1.6, 170) }),
      who: (t) => { const h = t < .95 ? Math.abs(Math.sin((t + .06) * 9.2)) : 0; return [
        { who: 'cobbler', at: [.15, 0, -1.0], pose: { ...act(t, [{ t: 0, face: 'stern', look: [.2, .8] }, { t: .5, face: 'calm', look: [.2, .8] }, { t: .98, face: 'sad', look: [-.3, -.2] }, { t: 2.1, face: 'shock', look: [0, 0], extra: ['shock'] }, { t: 2.34, face: 'sad', look: [0, .5] }], { seed: 2 }), legs: 'sit', seat: 46, dir: 1, armL: { to: [-8, -56], bend: 14, hold: { k: 'boot06', a: 180 }, front: 1 }, armR: t < .95 ? { to: [32 + 14 * h, -64 - 12 * h], bend: 12, hold: { k: 'hammer', a: -100 + 110 * h }, front: 1 } : { to: [34, -58], bend: 12, hold: { k: 'hammer', a: 70 } } } },
        { who: 'tally', at: [-.1, .72, -2.23], shadow: false, minor: true, pose: { n: Math.round(150 * Math.pow(clamp((t - .98) / .98), 1.4)) } },
      ]; },
      shake: [[2.07, .7, .34]], more: (t) => { const u = clamp((t - 2.06) / .5); return { sprites: u > 0 && u < 1 ? [...Array(10)].map((_, i) => ({ k: 'smoke', p: [-1.2 + i * .27, .12 + .25 * u, .45], s: .2 + .5 * u, c: '#b9bfe8', a: .5 * (1 - u), seed: i })) : [] }; },
      sfx: [[.28, 'tap', .6], [.62, 'tap', .6], [.98, 'pen', .34], [2.03, 'impact', .6], [2.05, 'clang', .35]] },
    // 10. the man gives an order
    { say: 'Nobody', set: 'square', cam: FRONT, creep: .05, focus: 'voigt', blur: .1,
      who: (t) => [
        { who: 'voigt', at: [0, .4, -.95], pose: act(t, [{ t: 0, face: 'angry', look: [-.7, 0], armR: 'pointup', armL: 'hip', mouth: 'open' }, { t: .42, face: 'rage', look: [.7, 0], armL: 'stop', armR: 'stop', mouth: 'roar', tint: undefined }, { t: .84, face: 'sad', look: [0, .5], armL: 'limp', armR: 'limp', mouth: undefined }], { seed: 2 }) },
        ...FILES.map((q, i) => ({ ...q, minor: true, pose: act(t + i * .13, [{ t: 0, ...[{ face: 'bored', look: [-.8, -.2] }, { face: 'sleep' }, { face: 'plain', look: [.9, 0], armL: 'scratch' }, { face: 'tired', armR: 'mouth', mouth: 'gape' }, { face: 'smug', look: [-.9, 0], armR: 'chin' }, { face: 'bored', look: [.6, .5] }, { face: 'laugh', look: [.8, 0] }, { face: 'sleep' }, { face: 'plain', look: [-.8, 0] }, { face: 'bored', look: [.8, -.4] }][i] }], { seed: i + 30, calm: true }) })),
      ],
      more: plinth, sfx: [[.1, 'birds', .3], [.5, 'snore', .32], [.86, 'cricket', .3]] },
    // 11. the coat says nothing and is obeyed: same frame, one change, then the truth from above
    { say: 'They obeyed', set: 'square', come: 'cut', cam: [{ ...FRONT, t: 0 }, { ...FRONT, t: .36 }, { eye: [.05, 5.3, 3.9], at: [0, .84, -2.7], fov: 48, t: 1.0, ease: 'land' }], creep: .03, focus: 'coat', blur: .08,
      who: (t) => [
        t > .82 && { who: 'voigt', at: [lerp(.2, .64, over(t, .82, 1.0)), 0, -.62], minor: true, pose: act(t - .82, [{ t: 0, face: 'sly', look: [-.7, 0], lean: 9 }, { t: .2, face: 'wink', look: [0, 0], lean: 12 }], { seed: 2 }) },
        { who: 'coat', at: [0, .4, -.95], pose: { swing: 14 * Math.exp(-t * 3) * Math.sin(t * 14) } },
        ...FILES.map((q, i) => ({ ...q, minor: true, pose: both(act(t, [{ t: 0, face: 'shock', look: [i % 2 ? -.6 : .6, 0], extra: i < 4 ? ['shock'] : [] }, { t: .17, face: 'stern', look: [0, 0], armL: 'down', armR: 'salute', extra: [] }], { seed: i + 30, calm: true }), { bob: 6 * Math.max(0, Math.sin(clamp((t - .17) / .12) * PI)) }) })),
      ].filter(Boolean),
      more: plinth, lines: [[.16, .34, [.5, .4]]], shake: [[.2, .3, .25]], sfx: [[.17, 'thud', .5], [.2, 'cymbal', .24], [.38, 'whoosh', .35], [.66, 'boom', .5], [.86, 'pop', .3]] },
  ],
});
