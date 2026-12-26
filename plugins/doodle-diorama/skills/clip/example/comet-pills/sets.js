'use strict';
// The Pills Against the Comet (Halley's comet, May 1910): people, things, places. Facts and sources: facts.md
const CREAM10 = '#fbf0d0', CRIM = '#c22f3a', INK10 = '#1e1320', GAS = '#9af07a';

// ---------- people. One hat or hair and one colour each ----------
Object.assign(CAST, {
  seller: { name: 'seller', head: 'long', hat: { k: 'straw', c: '#f4dc92', c2: CRIM }, hair: { k: 'short', c: '#3a2420' }, moustache: { k: 'handle', c: '#3a2420' }, body: { k: 'vest', c: CRIM }, shoes: '#3a2420' },
  father: { name: 'father', head: 'wide', hat: { k: 'night', c: '#4f7fd0' }, hair: { k: 'short', c: '#6b4329' }, moustache: { k: 'walrus', c: '#6b4329' }, body: { k: 'stripes', c: '#6f8fd8' }, shoes: '#5a3a2a' },
  mother: { name: 'mother', head: 'pear', hair: { k: 'bun', c: '#a8502a' }, body: { k: 'dress', c: '#2f9f86' }, shoes: '#3a2420' },
  child: { ...CAST.girl, name: 'child' },
  stargazer: { ...CAST.scientist, name: 'stargazer', body: { k: 'coat', c: '#8a4f8f' } },
});

// ---------- the pill box: one painted label for the thing in the hand and for the boxes that stand around ----------
// X Y = upper left corner, W wide, H high: COMET, the comet struck out, PILLS
const pillLabel = (x, X, Y, W, H) => {
  const fit = (s, y, h, c) => { x.font = `900 ${h}px "Arial Black", Arial`; const k = Math.min(1, W * .88 / x.measureText(s).width); x.save(); x.translate(X + W / 2, y); x.scale(k, 1); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = c; x.fillText(s, 0, h * .05); x.restore(); };
  x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.fillStyle = CREAM10; x.fillRect(X, Y, W, H); x.fillStyle = CRIM; x.fillRect(X, Y + H * .66, W, H * .34);
  x.fillStyle = '#27306e'; x.fillRect(X, Y + H * .335, W, H * .325); const cx = X + W * .27, cy = Y + H * .498, r = H * .085;
  for (const [dy, l, c] of [[-.8, .5, '#4fc46a'], [.75, .44, '#4fc46a'], [0, .56, '#a8f07a']]) { x.fillStyle = c; x.beginPath(); x.moveTo(cx, cy + dy * r - r * .55); x.quadraticCurveTo(cx + W * l * .6, cy + dy * r * 1.3 - r * .5, cx + W * l, cy + dy * r * 1.5 - r * .5); x.quadraticCurveTo(cx + W * l * .6, cy + dy * r * 1.3 + r * .5, cx, cy + dy * r + r * .55); x.fill(); } x.fillStyle = '#fff6c8'; x.beginPath(); x.arc(cx, cy, r * 1.25, 0, 7); x.fill();
  x.strokeStyle = '#ff4a3c'; x.lineWidth = H * .045; x.lineCap = 'round'; x.beginPath(); x.moveTo(X + W * .3, Y + H * .625); x.lineTo(X + W * .72, Y + H * .37); x.stroke();
  fit('COMET', Y + H * .17, H * .29, '#2a1c2a'); fit('PILLS', Y + H * .83, H * .29, '#fff2c4'); x.restore();
};
THINGS.pillbox = { flat: 1, b: [-30, -53, 34, 6], d(x, o) { const { ink, edgy, gleam } = PEN; x.translate(0, -6); ink(x, edgy([[-26, -40], [-20, -46], [32, -46], [32, -4], [26, 2], [-26, 2]]), '#d8c69a', 1.7); x.fillStyle = '#b99a62'; x.fill(edgy([[26, -40], [32, -46], [32, -4], [26, 2]])); pillLabel(x, -26, -40, 52, 42); x.strokeStyle = INK10; x.lineWidth = 1.5; x.strokeRect(-26, -40, 52, 42); gleam(x, [[-23, -37], [-23, -20]], 1.6, .7); x.translate(0, 6); } };
THINGS.pill = { b: [-9, -9, 9, 9], d(x, o) { const { ink, oval } = PEN; ink(x, oval(0, 0, 7.4), '#fff6e4', 1.6); x.save(); x.clip(oval(0, 0, 7.4)); x.fillStyle = '#ff5a4a'; x.fillRect(-8, 0, 16, 9); x.restore(); x.fillStyle = 'rgba(255,255,255,.9)'; x.fill(oval(-2.6, -3.2, 1.9, 1.4)); } };
// a box that flies through the air, a pill that jumps into a mouth
CAST.flybox = { name: 'flybox', box: [-36, -34, 40, 34], draw(x, pose) { x.save(); x.rotate((pose.a || 0) * Math.PI / 180); x.translate(-3, 27); THINGS.pillbox.d(x, {}); x.restore(); } };
CAST.flypill = { name: 'flypill', box: [-12, -12, 12, 12], draw(x) { THINGS.pill.d(x, {}); } };

