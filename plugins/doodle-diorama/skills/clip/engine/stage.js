'use strict';
/* Doodle Diorama, part 4: the stage. Loads places (SETS), draws single pictures. Used by films and by tests.

   SETS.name = {
     env:  { ... },              light, sky, air and colours of the place (all names: see ENV below)
     build(m, art) { ... },      everything that stands still, drawn into the Mesh m. art(key, draw(ctx, w, h)) paints a picture (1024 x 1024) and gives its number for the option art: of a shape
     parts: { flag(m) { ... } }, shapes for things that move, each drawn around 0,0,0
     live(t, o) { return { movers: [{ g: 'flag', copies: [{ m: place(x, y, z, ry), tint, glow }] }], sprites: [...], lamps: [...] } },   what moves at second t (o = what the shot hands over)
     lamps: [{ p: [x, y, z], c: '#ffb45c', power: 1, range: 7, flicker: .3, dir: [0, -1, 0], cone: 35 }],
     marks: { hero: [x, y, z] }, places to stand        cams: { wide: { eye, at, fov, focus: metres, look: 'night' } }   good cameras; focus and look (the light that belongs to this view) may be left out
   }
   ENV, all optional: key keyPower keyDir (direction TO the light)  ambTop ambBottom ambPower  rim rimPower  shadowSize softness  ao aoRadius  fog fogDensity fogStart fogHeight fogSun  air { shafts reach lamps focus }
     sky { top mid hor sun sunDir sunSize sunPower rays stars clouds cloud cloudScale horizon glow }  ink inkColor edge (light line beside the ink) bumps cel wind  bloom bloomFrom exposure sat contrast lift gain vignette  focus { z clear blur }  figTint figShade figLight (-1 = people are lit from the right) figRim (colour of the light lines on people)
   Sprites { k, p, s, c, a, power, turn, seed }: glow, flame, smoke, dust, ring (width), art (art number), cone (width of the top), streak (dir) */
const SETS = {}, STAGE = { sets: {}, art: 0, drawn: {} };
const ENV0 = { samples: 4, key: '#fff0d6', keyPower: 2.5, keyDir: [-.5, .8, .6], ambTop: '#8f9bd0', ambBottom: '#5d4560', ambPower: .5, rimPower: .3, shadowSize: 16, softness: 1, ao: 1.7, fogDensity: .003, bloom: .2, sat: 1.08, contrast: .3, vignette: .4, focus: { blur: .4 } };
const envOf = (...list) => { const o = {}; for (const e of [ENV0, ...list]) if (e) for (const k in e) o[k] = e[k] && typeof e[k] === 'object' && !Array.isArray(e[k]) ? { ...(o[k] || {}), ...e[k] } : e[k]; return o; };

