'use strict';
/* Doodle Diorama, part 9: the pictures that come back again and again, ready to use. Loaded after nature.js.
   PLACES   slice   the ground cut open: house, tree and sky on top, coloured layers with buried things, a small room under the earth. o.crack 0..1 = a glowing crack runs down
            head    inside a head: control desk behind two round eye windows. o.view: 'city' 'day' 'sea' 'garden' 'dusk', o.shut 0..1 = the eyelids close, o.on lamps
   BUILDER  X.slice(m, x, y, z, { w: 9, d: 2.6, layers: [{ h: .6, c: '#8a5a3a', m: 'dirt', pebbles: 1 }, ...], room: { x, w, h, layer }, finds: 7, wave: .12, seed }) = your own cut: y = surface, front at z. Gives { top: [heights], room: [x, y, z] }
   LIGHT    env: X.WISH (pink dream; outdoors in the sun X.WISH_OUT), X.BLUEPRINT (dark, everything only as glowing cyan lines; let the one part that matters glow: e: 3), X.MEMORY (pale, brown)
   FLAT     over: (x, t) => X.hole(x, r, cx, cy)   black picture with a round light     X.ring(x, cx, cy, r, u) = shock ring     X.tint(x, colour, a)
   PEOPLE   X.ghost(figure, a) = pale and see-through       pose: { xray: 1 } = glowing body with its brain (doodle.js)
   MORE     more: t => X.boom(t - 1.2, { at: [0, 0, -30], s: 5 })   too big an ending: explosion, light and glow, with shake: X.shakeOf(1.2) and flash: X.flashOf(1.2)
            more: t => X.crack(t, u, points)   a bright line that grows along points */