// ---------- the comet: painted once, for the sky over the village and for the window of the shop ----------
const HEADC = [236, 788], TAILA = -46 * DEG;
const cometArt = (x, w, h) => {
  x.clearRect(0, 0, w, h); const ray = (a, L, w0, w1, c, al, blur, bend = 0) => { x.save(); x.translate(...HEADC); x.rotate(TAILA + a * DEG); x.filter = blur ? `blur(${blur}px)` : 'none'; const g = x.createLinearGradient(0, 0, L, 0); c.forEach((q, i) => g.addColorStop(i / (c.length - 1), q)); x.globalAlpha = al; x.fillStyle = g; x.beginPath(); x.moveTo(-w0, 0); x.quadraticCurveTo(-w0 * .4, -w0, w0, -w0); x.quadraticCurveTo(L * .5, -(w0 + w1) * .5 + bend * .3, L, -w1 + bend); x.lineTo(L, w1 + bend); x.quadraticCurveTo(L * .5, (w0 + w1) * .5 + bend * .3, w0, w0); x.quadraticCurveTo(-w0 * .4, w0, -w0, 0); x.fill(); x.restore(); };
  ray(0, 1060, 96, 330, ['rgba(120,255,170,.9)', 'rgba(60,214,140,.62)', 'rgba(30,150,140,.3)', 'rgba(20,90,140,0)'], .8, 26); ray(-3, 1000, 70, 210, ['rgba(214,255,150,1)', 'rgba(120,240,110,.8)', 'rgba(50,200,130,.4)', 'rgba(30,150,150,0)'], .85, 12, -30);
  ray(5, 860, 54, 120, ['rgba(240,255,190,1)', 'rgba(170,250,120,.75)', 'rgba(90,225,130,0)'], .85, 7, 50); ray(-9, 760, 30, 46, ['rgba(255,255,220,1)', 'rgba(190,255,140,.7)', 'rgba(120,240,150,0)'], .8, 4, -60);
  const r = rng(5); for (let i = 0; i < 26; i++) ray(-15 + r() * 30, 380 + r() * 600, 3 + r() * 5, 1, ['rgba(255,255,235,.95)', 'rgba(220,255,190,.55)', 'rgba(180,255,190,0)'], .35 + r() * .5, 1, (r() - .5) * 90);
  for (let i = 0; i < 40; i++) { const a = TAILA + (-15 + r() * 30) * DEG, d = 120 + r() * 800, s = 2 + r() * 5; x.fillStyle = `rgba(250,255,220,${.9 - d / 1300})`; x.beginPath(); const X = HEADC[0] + Math.cos(a) * d, Y = HEADC[1] + Math.sin(a) * d; x.moveTo(X, Y - s * 2); x.quadraticCurveTo(X, Y, X + s * 2, Y); x.quadraticCurveTo(X, Y, X, Y + s * 2); x.quadraticCurveTo(X, Y, X - s * 2, Y); x.quadraticCurveTo(X, Y, X, Y - s * 2); x.fill(); }
  const g = x.createRadialGradient(...HEADC, 6, ...HEADC, 118); g.addColorStop(0, '#ffffff'); g.addColorStop(.34, '#fffbd8'); g.addColorStop(.5, 'rgba(232,255,160,.85)'); g.addColorStop(1, 'rgba(140,255,150,0)'); x.fillStyle = g; x.beginPath(); x.arc(...HEADC, 118, 0, 7); x.fill();
};
// the same tail, but the gas looks at us: a skull of pale gas in the middle of it
const skullArt = (x, w, h) => {
  x.clearRect(0, 0, w, h); x.save(); x.translate(566, 452); x.rotate(-.13); const cr = () => { x.beginPath(); x.moveTo(-168, -20); x.bezierCurveTo(-176, -190, 176, -190, 168, -20); x.bezierCurveTo(166, 40, 128, 58, 108, 76); x.lineTo(100, 142); x.quadraticCurveTo(0, 176, -100, 142); x.lineTo(-108, 76); x.bezierCurveTo(-128, 58, -166, 40, -168, -20); x.closePath(); };
  x.filter = 'blur(30px)'; x.fillStyle = 'rgba(190,255,150,.9)'; cr(); x.fill(); x.filter = 'blur(3px)'; const g = x.createLinearGradient(-120, -150, 120, 150); g.addColorStop(0, '#fbffe2'); g.addColorStop(.55, '#d4ffa8'); g.addColorStop(1, '#7fe07a'); x.fillStyle = g; cr(); x.fill();
  x.fillStyle = '#124a45'; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(s * 26, -4); x.bezierCurveTo(s * 22, -62, s * 122, -72, s * 124, -14); x.bezierCurveTo(s * 124, 44, s * 34, 48, s * 26, -4); x.fill(); } x.beginPath(); x.moveTo(0, 26); x.lineTo(24, 72); x.lineTo(0, 62); x.lineTo(-24, 72); x.fill();
  x.strokeStyle = '#1d6a55'; x.lineWidth = 9; x.lineCap = 'round'; for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(i * 36, 96); x.lineTo(i * 35, 146); x.stroke(); } x.fillStyle = '#eaffb0'; for (const s of [-1, 1]) { x.beginPath(); x.arc(s * 70, -8, 15, 0, 7); x.fill(); } x.restore();
};

// ---------- the shop: ready place, looked at from the other side. My stand before the front window, the comet outside ----------
const roofs = (x, day) => { const C = day ? ['#c47a5c', '#a8604a', '#8f6a86', '#b98a5c'] : ['#3a2a6a', '#2f2460', '#46306e', '#33265e'], W = day ? '#7fb4e8' : '#ffc65a'; let X = -20; for (let i = 0; i < 9; i++) { const w = 150 + hash(i + 3) * 110, H = 150 + hash(i + 9) * 150, y = 1024 - H; x.fillStyle = C[i % 4]; x.strokeStyle = day ? '#4a2c3a' : '#140c30'; x.lineWidth = 7; x.lineJoin = 'round'; x.beginPath(); x.moveTo(X, 1040); x.lineTo(X, y); x.lineTo(X + w / 2, y - 90 - hash(i) * 60); x.lineTo(X + w, y); x.lineTo(X + w, 1040); x.closePath(); x.fill(); x.stroke(); x.beginPath(); x.rect(X + w * .66, y - 100, 30, 74); x.fill(); x.stroke(); for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) { x.fillStyle = hash(i * 7 + k * 3 + j) > .3 ? W : C[(i + 1) % 4]; x.beginPath(); x.rect(X + w * (.2 + k * .38), y + 34 + j * 92, w * .2, 48); x.fill(); x.stroke(); } X += w - 12; } };
const eveArt = (x, w, h) => { x.save(); x.scale(1 / 1.6, 1); const W = w * 1.6, g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1f1c66'); g.addColorStop(.45, '#4a3a9e'); g.addColorStop(.75, '#b0629e'); g.addColorStop(1, '#ff9a7a'); x.fillStyle = g; x.fillRect(0, 0, W, h); const r = rng(3); for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,250,230,${.35 + r() * .6})`; x.beginPath(); x.arc(r() * W, r() * h * .7, 1.5 + r() * 3.4, 0, 7); x.fill(); }
  const c = document.createElement('canvas'); c.width = c.height = 1024; cometArt(c.getContext('2d'), 1024, 1024); x.save(); x.translate(540, 436); x.rotate(.5); x.scale(.9, .9); x.drawImage(c, -HEADC[0], -HEADC[1]); x.restore(); roofs(x, false); x.restore(); };