async function openStage(cfg = {}) {
  const r = await fetch('/names.json'); Mesh.known = await r.json(); STAGE.size = cfg.matSize || 512; STAGE.cfg = cfg; return window.E = STAGE.E = new Engine(cfg);
}
async function loadMaterials() { // fetches the materials that shapes have asked for since the last time, only the new ones
  const need = Mesh.names.slice(), had = STAGE.have || []; if (had.length === need.length) return; const from = had.length && need.length <= STAGE.E.matCap ? had.length : 0, list = []; for (const n of need.slice(from)) list.push(new Uint8Array(await (await fetch('/mat/' + n + '-' + STAGE.size)).arrayBuffer())); if (list.length) STAGE.E.materials(list, STAGE.size, from); STAGE.have = need;
}
// the triangles of a shape that carry a picture: make.py check looks there for writing. STAGE.drawn = what was painted on every layer, with its part of the layer
const picturesOn = q => { const L = [], F = q.f, U = q.u; for (let i = 0; i < q.ni; i += 3) { const A = [0, 1, 2].map(k => q.idx[i + k] * 9), l = (U[A[0] + 8] >>> 16 & 255) - 1; if (l >= 0) L.push({ l, p: A.map(a => [F[a], F[a + 1], F[a + 2]]), u: A.map(a => [F[a + 4], F[a + 5]]) }); } return L; };
async function loadSet(name) { // builds a place once and keeps it
  if (STAGE.sets[name]) return STAGE.sets[name]; const S = SETS[name]; if (!S) throw new Error('no place called "' + name + '", there are: ' + Object.keys(SETS).join(' ')); const E = STAGE.E, m = new Mesh(20000), s = { name, def: S, parts: {} };
  const art = (key, draw) => { const k = name + ':' + key; let i = E.artKey.indexOf(k); if (i < 0) { i = STAGE.art++; E.art(i, k, draw); STAGE.drawn[i] = [{ r: [0, 0, 1, 1], w: E.artT.w, h: E.artT.h, draw }]; } return i; };
  S.build && S.build(m, art); s.pictures = picturesOn(m); s.partPictures = {}; s.statics = m.ni ? [E.load(m)] : []; s.corners = m.n; for (const k in S.parts || {}) { const q = new Mesh(); S.parts[k](q, art); const L = picturesOn(q); if (L.length) s.partPictures[k] = L; s.parts[k] = E.load(q); } s.lo = m.lo; s.hi = m.hi; await loadMaterials(); return STAGE.sets[name] = s;
}
// everything of a place at second t, ready for the renderer; extra = { movers, sprites, lamps, figs } of a shot
// env.o = things a look of a place wants from live(t, o): looks: { closed: { ambPower: .3, o: { on: 0 } } }. live also gets the light as o.env
function sceneOf(s, t, o = {}, extra = {}, env = {}) { o = { ...(env.o || {}), ...o, env };
  const L = s.def.live ? s.def.live(t, o) || {} : {}, mv = [...(L.movers || []), ...(extra.movers || [])].map(q => { const g = typeof q.g === 'string' ? s.parts[q.g] : q.g; if (!g) throw new Error('place ' + s.name + ' has no part "' + q.g + '"'); return { ...q, g }; });
  return { statics: s.statics, movers: mv, sprites: [...(L.sprites || []), ...(extra.sprites || [])], lamps: [...(s.def.lamps || []), ...(L.lamps || []), ...(extra.lamps || [])], figs: extra.figs || [] };
}
// ---------- drawn figures ----------
/* A figure of a shot: { who, pose, at: [x, y, z] feet, size: 1, flip, t, tint, glow, a: 0..1 see-through (use env.samples 8 or more), shadow, key: needed when two poses differ only in a function }. doodle.js draws it in centimetres: x to the right, y DOWN, the feet at 0,0 (the head is at about y = -160).
   Only the part that the camera sees is drawn, as sharp as the screen needs it. Figures with the same look share one picture. */