const X = (() => {
  const X = {}, wavy = (i, x, a, sd) => a * (Math.sin(x * .9 + i * 2.1 + sd) * .6 + Math.sin(x * 2.3 + i * 4.7 + sd * 2) * .4);
  X.EARTH = [{ h: .34, c: '#6f9a3a', m: 'grass' }, { h: .55, c: '#7a4a2e', m: 'dirt' }, { h: .42, c: '#d98a3e', m: 'dirt', pebbles: 1 }, { h: .5, c: '#e9c98c', m: 'sand' }, { h: 1.5, c: '#c2553a', m: 'rock' }, { h: .45, c: '#3f8f94', m: 'rock' }, { h: .7, c: '#d9924a', m: 'dirt', pebbles: 2 }, { h: 1.2, c: '#6b4fa8', m: 'rock' }, { h: .8, c: '#b8527e', m: 'cliff' }, { h: 2.4, c: '#33307e', m: 'rock' }];
  X.slice = (m, x, y, z, o = {}) => {
    const q = { w: 9, d: 2.6, layers: X.EARTH, finds: 8, wave: .1, seed: 1, room: null, ...o }, r = rng(q.seed), n = 28, W = q.w / 2, top = []; let Y = 0, room = null;
    const line = (i, base) => Array.from({ length: n + 1 }, (_, k) => { const px = -W + q.w * k / n; return [px, base + (i ? wavy(i, px, q.wave, q.seed) : wavy(0, px, q.wave * .35, q.seed))]; });
    m.at(x, y, z, 0, 0, 0, 1, () => q.layers.forEach((L, i) => {
      const a = line(i, Y), b = line(i + 1, Y - L.h).reverse(), last = i === q.layers.length - 1, holes = []; top.push(y + Y);
      if (q.room && (q.room.layer ?? 4) === i) { const R = { x: 1.1, w: 2.1, h: Math.min(1.25, L.h - .3), ...q.room }, cy = Y - L.h / 2, x0 = R.x - R.w / 2, x1 = R.x + R.w / 2, y0 = cy - R.h / 2, y1 = cy + R.h / 2; holes.push([[x0, y0], [x1, y0], [x1, y1 - .22], [x1 - .3, y1], [x0 + .3, y1], [x0, y1 - .22]]); room = { x: x + R.x, y: y + y0, z: z - .55, w: R.w, h: R.h, y0, x0, x1, y1 }; }
      m.extrude([...a, ...(last ? [[W, Y - L.h], [-W, Y - L.h]] : b)].reverse(), q.d, { z: 0, m: L.m || 'dirt', c: L.c, uv: L.uv || 1.7, r: .02, holes, e: L.e || 0, ink: 1 });
      if (L.pebbles) for (let k = 0; k < 46 * L.pebbles; k++) { const px = (r() - .5) * q.w * .98, py = Y - L.h * (.12 + r() * .76) + wavy(i, px, q.wave, q.seed), s = .035 + r() * .075; m.ball(px, py, .005, [s * (1 + r() * .7), s, s * .6], { m: 'rock', c: hexmix(L.c, r() < .5 ? '#fff0d0' : '#3a2438', .35), seg: 9, uv: .4 }); }
      Y -= L.h;
    }));
    if (room) m.at(x, y, z, 0, 0, 0, 1, () => { const R = room; m.box(R.x - x, R.y0 - .02, -1.5, R.w + .1, R.h + .1, .06, { m: 'plaster', c: '#7a5a6a', uv: 1.4 }); m.box(R.x - x, R.y0 - .03, -.74, R.w, .05, 1.5, { m: 'board', c: '#8a5a34' }); for (const s of [-1, 1]) m.box(R.x - x + s * (R.w / 2 - .06), R.y0, -.12, .09, R.h - .16, .12, { m: 'board', c: '#6b3f24' }); m.box(R.x - x, R.y1 - .14, -.12, R.w - .5, .1, .14, { m: 'board', c: '#6b3f24' }); });
    // buried things look half out of the wall
    const finds = [(a, b) => P.skull(m, a, b, z + .02, { h: .26 }), (a, b) => P.chest(m, a, b, z - .1, { s: .55, open: 40 }), (a, b) => P.bottle(m, a, b, z + .02, { rz: 70, s: 1.3 }), (a, b) => P.fish(m, a, b, z + .03, { l: .7, rx: 90, bone: true }), (a, b) => P.jar(m, a, b, z - .02, { kind: 'clay', h: .34, rz: -18 }), (a, b) => P.sword(m, a, b, z + .03, { l: .8, rz: 62 }), (a, b) => P.wheel(m, a, b, z + .02, { r: .24 }), (a, b) => P.crown(m, a, b, z + .02, { r: .13, rz: 14 }), (a, b) => P.gear(m, a, b, z + .02, { r: .18 }), (a, b) => P.coins(m, a, b, z + .03, { n: 20, r: .13 })];
    let hy = -1; for (let k = 0; k < q.finds; k++) { const side = k % 2 ? 1 : -1, px = side * (.7 + r() * (W - 1.5)), py = hy - r() * .5; hy -= (-Y - 1.6) / q.finds; if (room && Math.abs(x + px - room.x) < room.w / 2 + .35 && y + py > room.y - .3 && y + py < room.y + room.h + .3) continue; finds[k % finds.length](x + px, y + py); }
    return { top, room: room && [room.x, room.y, room.z] };
  };
  // ---------- light of a whole picture ----------
  X.WISH = { key: '#ffc2dc', keyPower: 2.6, ambTop: '#ff9ad8', ambBottom: '#8a5ae0', ambPower: .85, fog: '#ff9ccf', fogDensity: .03, fogStart: 3, bloom: .5, bloomFrom: .85, sat: 1.18, contrast: .1, vignette: .2, figTint: '#fff0f8', figShade: '#ffc0e6', sky: { top: '#b45ae8', mid: '#ff8ad0', hor: '#ffe0c0', stars: .6, clouds: .5, cloud: '#ffd8f0' } };
  X.WISH_OUT = { ...X.WISH, bloom: .22, fogDensity: .011, keyPower: 1.9, ambPower: .62 }; // the same dream in a bright place outdoors, where the full one burns out white
  X.BLUEPRINT = { keyPower: 0, ambPower: .035, ambTop: '#3f8fff', ambBottom: '#2a5ae0', rimPower: 1.6, rim: '#5ad8ff', ink: 2.4, inkColor: '#8af0ff', edge: 0, ao: 0, fog: '#04102c', fogDensity: .02, fogStart: 2, bloom: .55, bloomFrom: .3, vignette: .5, sat: 1.1, lift: '#06143a', air: { shafts: 0, lamps: 0 }, sky: { top: '#04102c', mid: '#061a44', hor: '#0a2a5c' }, figTint: '#8fdcff', figShade: '#4a9be0', o: { on: 0, dust: 0 } };
  X.MEMORY = { sat: .5, contrast: .05, key: '#ffe4b8', ambTop: '#d8c8b0', ambBottom: '#8a6a50', fog: '#e8d4ae', fogDensity: .03, bloom: .35, vignette: .75, gain: [1.05, .99, .86], figTint: '#fff0d8', figShade: '#e2cda8' };
  // ---------- flat over the picture (1080 x 1920) ----------
  X.hole = (x, r, cx = 540, cy = 760, soft = 46) => { const g = x.createRadialGradient(cx, cy, Math.max(1, r), cx, cy, Math.max(2, r + soft)); g.addColorStop(0, 'rgba(4,5,12,0)'); g.addColorStop(1, 'rgba(4,5,12,1)'); x.fillStyle = g; x.fillRect(0, 0, 1080, 1920); };
  X.ring = (x, cx, cy, r, u) => { if (u <= 0 || u >= 1) return; x.save(); x.globalAlpha = 1 - u; x.strokeStyle = '#fff'; x.lineWidth = 34 * (1 - u) + 2; x.beginPath(); x.arc(cx, cy, r * (.2 + .8 * eout(u)), 0, 7); x.stroke(); x.restore(); };
  X.tint = (x, c, a = .3) => { x.save(); x.globalAlpha = a; x.fillStyle = c; x.fillRect(0, 0, 1080, 1920); x.restore(); };
  // ---------- people and things ----------
  X.ghost = (f, a = .42, c = '#cfeaff') => ({ minor: true, ...f, a, tint: c, shadow: false });
  X.crack = (t, u, L, o = {}) => u <= 0 ? {} : N.glowline(t, L, { k: clamp(u), w: .05, c: '#ff5a14', c2: '#ffc878', power: 2.3, lamp: 1.2, ...o });
  X.path = (a, b, n = 16, wide = .3, seed = 1) => { const r = rng(seed), P0 = [a]; for (let i = 1; i < n; i++) { const p = mix3(a, b, i / n); P0.push([p[0] + (r() - .5) * wide * 2, p[1] + (r() - .5) * wide * .5, p[2]]); } return [...P0, b]; };   // jagged way from a to b, for cracks and lightning
  X.boom = (t, o = {}) => { const q = { at: [0, 0, -30], s: 5, d: 2.6, ...o }, u = t / q.d; if (t <= 0) return {}; const k = Math.exp(-t * 1.6); return N.join(u < 1 ? N.explosion(u, q) : {}, { sprites: [{ k: 'glow', p: add(q.at, [0, q.s * 1.4, 0]), s: q.s * 6 * (.6 + .4 * k), c: '#ff8a2c', power: 1.3 * k + .3, a: 1 }], lamps: [{ p: add(q.at, [0, q.s * 1.5, q.s * 1.2]), c: '#ffa040', power: 9 * k + 1.5, range: q.s * 9 }] }); };
  X.shakeOf = (t, p = .45) => [[t, p, .5], [t + .2, p * .5, 1]]; X.flashOf = (t, c = '#fff3c4') => [[t, c, .16]];

  // ---------- places ----------
  if (typeof SETS !== 'undefined') {
    SETS.slice = {
      env: { ...P.PAINTED, key: '#ffd0a0', keyPower: 1.75, keyDir: [-.45, .62, .85], ambTop: '#d8a8c0', ambBottom: '#6a4a90', ambPower: .5, fog: '#ffb89a', fogDensity: .0025, fogStart: 12, shadowSize: 15, shadowAt: [0, -2, 0], shadowDepth: 60, ink: 1.9, cel: .7, bloom: .24, vignette: .3, sat: 1.14, focus: { blur: .12, clear: 3 }, sky: { top: '#5a4ac8', mid: '#e87a96', hor: '#ffcf8a', clouds: .45, cloud: '#ffc4b8', sunSize: 2, sunDir: [-.42, .12, -.9], sunPower: .8, rays: .3 }, figShade: '#eadcf0' },
      looks: { night: { key: '#9fb8ff', keyPower: 1.7, ambTop: '#5a70e0', ambBottom: '#3a2c6a', ambPower: .6, fog: '#2f3f9c', sky: { top: '#141a4a', mid: '#2a3a8c', hor: '#5a6ad0', stars: .8, clouds: .3, cloud: '#4a5ab0', rays: 0 }, figTint: '#e0e4ff', figShade: '#9aa0e0' } },
      build(m) {
        this.S = X.slice(m, 0, 0, 0, { w: 12, d: 4.6, finds: 9, room: { x: .9, w: 2.7, h: 2.02, layer: 4 }, layers: X.EARTH.map((l, i) => i === 4 ? { ...l, h: 2.35 } : l) });
        for (const [hx, hz, sd, fr, kd] of [[-3.6, -3.5, 4, 'side', 'timber'], [-1.9, -3.9, 7, 'gable', 'brick'], [2.1, -3.8, 9, 'gable', 'timber'], [4, -3.5, 12, 'side', 'timber']]) N.house(m, hx, .04, hz, { w: 3, d: 2.4, h: 2, kind: kd, front: fr, lit: .8, seed: sd, s: .6 }); N.tree(m, .95, .04, -2.1, { h: 2.3, kind: 'round' }); N.grass(m, 0, .03, -.8, { w: 11, d: 1.4, n: 420, h: .2 }); P.fence(m, -3.9, .02, -.7, { w: 2.2, h: .7 }); P.lamppost(m, 1.75, .03, -.75, { h: 1.9 });
        const [rx, ry, rz] = this.S.room; P.lantern(m, rx - .62, ry + 1.38, rz - .55, { power: 1.1, range: 4, h: .3 }); P.crate(m, rx - .95, ry, rz - .5, { s: .8 }); P.barrel(m, rx + 1, ry, rz - .55, { s: .75 }); P.ladder(m, rx + .55, ry, rz - 1.1, { h: 1.75, lean: 6 });
        for (const [a, b, s] of [[.75, -.05, 1], [.6, -.05, -1], [.9, -.1, .4]]) m.tube(X.path([a, b, .02], [a + s * 1.1, -1.25, .02], 7, .16, 5 + s), t => .035 * (1 - t * .8), { m: 'bark', c: '#6b4a34', smooth: 3 });
        this.L = P.lights(m);
      },
      live(t, o = {}) { const u = o.crack || 0; return N.join(P.shine(this.L || SETS.slice.L, t, { on: o.on }), N.clouds(t, { n: 5, at: [0, 9, -40], w: 60, d: 16, up: 6 }), X.crack(t, u, SETS.slice.crackPath)); },
      crackPath: X.path([-.75, .1, .1], [-.5, -8.6, .1], 26, .3, 3), marks: { surface: [-.5, .04, -.35], second: [1.35, .04, -.4], room: [.9, -4.02, -.55] },
      cams: { top: { eye: [.2, 1.25, 6.6], at: [.1, .75, -1], fov: 48 }, wide: { eye: [0, -1.6, 9.6], at: [0, -2.1, 0], fov: 50 }, room: { eye: [.75, -2.9, 3.5], at: [.88, -3.02, -.6], fov: 46 }, deep: { eye: [.1, -5.6, 6], at: [0, -6, 0], fov: 48 } },
    };
    SETS.head = {
      env: { ...P.PAINTED, key: '#cfe4ff', keyPower: 1.6, keyDir: [.1, .5, -.9], ambTop: '#d890cc', ambBottom: '#6a4290', ambPower: .7, fog: '#8a4a96', fogDensity: .03, fogStart: 2, air: { shafts: .03, lamps: .3, reach: 8 }, shadowSize: 7, shadowAt: [0, 1.1, 0], ink: 1.9, cel: .7, bloom: .3, vignette: .5, sat: 1.12, focus: { blur: .16, clear: 1.4 }, figTint: '#fff4fa', figShade: '#d8b8ec' },
      looks: { panic: { key: '#ff6a5a', keyPower: 2.2, ambTop: '#e0405a', ambBottom: '#5a1a4a', ambPower: .6, fog: '#a02a4a' }, asleep: { keyPower: .1, ambTop: '#4a4aa8', ambBottom: '#241a54', ambPower: .5, fog: '#2a2a70', bloom: .4 } },
      build(m) {
        const PINK = '#d2708f', DARK = '#a8466e', R = 3.05, W = (a, v, k = 1) => { const f = (1 + .025 * Math.sin(v * 13 + Math.sin(a * 5) * 1.6)) * (1 - .36 * v * v) * R * k; return [Math.sin(a) * f * .86, v * 2.8, -Math.cos(a) * f * .84]; }; // a round soft room, open towards the lens
        m.cyl(0, -.04, 0, 3.2, .05, { m: 'tufted', c: '#8a3a6a', uv: 1.5, seg: 48 }); m.surf(64, 24, (u, v) => W((u - .5) * 1.5 * Math.PI, v), { m: 'leather', c: PINK, uv: .7 }); m.cyl(0, 2.74, 0, 2.15, .06, { m: 'leather', c: DARK, uv: .7, seg: 40 });
        const r = rng(5); for (let i = 0; i < 44; i++) { const a0 = (r() - .5) * 1.42 * Math.PI, v0 = .1 + r() * .8, L = []; if (Math.abs(a0) < .62 && v0 > .3 && v0 < .8) continue; for (let k = 0; k < 9; k++) L.push(W(a0 + Math.sin(k * 1.1 + i) * .09 + k * .028 * (i % 2 ? 1 : -1), clamp(v0 + (k - 4) * .035 + Math.cos(k * 1.5 + i) * .03, .02, .97), .99)); m.tube(L, .042, { m: 'leather', c: i % 3 ? DARK : '#e08aa6', uv: .4, smooth: 4, sides: 8 }); } // folds of the brain
        // the panel with the two eyes
        m.extrude(catmull([[-1.5, 1.0], [-1.62, 1.55], [-1.4, 2.15], [0, 2.3], [1.4, 2.15], [1.62, 1.55], [1.5, 1.0], [0, .9]], 6, true), .12, { z: -1.72, m: 'metal', c: '#6a4a8c', metal: .4, r: .04 }); for (const x of [-1.42, -.02, 1.38]) for (const y of [1.12, 2.02]) m.ball(x, y, -1.65, .034, { m: 'gold', c: '#d99a2b', metal: .8, seg: 12 });
        // control desk
        m.box(0, 0, -1.2, 2.7, .74, .5, { m: 'board', c: '#6a4a9a', r: .05 }); m.box(0, .74, -1.18, 2.8, .05, .62, { m: 'metal', c: '#4b4668', metal: .5, r: .02 }); P.lever(m, -1.12, .79, -1.1, { angle: 30 }); P.lever(m, -.86, .79, -1.1, { angle: -20, c: '#f2b03a' }); P.button(m, 1.02, .79, -1.1, { text: 'WAKE UP', s: .8 }); P.phone(m, .55, .79, -1.1, { kind: 'dial', s: .9 }); for (let i = 0; i < 10; i++) m.ball(-.52 + i * .075, .805, -.98, .02, { m: 'plain', c: ['#ff5a4a', '#ffd23c', '#5ae08a', '#5ac8ff'][i % 4], e: 2, seg: 10, ink: 0 }); for (const x of [-.75, -.25, .3, .8]) P.gauge(m, x, .5, -.945, { r: .1, value: .3 + Math.abs(x) * .5 }); P.papers(m, .02, .79, -1.14, { n: 6 });
        P.pipes(m, -1.75, 0, -.85, { path: [[0, 0, 0], [0, 2, 0], [.25, 2.4, -.3]], r: .05, c: '#c86a8c', valve: true }); P.pipes(m, 1.72, 0, -.78, { path: [[0, 0, 0], [0, 1.8, 0], [-.2, 2.35, -.35]], r: .06, c: '#7a5ac8', valve: false }); P.cabinet(m, -1.95, 0, .3, { ry: 66, n: 4 }); P.sign(m, -2.0, 1.62, .1, { ry: 72, text: 'MEMORIES', w: .85, h: .22, kind: 'plate', font: 'fat' }); P.bookcase(m, 2.0, 0, .3, { ry: -68, w: .9, h: 1.7 }); P.light(m, [0, 2.45, -.2], { c: '#ffd0b0', power: .9, range: 4.5, glow: 0 }); P.papers(m, .9, .01, .5, { kind: 'scatter', n: 6 });
        this.L = P.lights(m);
      },
      parts: Object.assign({ lid(m) { m.surf(18, 10, (u, v) => { const x = (u - .5) * 2, h = Math.sqrt(Math.max(0, 1 - x * x * .92)); return [x * .55, -v * 1.1 * h - .55 * (1 - h), .05 + .12 * Math.sin(u * Math.PI)]; }, { m: 'leather', c: '#e08aa8', uv: .6 }); for (let k = 0; k < 7; k++) { const x = (k - 3) * .15; m.tube([[x, -1.02 + Math.abs(x) * .5, .14], [x * 1.2, -1.16 + Math.abs(x) * .5, .24]], .014, { m: 'plain', c: '#2a1a30' }); } } }, Object.fromEntries(['city', 'day', 'dusk', 'garden', 'sea'].map(k => [k, m => { for (const s of [-1, 1]) P.porthole(m, s * .72, 1.6, -1.64, { r: .52, view: k }); }]))),
      live(t, o = {}) { const k = clamp(o.shut || 0); return N.join({ movers: [{ g: o.view || 'day', copies: [{ m: place(0, 0, 0) }] }, { g: 'lid', copies: k > .02 ? [-1, 1].map(s => { const M = place(s * .72, 2.16, -1.56); M[5] *= k; return { m: M }; }) : [] }] }, P.shine(this.L || SETS.head.L, t, { on: o.on, dust: { n: 40, box: [-1.6, .3, -1.4, 1.6, 2.4, 1.4], size: .008, a: .6, c: '#ffd8f0' } })); },
      marks: { hero: [0, 0, -.2], left: [-.95, 0, .1], right: [.95, 0, .05] },
      cams: { wide: { eye: [.2, 1.55, 3.1], at: [0, 1.36, -1.4], fov: 52 }, medium: { eye: [.62, 1.62, 1.35], at: [-.02, 1.42, -1.4], fov: 52 }, face: { eye: [.22, 1.5, -1.5], at: [0, 1.46, .5], fov: 70 } },
    };
  }
  return X;
})();