const dayArt = (x, w, h) => { x.save(); x.scale(1 / 1.6, 1); const W = w * 1.6, g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#4f9fe8'); g.addColorStop(.6, '#a9dcf8'); g.addColorStop(1, '#fff0d0'); x.fillStyle = g; x.fillRect(0, 0, W, h); x.save(); x.translate(560, 330); x.fillStyle = 'rgba(255,240,170,.45)'; for (let i = 0; i < 14; i++) { x.rotate(TAU / 14); x.beginPath(); x.moveTo(-16, 0); x.lineTo(-46, 900); x.lineTo(46, 900); x.lineTo(16, 0); x.fill(); } x.fillStyle = '#fff3b0'; x.strokeStyle = '#ffd24a'; x.lineWidth = 12; x.beginPath(); x.arc(0, 0, 92, 0, 7); x.fill(); x.stroke(); x.restore();
  for (const [X, Y, s] of [[960, 300, 1], [250, 190, .8], [1330, 440, .9]]) { x.save(); x.translate(X, Y); x.scale(s, s); for (const [c, d] of [['#b9cdea', 14], ['#ffffff', 0]]) { x.fillStyle = c; x.beginPath(); for (const [a, b, q] of [[-90, 10, 54], [-30, -26, 70], [44, -12, 62], [104, 14, 46]]) { x.moveTo(a + q, b + d); x.arc(a, b + d, q, 0, 7); } x.rect(-100, 14 + d, 210, 44); x.fill(); } x.restore(); } roofs(x, true); x.restore(); };
const PX = -1.0, PZ = 1.85; // where the stand is. The camera looks to +z here, so the right side of the picture is -x
SETS.pillshop = { ...SETS.shop,
  env: { ...SETS.shop.env, focus: { blur: .22, clear: 1.2 }, shadowAt: [-1, 1.2, 1.6], shadowSize: 11 },
  build(m, art) {
    SETS.shop.build.call(this, m, art);
    m.at(PX, 0, PZ, 180, 0, 0, 1, () => { // from here on: front to the camera, right = right in the picture
      P.table(m, 0, 0, 0, { w: 1.62, d: .5, h: .86, kind: 'legs', c: '#8a5528', cloth: '#2f56a0', trim: '#ecb53a' });
      const L = P.pic('pilllabel', 320, 264, (x, w, h) => pillLabel(x, 0, 0, w, h)), one = (x, y, z, ry) => m.at(x, y, z, ry, 0, 0, 1, () => { m.box(0, 0, 0, .27, .222, .17, { m: 'paper', c: '#e6d3a4', r: .006 }); P.face(m, 0, .004, .087, .262, .214, L, { ink: 0 }); P.face(m, 0, .004, -.087, .262, .214, L, { ink: 0, ry: 180 }); });
      for (const s of [-1, 1]) { one(s * .66, .87, 0, -s * 5); one(s * .38, .87, .02, s * 4); one(s * .53, 1.094, .01, s * 7); }
      P.jar(m, .02, .87, .06, { kind: 'sweets', h: .27, fill: '#ffffff' });
    });
    for (const s of [-1, 1]) m.tube([[-1.14 + s * .8, 3.08, 3.82], [-1.14 + s * .8, 2.8, 3.82]], .008, { m: 'plain', c: '#f4e6c0' });
    this.L = P.lights(m);
  },
  parts: { ...SETS.shop.parts,
    eve(m, art) { m.quad([1.35, .3, 4.5], [-3.75, .3, 4.5], [-3.75, 3.4, 4.5], [1.35, 3.4, 4.5], { art: art('eve', eveArt), flags: FL.unlit | FL.noshadow, ink: 0 }); },
    day(m, art) { m.quad([1.35, .3, 4.5], [-3.75, .3, 4.5], [-3.75, 3.4, 4.5], [1.35, 3.4, 4.5], { art: art('day', dayArt), flags: FL.unlit | FL.noshadow, ink: 0 }); },
    board(m) { m.box(0, -.17, 0, 2.06, .34, .05, { m: 'board', c: '#7a2b26', r: .012 }); P.face(m, 0, -.155, .027, 2.0, .31, P.label('COMET PILLS', 1024, 160, CRIM, '#fff0b8', 'fat')); m.at(0, 0, 0, 0, 180, 0, 1, () => P.face(m, 0, -.155, .027, 2.0, .31, P.label('NEXT: 1986', 1024, 160, '#24387a', '#fff0b8', 'fat'))); },
  },
  live(t, o = {}) { // o.day = morning, no comet; o.flip 0..1 turns the board over
    const L = SETS.shop.live.call(this, t, o), f = o.flip || 0; return N.join(L, { movers: [{ g: o.day ? 'day' : 'eve', copies: [{ m: place(0, 0, 0) }] }, { g: 'board', copies: [{ m: place(-1.14, 2.76, 3.8, 180, -180 * f + 3 * Math.sin(t * 2)) }] }], lamps: o.day ? [] : [{ p: [-1.5, 2.1, 3.7], c: '#a8ffb0', power: .8, range: 3.4 }], sprites: o.day ? [] : [{ k: 'glow', p: [-.332, 2.08, 4.44], s: .42, c: '#eaffc0', power: .32, a: .9 }] }); },
  marks: { ...SETS.shop.marks, seller: [PX, 0, PZ + .66] },
};