// A flat drawn thing instead of a person: { name, box: [x0, y0, x1, y1] in centimetres, draw(ctx, pose, t) }. PEN has the brushes of the drawn people: PEN.ink(ctx, path, colour) = filled shape with their outline.
// pose.spin (degrees) turns it around its middle, or around who.pivot = [x, y] (lean turns around the feet)
const midOf = w => w.pivot || [(w.box[0] + w.box[2]) / 2, (w.box[1] + w.box[3]) / 2];
const boxOf = (w, p) => { if (!w.draw) return figBox(w, p); if (!p.spin) return w.box; const c = midOf(w), R = Math.max(...[0, 2].flatMap(i => [1, 3].map(j => Math.hypot(w.box[i] - c[0], w.box[j] - c[1])))); return [c[0] - R, c[1] - R, c[0] + R, c[1] + R]; };
const drawOf = (x, w, p, t) => { if (!w.draw) return drawFigure(x, w, p, t); if (p.spin) { const c = midOf(w); x.translate(c[0], c[1]); x.rotate(p.spin * DEG); x.translate(-c[0], -c[1]); } w.draw(x, p, t); };
// the two directions of a flat card, across and up: people and things stand upright. Seen from above people turn to the lens, but arms and flat things lie level on the table, also when the camera is a little tilted, so that no hand dips under a sandwich
const cardAxes = (q, f) => { if (q.right && q.up) return [q.right, q.up]; const ref = Math.abs(f[1]) > .999 ? [0, 0, -1] : [0, 1, 0], r = norm(cross(f, ref)); if (Math.abs(f[1]) <= .8) return [q.right || r, q.up || [0, 1, 0]]; if (!q.who.draw && !q.who.only) return [q.right || r, q.up || cross(r, f)]; const ahead = Math.abs(f[1]) > .999 ? [0, 0, -1] : norm([f[0], 0, f[2]]); return [q.right || norm(cross(ahead, [0, 1, 0])), q.up || ahead]; };
// where the four corners of the view (a little widened) meet the plane through d with the normal n, measured along r and up; fewer than four when some never do
const cornersOn = (f, tv, n, d, r, up) => { const a = norm(cross(f, Math.abs(f[1]) > .999 ? [0, 0, -1] : [0, 1, 0])), b = cross(a, f), o = []; for (const i of [-1.25, 1.25]) for (const j of [-1.15, 1.15]) { const w = add(f, add(mul(a, i * tv * 9 / 16), mul(b, j * tv))), k = dot(n, d) / dot(n, w); if (k > 0 && k < 1e4) { const h = sub(mul(w, k), d); o.push([dot(h, r), dot(h, up)]); } } return o; };
function putFigures(E, list, cam, t, env = {}) { // env.figLight: -1 = light on people from the right, env.figRim = colour of their light lines (torch '#ffb45c', moon '#bcd2ff')
  if (env.figLight || env.figRim) list = list.map(q => q.who.draw ? q : { ...q, pose: { ...(env.figLight ? { light: env.figLight } : null), ...(env.figRim ? { rim: env.figRim } : null), ...q.pose } });
  const f = norm(sub(cam.at, cam.eye)), flat = Math.abs(f[1]) > .8, tv = Math.tan((cam.fov || 40) * DEG / 2), out = [], keys = [];
  if (list.length > E.nf) list = list.map((q, i) => [dot(sub(q.at, cam.eye), f), i, q]).sort((a, b) => a[0] - b[0]).map(q => q[2]);   // the nearest ones first, in case there are too many
  for (const q of list) { const [r, up] = cardAxes(q, f);
    const S = (q.size || 1) / 100, B = boxOf(q.who, q.pose || {}), d = sub(q.at, cam.eye), z = dot(d, f); if (z < (q.near ?? .5)) continue; const vh = z * tv * 2.5 / S, vw = vh * 9 / 16, n = norm(cross(r, up)), k0 = dot(n, f), hit = Math.abs(k0) < .05 ? [0, 0, 0] : sub(add(cam.eye, mul(f, dot(d, n) / k0)), q.at), fx = q.flip ? -1 : 1, hx = dot(hit, r) / S * fx, hy = -dot(hit, up) / S;
    const m = vw * .15; let x0 = Math.max(B[0], hx - vw / 2 - m), x1 = Math.min(B[2], hx + vw / 2 + m), y0 = Math.max(B[1], hy - vh * .62), y1 = Math.min(B[3], hy + vh * .62);
    if (q.right || q.up) { const L = cornersOn(f, tv, n, d, r, up).map(([a, b]) => [a / S * fx, -b / S]), X = L.map(p => p[0]), Y = L.map(p => p[1]); [x0, y0, x1, y1] = L.length < 4 ? B : [Math.max(B[0], Math.min(...X)), Math.max(B[1], Math.min(...Y)), Math.min(B[2], Math.max(...X)), Math.min(B[3], Math.max(...Y))]; } /* a thing with its own directions, a paper that lies on a desk: seen flat, the middle of the view meets its plane metres away */ if (x1 - x0 < 2 || y1 - y0 < 2) continue; const e = 6; x0 = Math.floor(x0 / e) * e; y0 = Math.floor(y0 / e) * e; x1 = Math.ceil(x1 / e) * e; y1 = Math.ceil(y1 / e) * e;
    const k = Math.min(E.fw / (x1 - x0), E.fh / (y1 - y0)), key = JSON.stringify([q.who.name || q.who, q.pose, q.key, x0, y0, +k.toFixed(3), Math.round((q.t ?? t) * 30)]); let l = keys.indexOf(key); if (l < 0 && keys.length >= E.nf) { if (!STAGE.many) { STAGE.many = 1; console.log('more than ' + E.nf + ' different people in one picture: the farthest are left out. Give some the same pose and t, or put the crowd into the place: people(m, art, crowd({ ... }))'); } continue; } if (l < 0) { l = keys.push(key) - 1; E.figure(l, key, x => { x.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); x.lineCap = x.lineJoin = 'round'; drawOf(x, q.who, q.pose || {}, q.t ?? t); }); }
    const X0 = x0 * S, X1 = (x0 + E.fw / k) * S, Y1 = -y0 * S, Y0 = -(y0 + E.fh / k) * S; out.push({ id: q.id, size: q.size, layer: l, at: q.at, box: q.flip ? [-X1, Y0, -X0, Y1] : [X0, Y0, X1, Y1], flip: q.flip, lean: q.lean, tint: q.tint, shade: q.shade, glow: q.glow, a: q.a, shadow: q.shadow, right: flat ? r : q.right, up: flat ? up : q.up });
  }
  return out;
}
// sharp distance and depth so that all these people are sharp, as far as they are in the picture. The nearest one counts most
function sharpOn(list, cam) { const f = norm(sub(cam.at, cam.eye)), r = norm(cross(f, Math.abs(f[1]) > .99 ? [0, 0, -1] : [0, 1, 0])), k = Math.tan((cam.fov || 42) * DEG / 2) * 9 / 16, Z = list.map(q => { const d = sub(add(q.at, [0, 1.3 * (q.size || 1), 0]), cam.eye), z = dot(d, f); return Math.abs(dot(d, r)) < z * k + .15 ? z : 0; }).filter(z => z > .5); if (!Z.length) return null; const a = Math.min(...Z), b = Math.min(Math.max(...Z), a * 1.8); return { z: (a + b) / 2, clear: Math.max(a * .12, (b - a) / 2 + .25) }; }
const jpg = (c, q = .93) => c.toDataURL('image/jpeg', q).split(',')[1];

