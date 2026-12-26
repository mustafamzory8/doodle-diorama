'use strict';
/* The film without a browser: times, captions, sounds, typing mistakes, and where everybody stands in the picture. make.py starts it (steps plan and where); it may read files, but not write or start anything.
   node where.js CLIPFOLDER plan                              everything make.py has to know, as JSON. Two invented voices, one faster, one slower, show what is not tied to its word
   node where.js CLIPFOLDER words 1.15                        the times of the words with such a voice
   node where.js CLIPFOLDER 12.3,3-4,s5 [cup=.3,.8,1 ...]     where faces, hands and held things are, 0..1 across and down; name=x,y,z = a point of the place */
const fs = require('fs'), path = require('path'), vm = require('vm'), [dir, what = 'plan', ...more] = process.argv.slice(2);
class Path2D { } for (const k of ['moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'closePath', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'addPath']) Path2D.prototype[k] = () => { };
const files = ['mesh.js', 'render.js', 'mats.js', 'stage.js', 'doodle.js', 'props.js', 'nature.js', 'special.js', ...fs.readdirSync(__dirname).filter(f => /^sets-.*\.js$/.test(f)).sort(), 'film.js'].map(f => path.join(__dirname, f)).concat(['sets.js', 'film.js'].map(f => path.join(dir, f)).filter(f => fs.existsSync(f)));
const C = vm.createContext({ module: { exports: {} }, Path2D, console, performance: { now: () => 0 }, document: {} }); C.window = C;
for (const f of files) vm.runInContext(fs.readFileSync(f, 'utf8'), C, { filename: f });
const { F, planOf, camAt, peopleAt, pxSpeed, bodySpots, bones, boxOf, inspect } = vm.runInContext('({ F, planOf, camAt, peopleAt, pxSpeed, bodySpots, bones, boxOf, inspect })', C);
const words = JSON.parse(fs.readFileSync(path.join(dir, 'words.json'), 'utf8')), r2 = v => +v.toFixed(2);
// another voice: f times as long, and every second sentence a little faster than the others
function other(f) { let k = f * 1.12, n = 0, was = 0, now = 0; const W = words.words.map(x => { const s = now + (x.s - was) * k, e = s + (x.e - x.s) * k; was = x.e; now = e; if (/[.!?]["”’']?$/.test(x.w)) k = f * (++n % 2 ? .88 : 1.12); return { ...x, s: +s.toFixed(3), e: +e.toFixed(3) }; }); return { duration: +(now + words.duration - was).toFixed(3), words: W }; }
function plan() {
  const o = planOf(words), known = new Set(o.typos), more = {}; o.other = [];
  for (const [f, name] of [[.88, 'faster'], [1.15, 'slower']]) { let L; try { L = planOf(other(f)).typos; } catch (e) { L = [e.message]; } for (const m of L) if (!known.has(m)) (more[m.replace(/ at -?[\d.]+ s|\d+\.\d+ s|\d+\.\d+/g, '')] ||= [m, []])[1].push(name); }
  for (const [m, L] of Object.values(more)) o.other.push(`with a ${L.join(' or a ')} voice: ${m}`); return o;
}
function moments(q) { const o = []; for (const x of q.split(',')) { const m = /^s(\d+)(?:-(\d+))?$/.exec(x), r = /^([\d.]+)-([\d.]+)$/.exec(x); if (m) for (const s of F.shots.slice(+m[1], +(m[2] ?? m[1]) + 1)) for (const u of [.06, .3, .5, .7, .95]) o.push(s.t + s.d * u); else if (r) for (let t = +r[1]; t <= +r[2] + 1e-6; t += .1) o.push(t); else o.push(+x); } return o; }
function where(T, points) {
  T = Math.max(0, Math.min(T, F.dur - .001)); let i = F.shots.length - 1; while (i > 0 && F.shots[i].t > T + 1e-6) i--; const s = F.shots[i], c = camAt(s, T), V = inspect.viewOf(c), cap = F.chunks.find(q => T >= q.s - .001 && T < q.e), xy = p => r2(p[0]) + ',' + r2(p[1]), box = L => `${r2(Math.min(...L.map(p => p[0])))}-${r2(Math.max(...L.map(p => p[0])))} x ${r2(Math.min(...L.map(p => p[1])))}-${r2(Math.max(...L.map(p => p[1])))}`, rim = (b, f) => [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(p => f(...p));
  console.log(`\n${T.toFixed(2)}  shot ${i} +${(T - s.t).toFixed(2)}  ${s.set}  ${cap ? `"${cap.text}" at ${s.cap ?? .704}` : 'no caption'}  eye ${c.eye.map(r2)} at ${c.at.map(r2)} fov ${r2(c.fov || 42)}, moves ${pxSpeed(c, camAt(s, Math.min(T + 1 / 30, s.end - 1e-4))).toFixed(0)} pixels a picture`);
  for (const q of peopleAt(s, T).map(q => ({ q, card: inspect.cardOf(q, V) })).map(o => ({ ...o, z: o.card(0, -100)[2] })).filter(o => o.z > .3).sort((a, b) => a.z - b.z)) {
    const { card, z } = q, p = q.q, pose = p.pose || {}, L = [`${p.id}${p.minor ? ' (minor)' : ''}`.padEnd(18), `${z.toFixed(1)} m`], flat = p.who.draw || p.who.only; if (!flat) { const K = bodySpots(p.who, pose, p.t ?? 0), b = bones(p.who, pose, p.t ?? 0); if (K.face) { const m = card(...K.face.c), e = card(K.face.c[0] + K.face.rx, K.face.c[1] - K.face.ry); L.push(`face ${xy(m)} +-${r2(Math.abs(e[0] - m[0]))},${r2(Math.abs(e[1] - m[1]))} ${typeof pose.face === 'string' ? pose.face : ''}`); } else L.push('from behind'); const H = [-1, 1].map(k => b.A[k] && b.A[k].p).filter(Boolean).map(h => xy(card(...b.out(h)))); if (H.length) L.push('hands ' + H.join(' ')); for (const h of K.held) L.push(`[${h.k} ${box(rim(h.b, (x, y) => card(...h.out(x, y))))}]`); }
    L.push('all ' + box(rim(boxOf(p.who, pose), card))); console.log('  ' + L.join('  ')); }
  for (const [n, p] of points) { const q = V.see(p); console.log(`  * ${n} ${xy(q)}  ${q[2].toFixed(1)} m`); }
}
let out; try { if (what === 'plan') out = JSON.stringify(plan()); else if (what === 'words') out = JSON.stringify(other(+more[0] || 1)); else { planOf(words); const P = more.filter(x => x.includes('=')).map(x => [x.split('=')[0], x.split('=')[1].split(',').map(Number)]); for (const T of moments(what)) where(T, P); } } catch (e) { out = JSON.stringify({ err: e.message }); }
if (out) fs.writeSync(1, out);