// ---------- the night meadow: ready place, my comet instead of the moon, a big telescope ----------
const SKYC = [-3, 60.5, -100]; // middle of the comet picture in the sky
SETS.cometnight = { ...SETS.night,
  build(m, art) {
    SETS.night.build.call(this, m, art); this.comet = art('comet', cometArt); this.skull = art('skull', skullArt); const y = SETS.night.marks.hero[1];
    P.telescope(m, -.26, y, 3.0, { h: 2.4, up: 36, ry: -112, c: '#e0a83a', c2: '#6b3f22' }); P.crate(m, 1.62, y, 2.5, { w: .5, h: .34, d: .4 }); P.lantern(m, 1.62, y + .34, 2.5, { h: .42, power: 1.1 }); P.papers(m, 1.32, y + .02, 3.5, { n: 5, w: .3, d: .4, ry: 20 });
    this.L = P.lights(m);
  },
  live(t, o = {}) { // o.skull 0..1 = the gas shows its face
    const L = SETS.night.live.call(this, t, { ...o, moon: 0 }), k = o.skull || 0, S = 35, h = [SKYC[0] + (HEADC[0] / 512 - 1) * S, SKYC[1] - (HEADC[1] / 512 - 1) * S, SKYC[2] + 1], f = .93 + .07 * vnoise(t * 5, 2);
    return N.join(L, { sprites: [{ k: 'art', p: SKYC, s: S, art: this.comet, c: '#ffffff', power: 1.25 * f }, { k: 'glow', p: h, s: 15, c: '#c8ffb0', power: .75 * f }, { k: 'glow', p: h, s: 5.5, c: '#ffffe6', power: 1.6 }, k > 0 && { k: 'art', p: [SKYC[0], SKYC[1], SKYC[2] + 2], s: S * (.94 + .06 * k), art: this.skull, a: .92 * k, power: 1.2 }].filter(Boolean) });
  },
  marks: { ...SETS.night.marks, star: [.72, SETS.night.marks.hero[1], 3.22] },
};