// ---------- tests: SCENES.name = { set, cam: { eye, at, fov }, env, t, o, figs: [{ who, pose, at }] } or SHEETS.name = { w, h, draw(ctx, w, h) } for flat drawings ----------
const SCENES = {}, SHEETS = {};
async function testShot(name, n) {
  const t0 = performance.now(); if (SHEETS[name]) { const q = SHEETS[name], c = document.createElement('canvas'); c.width = q.w; c.height = q.h; const x = c.getContext('2d'); x.fillStyle = q.bg || '#8d93a8'; x.fillRect(0, 0, q.w, q.h); q.draw(x, q.w, q.h); return { w: q.w, h: q.h, ms: Math.round(performance.now() - t0), img: jpg(c) }; }
  const q = SCENES[name]; if (!q) throw new Error('no scene "' + name + '", there are: ' + [...Object.keys(SCENES), ...Object.keys(SHEETS)].join(' ')); const s = await loadSet(q.set), lk = q.look || (typeof q.cam === 'string' && (s.def.cams[q.cam] || {}).look), env = envOf(s.def.env, lk && s.def.looks[lk], q.env), t = q.t || 0, cam = typeof q.cam === 'string' ? s.def.cams[q.cam] : q.cam || (s.def.cams || {}).wide, sharp = !(env.focus || {}).z && !cam.focus && Array.isArray(q.figs) && q.figs.length ? sharpOn(q.figs, cam) : null, figs = q.figs ? typeof q.figs === 'function' ? q.figs(STAGE.E) : putFigures(STAGE.E, q.figs.map(p => typeof p.who === 'string' ? { ...p, who: CAST[p.who] || (() => { throw new Error('nobody is called "' + p.who + '", there are: ' + Object.keys(CAST).join(' ')); })() } : p), cam, t, env) : [], t1 = performance.now();
  if (sharp) env.focus = { ...env.focus, ...sharp }; STAGE.E.render(() => ({ cam, scene: sceneOf(s, t, q.o, { figs, sprites: q.sprites, lamps: q.lamps, movers: q.movers }, env) }), env, t, n); const img = jpg(STAGE.E.canvas); return { w: STAGE.E.w, h: STAGE.E.h, build: Math.round(t1 - t0), ms: Math.round(performance.now() - t1), corners: s.corners, img };
}