// ---------- the front door from outside, very close: three keyholes, three eyes ----------
const holeAt = (x, y, s = 1) => [...arc(x, y, .13 * s, -58, 238, 20), [x - .1 * s, y - .33 * s], [x + .1 * s, y - .33 * s]], KEYS = [[-.13, 2.16, 1], [.15, 1.55, .94], [-.2, .8, .82]];
CAST.peep = { name: 'peep', box: [-26, -26, 26, 40], draw(x, p) { // one eye behind a hole. pose { px, py: where it looks, big: how wide open, brow: cm, lash, skin }
  const { oval, pen, brush } = PEN, r = 11.6 * (p.big ?? 1); x.fillStyle = '#fffdfb'; x.fillRect(-26, -26, 52, 66); x.fillStyle = 'rgba(120,100,200,.16)'; x.fillRect(4, -26, 22, 66); x.fillStyle = '#fff'; x.fill(oval(0, 0, r, r)); pen(x, oval(0, 0, r, r), 1.7, '#241826'); const X = (p.px || 0) * r * .42, Y = (p.py || 0) * r * .42; x.fillStyle = '#241826'; x.fill(oval(X, Y, 4.9, 5.2)); x.fillStyle = '#c8ff9a'; x.fill(oval(X + 1.6, Y - 1.8, 1.6)); if (p.shut) { x.fillStyle = '#fffdfb'; x.fill(oval(0, 0, r + 1.4)); brush(x, [[-r, 0], [0, 3.6], [r, 0]], 3, '#241826'); }
  brush(x, [[-10, -13 - (p.brow || 0)], [0, -16.5 - (p.brow || 0)], [9, -12.5 - (p.brow || 0)]], p.lash ? 1.8 : 3.4, p.hair || '#6b4329', .3, .1); if (p.lash) for (const a of [-140, -115, -90, -65]) pen(x, [[Math.cos(a * DEG) * r, Math.sin(a * DEG) * r], [Math.cos(a * DEG) * (r + 4.4), Math.sin(a * DEG) * (r + 4.4)]], 1.5, '#241826');
} };
SETS.door = {
  env: { ...P.PAINTED, key: '#c4ffc8', keyPower: 1.9, keyDir: [.62, .72, .6], ambTop: '#6a78e0', ambBottom: '#4a2f6e', ambPower: .6, fog: '#2f3f9c', fogDensity: 0, shadowSize: 4, shadowAt: [0, 1.5, 0], softness: .6, ink: 2, cel: .7, bloom: .28, vignette: .5, sat: 1.14, focus: { blur: .35, clear: .5 }, samples: 5 },
  build(m) {
    const D = [[-.92, -.6], [.92, -.6], [.92, 3.6], [-.92, 3.6]]; m.extrude(D, .16, { m: 'board', c: '#8f3f58', uv: 1.1, r: .004, holes: KEYS.map(k => holeAt(...k)) }); for (const x of [-.72, -.37, .35, .7]) m.box(x, -.6, .004, .018, 4.2, .006, { m: 'plain', c: '#4a1f38', ink: .4 });
    KEYS.forEach(([x, y, s], i) => { const w = .24 * s, a = y - .43 * s, b = y + .27 * s, pl = i === 1 ? [...arc(x, y, w * 1.02, -52, 232, 22), [x - w * .74, a], [x + w * .74, a]] : i === 2 ? [[x - w, a], [x + w, a], [x + w, b], [x - w, b]] : [...arc(x, b - w * .5, w, 0, 180, 14), ...arc(x, a + w * .5, w * .86, 180, 360, 12)]; m.extrude(pl, .045, { m: 'gold', c: ['#e6b040', '#d8a060', '#c9b26a'][i], metal: .8, uv: .5, z: .046, r: .012, holes: [holeAt(x, y, s)] }); for (const k of [-1, 1]) m.ball(x + k * w * .7, i === 2 ? b - .045 : y + w * .72, .05, .02 * s, { m: 'gold', c: '#a8762c', metal: .8, seg: 10 }); });
    for (const y of [1.12, 2.62]) { m.box(0, y, .02, 1.84, .15, .03, { m: 'metal', c: '#4b4a74', metal: .5, uv: .6, r: .01 }); for (let i = 0; i < 7; i++) m.ball(-.8 + i * .267, y + .075, .04, .026, { m: 'metal', c: '#6a6a94', metal: .6, seg: 10 }); }
    m.at(.52, 2.05, .02, 0, 0, 0, 1, () => { m.cyl(0, 0, 0, .085, .03, { m: 'gold', c: '#d99a2b', metal: .8, rx: 90, y: 0 }); m.torus(0, -.13, .06, .12, .022, { m: 'gold', c: '#e6b040', metal: .85 }); m.ball(0, -.25, .06, .036, { m: 'gold', c: '#e6b040', metal: .85, seg: 12 }); });
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) m.box(s * 1.13, -.6 + i * .47, .0, .4, .46, .5, { m: 'stone', c: i % 2 ? '#7f7aa8' : '#6f6a9a', uv: .9, r: .03 }); P.sign(m, .27, .66, .03, { text: 'NO\nCOMETS', w: .42, h: .3, c: '#f4ead0', bg: '#f4ead0', fg: CRIM, font: 'fat', rz: -4 });
    m.quad([-1.2, -.6, -1.0], [1.2, -.6, -1.0], [1.2, 3.6, -1.0], [-1.2, 3.6, -1.0], { m: 'plain', c: '#ffb45c', e: .5, ink: 0 }); // the warm room behind
    this.L = P.lights(m);
  },
  parts: { // what they stuff into the holes, drawn around the middle of the round part. The first shape fills the hole
    cork(m) { m.extrude(holeAt(0, 0, .985), .2, { m: 'plaster', c: '#a8743f', uv: .4, z: .02, r: .012 }); m.at(0, 0, .0, 24, -20, 0, 1, () => { m.lathe(0, 0, -.08, [[0, 0], [.1, 0], [.14, .28], [.128, .3], [0, .3]], { m: 'plaster', c: '#eda75a', uv: .35, rx: 90, seg: 28 }); for (let i = 0; i < 26; i++) { const a = i * 2.4, k = i / 26, r = .104 + .036 * k; m.ball(Math.cos(a) * r, Math.sin(a) * r, -.06 + .26 * k, [.012, .012, .016], { m: 'plain', c: '#a8683a', seg: 6, ink: 0 }); } for (let i = 0; i < 7; i++) { const a = i * 2.4, q = .02 + .085 * hash(i); m.ball(Math.cos(a) * q, Math.sin(a) * q, .22, [.012, .008, .004], { m: 'plain', c: '#a8683a', seg: 8, ink: 0 }); } }); },
    sock(m) { m.extrude(holeAt(0, 0, .985), .2, { m: 'cloth', c: '#e8d8c8', uv: .25, z: .012, r: .012 }); const L = catmull([[0, .02, -.1], [0, .02, .08], [.01, -.04, .17], [.03, -.17, .19], [.05, -.3, .17], [.02, -.37, .15]], 6), n = L.length - 1, k = 4; for (let i = 0; i < n; i += k) m.tube(L.slice(i, Math.min(n, i + k) + 1), .108 - .02 * i / n, { m: 'cloth', c: i / k % 2 ? '#fff4e6' : '#e0485a', uv: .2, smooth: 2, caps: i + k >= n }); m.ball(.0, -.37, .15, [.1, .075, .09], { m: 'cloth', c: '#e0485a', uv: .2 }); },
    paper(m) { // yesterday's paper, crumpled
      const pc = P.pic('oldpaper', 256, 256, (x, w, h) => { x.fillStyle = '#f0e4c2'; x.fillRect(0, 0, w, h); x.fillStyle = '#3a2f3a'; x.font = '900 44px Georgia, serif'; for (const [X, Y] of [[8, 60], [120, 176]]) x.fillText('COMET!', X, Y); for (let i = 0; i < 18; i++) { x.fillStyle = 'rgba(70,60,70,.6)'; x.fillRect(8 + (i % 3) * 84, 80 + Math.floor(i / 3) * 14, 70, 5); x.fillRect(8 + (i % 3) * 84, 196 + Math.floor(i / 3) * 12, 66, 4); } });
      m.extrude(holeAt(0, 0, .985), .2, { m: 'paper', c: '#cbb98c', uv: .3, z: .015, r: .012 }); P.paint(m, pc, o => m.ball(0, .01, .04, [.17, .16, .1], { ...o, m: 'paper', bump: .55, seed: 4, seg: 16 })); P.paint(m, pc, o => m.ball(.01, -.23, .04, [.13, .12, .08], { ...o, m: 'paper', bump: .55, seed: 9, seg: 16 }));
    },
  },
  live(t, o = {}) { // o.in = [u, u, u]: 0 not there, 1 in its place (over 1 = a little too far)
    const u = o.in || [0, 0, 0], open = KEYS.map((k, i) => clamp(1 - (u[i] || 0) * 1.6)), W = f => .9 + .1 * vnoise(t * 7 + f, f); return { movers: ['cork', 'sock', 'paper'].map((g, i) => u[i] > .02 && ({ g, copies: [{ m: place(KEYS[i][0], KEYS[i][1], lerp(-.42, .0, Math.min(1.35, u[i])), 0, 0, (1 - u[i]) * 50, KEYS[i][2]) }] })).filter(Boolean), lamps: KEYS.map(([x, y], i) => ({ p: [x, y, .3], c: '#ffb45c', power: .16 * open[i] * W(i), range: 1 })).filter(q => q.power > .01), sprites: KEYS.map(([x, y], i) => ({ k: 'glow', p: [x, y - .04, .12], s: .4, c: '#ffb050', power: .1 * W(i), a: .8 * open[i] })) };
  },
  marks: {}, cams: { close: { eye: [.1, 1.5, 2.55], at: [0, 1.46, 0], fov: 41 } },
};

// ---------- the parlour: the family waits. Same frame at night and in the morning ----------
SETS.parlour = {
  env: { ...P.PAINTED, key: '#8fffb0', keyPower: .9, keyDir: [-.5, .5, -.62], ambTop: '#5a54d8', ambBottom: '#33246e', ambPower: .62, fog: '#2a2478', fogDensity: .012, fogStart: 3, air: { shafts: .02, reach: 9, lamps: .12 }, shadowSize: 7, shadowAt: [0, 1.1, -.4], ink: 2, cel: .7, bloom: .28, vignette: .5, sat: 1.14, focus: { blur: .34, clear: 1 }, figTint: '#f0e6ff', figShade: '#a49ae6' },
  looks: { morning: { key: '#ffdf9c', keyPower: 3.6, ambTop: '#efe0ff', ambBottom: '#c89a90', ambPower: .9, fog: '#ffe0b0', fogDensity: .003, air: { shafts: .012, reach: 9, lamps: .03 }, bloom: .16, vignette: .26, figTint: '#fff6e6', figShade: '#e4cfd8', o: { day: 1 } } },
  build(m) {
    const W = '#8a5a9e'; m.floor(0, 0, 5.4, 6, { m: 'board', c: '#8a5a3c', uv: 1.5 }); P.rug(m, 0, .006, .5, { r: 1.5, c: '#a8323a', c2: '#f0dcae', c3: '#2f6b70' });
    P.wall(m, 0, 0, -2, { w: 5.2, h: 3.1, d: .26, m: 'damask', c: W, c2: '#5a3426', frame: 'wood', base: .16, top: .14, uv: .9, holes: [{ x: -.86, y: 1.0, w: 1.1, h: 1.5, window: { kind: 'cross', frame: 'wood', c: '#7a4a2c', c2: '#5a3522', open: true } }] }); P.panels(m, .9, 0, -1.86, { w: 3.2, h: .94, c: '#6b4030' }); P.panels(m, -2.0, 0, -1.86, { w: 1.1, h: .94, c: '#6b4030' }); P.panels(m, -.86, 0, -1.86, { w: 1.1, h: .94, c: '#6b4030' });
    for (const s of [-1, 1]) P.wall(m, s * 2.5, 0, .4, { w: 5, h: 3.1, d: .24, ry: -s * 90, m: 'damask', c: W, c2: '#5a3426', frame: 'wood', base: .16, top: .14, uv: .9 });
    P.frame(m, .84, 1.78, -1.86, { kind: 'portrait', w: .46, h: .6, tilt: 3 }); P.cupboard(m, 2.0, 0, -1.55, { w: .95, h: 1.9, glass: true, c: '#7a4528' });
    P.table(m, 0, 0, .12, { w: 1.86, d: .74, h: .74, kind: 'legs', c: '#8a5230', cloth: '#5b8f9c', trim: '#ecc25a' }); P.cup(m, -.72, .75, .22, { c: '#7fb4d8', s: 1.4 }); P.cup(m, .74, .75, .26, { c: '#e8a0b0', s: 1.4 }); P.plate(m, .02, .75, .3, { s: 1.3 });
    const L = P.pic('pilllabel', 320, 264, (x, w, h) => pillLabel(x, 0, 0, w, h)); m.at(.4, .75, .3, -12, 0, 0, 1, () => { m.box(0, 0, 0, .27, .222, .17, { m: 'paper', c: '#e6d3a4', r: .006 }); P.face(m, 0, .004, .087, .262, .214, L, { ink: 0 }); });
    P.chair(m, -.98, 0, 1.36, { kind: 'wood', ry: 200, c: '#6b3f22' }); P.plant(m, 1.16, 0, 1.2, { kind: 'fern', h: 1.05, pot: '#3f6f9f' }); for (const s of [-1, 1]) P.chair(m, s * .52, 0, -.62, { kind: 'wood', c: '#7a4a28' });
    this.L = P.lights(m);
  },
  parts: {
    night(m) { // drawn curtains with green light behind them, the clock before midnight, the candle
      m.quad([-1.5, .95, -2.2], [-.2, .95, -2.2], [-.2, 2.6, -2.2], [-1.5, 2.6, -2.2], { m: 'plain', c: '#8affa0', e: 1.5, ink: 0 }); P.curtain(m, -1.19, .82, -1.78, { w: .62, h: 1.86, folds: 5, c: '#7a2a5a', trim: '#e0a63a', rod: false }); P.curtain(m, -.5, .82, -1.78, { w: .62, h: 1.86, folds: 5, c: '#7a2a5a', trim: '#e0a63a', rod: false }); m.tube([[-1.62, 2.7, -1.78], [-.08, 2.7, -1.78]], .025, { m: 'gold', c: '#d99a2b', metal: .8 });
      P.clock(m, .16, 2.16, -1.86, { kind: 'old', r: .25, hour: 11, minute: 57 }); P.candle(m, -.24, .75, .32, { h: .2, s: 1.6 });
    },
    day(m) { P.view(m, -.86, .95, -2.2, 1.3, 1.7, 'day'); P.curtain(m, -1.4, .82, -1.78, { w: .36, h: 1.86, folds: 5, c: '#a83a6a', trim: '#e0a63a', rod: false }); P.curtain(m, -.3, .82, -1.78, { w: .36, h: 1.86, folds: 5, c: '#a83a6a', trim: '#e0a63a', rod: false }); m.tube([[-1.62, 2.7, -1.78], [-.08, 2.7, -1.78]], .025, { m: 'gold', c: '#d99a2b', metal: .8 }); P.clock(m, .16, 2.16, -1.86, { kind: 'old', r: .25, hour: 7, minute: 2 }); P.candle(m, -.24, .75, .32, { h: .05, s: 1.6, lit: false }); },
  },
  live(t, o = {}) {
    const n = !o.day; return N.join(P.shine(this.L || SETS.parlour.L, t, { dust: { n: 60, box: [-2, .3, -1.8, 2, 2.6, 1.4], size: .006, a: .5, c: n ? '#c8ffc8' : '#fff0c0' } }), { movers: [{ g: n ? 'night' : 'day', copies: [{ m: place(0, 0, 0) }] }], lamps: n ? [{ p: [-.24, 1.28, .42], c: '#ffa040', power: .62 * (.92 + .08 * vnoise(t * 9, 1)), range: 3 }, { p: [-.86, 1.7, -1.6], c: '#7fff9a', power: .16, range: 1.3 }] : [{ p: [-.86, 1.9, -1.2], c: '#ffe0a0', power: .7, range: 3 }], sprites: n ? [{ k: 'flame', p: [-.24, 1.19, .32], s: [.05, .1], c: '#ff9a30', power: 1.6 }, { k: 'glow', p: [-.24, 1.19, .33], s: .42, c: '#ff9a40', power: .22 }] : [] });
  },
  marks: { father: [-.47, 0, -.62], mother: [.5, 0, -.6], child: [.02, 0, -.4] }, cams: { table: { eye: [.02, 1.4, 2.8], at: [0, 1.12, -.5], fov: 44 } },
};

// ---------- space: Earth has a face and must go through the tail ----------
CAST.earth = { name: 'earth', box: [-92, -128, 92, 24], draw(x, p, t) { // middle at 0,-50, radius 50. pose { f: happy wide gasp hold, look: [x, y], rot: metres the land has turned, arms: 0..1 up, sick: 0..1 }
  const { ink, pen, oval, shape, brush, gleam } = PEN, R = 50, C = oval(0, -50, R, R * .98), F = '#241826', hold = p.f === 'hold', L = p.look || [0, 0], lx = L[0] * 11, ly = L[1] * 8;
  const arm = (P0) => { pen(x, P0, 6.4, INK10); const e = P0[P0.length - 1]; x.fillStyle = INK10; x.beginPath(); x.arc(e[0], e[1], 6, 0, 7); x.fill(); }, a = p.arms || 0, w = 3 * Math.sin(t * 17);
  if (!hold) arm([[-46, -38], [-64, -38 - 20 * a], [-70, -30 - 62 * a + w]]); if (!hold) arm([[46, -38], [66, -38 - 20 * a], [72, -30 - 62 * a - w]]);
  if (hold) for (const s of [-1, 1]) { ink(x, oval(s * 44, -34, 15, 13), '#5ab4f0', 1.8); }
  ink(x, C, '#3f9fe8', 2.1); x.save(); x.clip(C); const g = x.createRadialGradient(-18, -72, 8, 0, -50, 62); g.addColorStop(0, '#8fd4ff'); g.addColorStop(.5, '#3f9fe8'); g.addColorStop(1, '#2a55b8'); x.fillStyle = g; x.fillRect(-60, -110, 120, 120);
  const land = (P0) => { for (const d of [-150, 0, 150]) { x.save(); x.translate((((p.rot || 0) + 75) % 150 + 150) % 150 - 75 + d, 0); ink(x, shape(P0), '#62c05a', 1.1, .5); x.restore(); } }; land([[-52, -88], [-30, -96], [-14, -88], [-20, -78], [-34, -72], [-40, -60], [-52, -66]]); land([[-36, -24], [-20, -28], [-12, -18], [-18, -4], [-28, 2], [-36, -10]]); land([[28, -90], [50, -92], [62, -76], [52, -64], [36, -68]]); land([[34, -34], [52, -38], [58, -20], [44, -8], [34, -18]]);
  x.fillStyle = '#f4fbff'; x.beginPath(); x.ellipse(0, -99, 24, 7, 0, 0, 7); x.fill(); const s = x.createLinearGradient(-50, -90, 50, -10); s.addColorStop(.5, 'rgba(24,8,80,0)'); s.addColorStop(1, 'rgba(24,8,80,.42)'); x.fillStyle = s; x.fillRect(-60, -110, 120, 120); if (p.sick) { x.fillStyle = `rgba(160,235,90,${.5 * p.sick})`; x.fillRect(-60, -110, 120, 120); } x.restore();
  pen(x, C, 2.2, INK10); gleam(x, [[-38, -72], [-28, -86], [-12, -93]], 4, .8);
  // the face
  if (hold) { for (const k of [-1, 1]) { brush(x, [[k * 8 + lx, -60 + ly], [k * 17 + lx, -55 + ly], [k * 8 + lx, -50 + ly]], 3.6, F, .5, .5); x.fillStyle = 'rgba(255,120,120,.55)'; x.fill(oval(k * 42, -33, 9, 6)); brush(x, [[k * 6 + lx, -72 + ly], [k * 22 + lx, -68 + ly]], 3.4, F, .4, .1); } ink(x, oval(lx, -32 + ly, 4.4, 3.4), '#7a2030', 1.3, .4); arm([[34, -14], [22, -12], [lx + 5, -26 + ly]]); }
  else { const r = p.f === 'happy' ? 8.4 : p.f === 'gasp' ? 11.4 : 10.4; for (const k of [-1, 1]) { const X = k * 14 + lx, Y = -58 + ly; x.fillStyle = '#fff'; x.fill(oval(X, Y, r, r * 1.08)); pen(x, oval(X, Y, r, r * 1.08), 1.9, F); x.fillStyle = F; x.fill(oval(X + L[0] * r * .42, Y + L[1] * r * .42, p.f === 'happy' ? 4 : 2.6)); if (p.shut) { x.fillStyle = '#3f9fe8'; x.fill(oval(X, Y, r + 1.4)); brush(x, [[X - r, Y], [X, Y + 3], [X + r, Y]], 3, F); } const b = p.f === 'happy' ? 0 : 6; brush(x, [[X - 8, Y - r - 4 - (k > 0 ? b : 0)], [X, Y - r - 7 - b * .5], [X + 8, Y - r - 4 - (k < 0 ? b : 0)]], 3, F, .3, .1); }
    if (p.f === 'happy') { const m = shape([[lx - 13, -38 + ly, 1], [lx + 13, -38 + ly, 1], [lx + 8, -27 + ly], [lx, -24 + ly], [lx - 8, -27 + ly]]); ink(x, m, '#7a2030', 1.4, .4); x.fillStyle = '#fff'; x.fillRect(lx - 10, -37 + ly, 20, 4); } else ink(x, oval(lx, -31 + ly, p.f === 'gasp' ? 10 : 5.6, p.f === 'gasp' ? 12 : 7), '#7a2030', 1.5, .4);
    if (p.f !== 'happy') { x.fillStyle = '#bfe8ff'; const d = shape([[36, -84, 1], [41, -74], [36, -69], [31, -74]]); ink(x, d, '#bfe8ff', 1.1, .3); } }
} };
const spaceArt = (x, w, h) => { const g = x.createLinearGradient(0, 0, w * .5, h); g.addColorStop(0, '#1a1050'); g.addColorStop(.5, '#2a1a72'); g.addColorStop(1, '#120a3c'); x.fillStyle = g; x.fillRect(0, 0, w, h); const r = rng(9); x.filter = 'blur(34px)'; for (let i = 0; i < 26; i++) { x.fillStyle = ['rgba(120,70,210,.38)', 'rgba(60,90,220,.34)', 'rgba(210,80,170,.24)', 'rgba(40,150,190,.22)'][i % 4]; x.beginPath(); x.ellipse(r() * w, r() * h, 60 + r() * 170, 30 + r() * 80, -.7 + r() * .4, 0, 7); x.fill(); } x.filter = 'none';
  for (let i = 0; i < 420; i++) { x.fillStyle = `rgba(255,${235 + r() * 20 | 0},${215 + r() * 40 | 0},${.3 + r() * .7})`; x.beginPath(); x.arc(r() * w, r() * h, .8 + Math.pow(r(), 5) * 4, 0, 7); x.fill(); } for (let i = 0; i < 16; i++) { const X = r() * w, Y = r() * h, s = 8 + r() * 15; x.fillStyle = '#fffbe6'; x.beginPath(); x.moveTo(X, Y - s); x.quadraticCurveTo(X, Y, X + s, Y); x.quadraticCurveTo(X, Y, X, Y + s); x.quadraticCurveTo(X, Y, X - s, Y); x.quadraticCurveTo(X, Y, X, Y - s); x.fill(); } };
SETS.space = {
  env: { ...P.PAINTED, key: '#f0ffc8', keyPower: 2.6, keyDir: [.75, .5, .45], ambTop: '#6a7cff', ambBottom: '#5a2f8e', ambPower: .7, fog: '#1a1050', fogDensity: 0, ink: 1.8, cel: .7, bloom: .34, vignette: .42, sat: 1.16, shadowSize: 12, shadowAt: [1, 1.5, 0], air: { shafts: 0, lamps: .3 }, focus: { blur: .3, clear: 1.4 }, sky: { top: '#1a1050', mid: '#2a1a72', hor: '#120a3c' }, figTint: '#ffffff', figShade: '#a8a0f0' },
  build(m, art) { this.tail = art('tail', cometArt); m.quad([-13, -11, -16], [15, -11, -16], [15, 17, -16], [-13, 17, -16], { art: art('space', spaceArt), flags: FL.unlit | FL.noshadow, ink: 0 }); m.ball(-2.7, 5.1, -8, 1.15, { m: 'rock', c: '#c9b6e6', uv: 1.6, seg: 30 }); m.ball(4.9, -1.9, -11, 1.9, { m: 'plaster', c: '#e08a5c', uv: 1.6, seg: 34 }); m.torus(4.9, -1.9, -11, 2.9, .16, { m: 'plaster', c: '#ffd08a', rx: 74, ry: 14, seg: 50 }); },
  parts: { stone(m) { m.rock(0, 0, 0, 1, 5, { c: '#8a7ab8' }); }, ice(m) { m.ball(0, 0, 0, .46, { m: 'rock', c: '#eaf8ff', bump: .42, seed: 3, seg: 30, uv: .9 }); for (let i = 0; i < 7; i++) { const a = i * 2.4, b = (hash(i) - .5) * 2, p = [Math.cos(a) * Math.cos(b) * .43, Math.sin(b) * .43, Math.sin(a) * Math.cos(b) * .43]; m.ball(...p, .07 + .05 * hash(i + 4), { m: 'rock', c: '#a9c8ee', bump: .3, seg: 12, uv: .5 }); } } },
  live(t, o = {}) { // o.x = where the tail crosses the way of Earth, o.go = metres that everything has flown past
    const X = o.x ?? 3, go = o.go || 0, S = [], C = ['#8ff07a', '#5fdc86', '#c8ff9a', '#7ae86a']; for (let i = 0; i < 46; i++) { const h = k => hash(i * 3.7 + k * 1.9), y = lerp(-1.3, 2.7, h(4)), z = lerp(-3.2, 1.1, h(2)), u = h(1); S.push({ k: 'smoke', p: [X + .55 + (3.2 - y) * .42 + (u - .42) * lerp(.7, 3.3, clamp((3.6 - y) / 3.4)) + .08 * Math.sin(t * 3 + i), y + .1 * Math.sin(t * 2.6 + i * 2), z], s: [(.55 + .6 * h(3)), (.42 + .45 * h(5))], c: C[i % 4], a: (z > .35 ? .3 : .46) * smooth(0, .16, u) * smooth(1, .8, u) * smooth(3.1, 1.3, y), seed: i * 1.7 }); } for (let i = 0; i < 40; i++) { const h = k => hash(i * 5.1 + k * 2.3 + 50), y = lerp(-1, 4.2, h(4)); S.push({ k: 'dust', p: [X + (3.2 - y) * .5 + (h(1) - .3) * 2.6, y, lerp(-2, 1.4, h(2))], s: .012 + .022 * h(3), c: '#f4ffd0', a: .9, power: 1.5 }); }
    const head = [X + .62, 3.42, -3.4]; S.push({ k: 'art', p: [head[0] + 2.36, head[1] - 4.09, -3.6], s: 6.2, art: this.tail, turn: -106, power: .8, a: .9 }, { k: 'glow', p: [head[0], head[1], -4.2], s: 1.5, c: '#a8ff9a', power: .45 });
    return { movers: [{ g: 'ice', copies: [{ m: place(...head, t * 60, t * 24) }] }, { g: 'stone', copies: [0, 1, 2, 3, 4].map(i => ({ m: place(((i * 1.7 - go * (1 + i * .22) + 4) % 8 + 8) % 8 - 4, [3.1, .1, 2.5, -.25, 3.5][i], [-2.4, -1.2, -4, .9, -5][i], t * 40 + i * 50, i * 30, 0, .1 + .07 * hash(i)) })) }], sprites: S, lamps: [{ p: [X + 1.4, 2.9, -.9], c: '#b8ff8a', power: .8, range: 4 }] };
  },
  marks: {}, cams: { mid: { eye: [0, 1.5, 4.2], at: [0, 1.45, 0], fov: 44 } },
};
