'use strict';
/* Doodle Diorama, part 1: maths and shapes. No libraries.
   Units are metres, y is up, a grown figure is about 1.9 high. Every solid stands on its y (y is the BOTTOM), unless it says "centre".
   A Mesh collects triangles with a material each. Static things of a place go into one Mesh, moving things into their own. */
const W = 1080, H = 1920, PI = Math.PI, TAU = PI * 2, DEG = PI / 180;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const rng = seed => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const vnoise = (x, y = 0, z = 0) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, s = t => t * t * (3 - 2 * t), n = (a, b, c) => hash(a + b * 57.31 + c * 113.7), u = s(f), v = s(g), w = s(h);
  return lerp(lerp(lerp(n(i, j, k), n(i + 1, j, k), u), lerp(n(i, j + 1, k), n(i + 1, j + 1, k), u), v), lerp(lerp(n(i, j, k + 1), n(i + 1, j, k + 1), u), lerp(n(i, j + 1, k + 1), n(i + 1, j + 1, k + 1), u), v), w); };
const fbm = (x, y = 0, z = 0, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * vnoise(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.3; a *= .5; } return s; };
const srgb = c => { if (typeof c !== 'string') return c; const n = parseInt(c.length === 4 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1, 7), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const lin = c => srgb(c).map(v => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4));
const hexmix = (a, b, t) => '#' + mix3(srgb(a), srgb(b), t).map(v => Math.round(clamp(v) * 255).toString(16).padStart(2, '0')).join('');

// ---------- 3x4 matrices, row by row: [xx xy xz tx, yx yy yz ty, zx zy zz tz] ----------
const M_ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mmul = (a, b) => { const o = new Array(12); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0); return o; };
// place(x, y, z, turn about y, tip about x, roll about z, size): roll first, then tip, then turn. Angles in degrees.
const place = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => {
  const a = ry * DEG, b = rx * DEG, c = rz * DEG, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c), q = Array.isArray(s) ? s : [s, s, s];
  return [(ca * cc + sa * sb * sc) * q[0], (-ca * sc + sa * sb * cc) * q[1], sa * cb * q[2], x, cb * sc * q[0], cb * cc * q[1], -sb * q[2], y, (-sa * cc + ca * sb * sc) * q[0], (sa * sc + ca * sb * cc) * q[1], ca * cb * q[2], z];
};
const mpt = (m, p) => [m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11]];

// ---------- curves ----------
const catmull = (pts, n = 8, closed = false) => { // smooth line through points
  const o = [], N = pts.length, g = i => closed ? pts[(i + N) % N] : pts[clamp(i, 0, N - 1)], end = closed ? N : N - 1;
  for (let i = 0; i < end; i++) for (let k = 0; k < n; k++) { const t = k / n, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); o.push(b.map((_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
  if (!closed) o.push(pts[N - 1].slice()); return o;
};
const arc = (cx, cy, r, a0, a1, n = 16, ry = r) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n) * DEG; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry]; });

// ---------- flat shapes into triangles (ear clipping, holes are joined with a bridge) ----------
function earcut(outer, holes = []) {
  const area = p => { let s = 0; for (let i = 0, n = p.length; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const pts = [], ring = (p, ccw) => { const q = (area(p) > 0) === ccw ? p : p.slice().reverse(); return q.map(v => { pts.push(v); return pts.length - 1; }); };
  let loop = ring(outer, true);
  const hs = holes.map(h => ring(h, false)).sort((a, b) => Math.max(...b.map(i => pts[i][0])) - Math.max(...a.map(i => pts[i][0])));
  const crosses = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < -1e-12 && o(c, d, a) * o(c, d, b) < -1e-12; };
  for (const h of hs) {
    let hi = 0; h.forEach((v, i) => { if (pts[v][0] > pts[h[hi]][0]) hi = i; }); const P = pts[h[hi]];
    const cand = loop.map((v, i) => [i, Math.hypot(pts[v][0] - P[0], pts[v][1] - P[1])]).sort((a, b) => a[1] - b[1]);
    const li = (cand.find(([i]) => { const Q = pts[loop[i]]; for (const L of [loop, ...hs]) for (let k = 0; k < L.length; k++) if (crosses(P, Q, pts[L[k]], pts[L[(k + 1) % L.length]])) return false; return true; }) || cand[0])[0];
    loop = [...loop.slice(0, li + 1), ...h.slice(hi), ...h.slice(0, hi + 1), ...loop.slice(li)];
  }
  const tri = [], L = loop.slice(), cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guard = L.length * L.length + 50;
  while (L.length > 3 && guard-- > 0) {
    let cut = false;
    for (let i = 0; i < L.length; i++) {
      const ia = L[(i + L.length - 1) % L.length], ib = L[i], ic = L[(i + 1) % L.length], a = pts[ia], b = pts[ib], c = pts[ic]; if (cr(a, b, c) <= 1e-12) continue;
      let ok = true; for (const v of L) { if (v === ia || v === ib || v === ic) continue; const p = pts[v]; if ((p[0] === a[0] && p[1] === a[1]) || (p[0] === b[0] && p[1] === b[1]) || (p[0] === c[0] && p[1] === c[1])) continue; if (cr(a, b, p) >= -1e-12 && cr(b, c, p) >= -1e-12 && cr(c, a, p) >= -1e-12) { ok = false; break; } }
      if (ok) { tri.push(ia, ib, ic); L.splice(i, 1); cut = true; break; }
    }
    if (!cut) { L.splice(0, 1); }
  }
  if (L.length === 3) tri.push(...L); return { pts, tri };
}

// ---------- meshes ----------
const STRIDE = 36, FL = { cut: 1, unlit: 2, water: 4, noshadow: 8, noink: 16, glassy: 32, soft: 64 };
class Mesh {
  /* o (options of every shape):  m material name ('stone', 'wood' ...)   c colour '#rrggbb'   e glow 0..8   rough 0..2 (1 = as painted)   metal 0..1
     ink 0..1 strength of the dark line   uv texture size (2 = twice as large)   art picture number (Art)   sway 0..1 moves in the wind   id own number: a line is drawn where two ids meet   flags FL.* */
  constructor(cap = 3000) { this.n = 0; this.cap = cap; this.buf = new ArrayBuffer(cap * STRIDE); this.view(); this.idx = new Uint32Array(cap * 2); this.ni = 0; this.M = M_ID; this.stack = []; this.o = {}; this.auto = 1; this.lo = [1e9, 1e9, 1e9]; this.hi = [-1e9, -1e9, -1e9]; }
  view() { this.f = new Float32Array(this.buf); this.u = new Uint32Array(this.buf); this.b = new Uint8Array(this.buf); }
  grow(v, i) {
    if (this.n + v > this.cap) { while (this.n + v > this.cap) this.cap = this.cap * 2; const nb = new ArrayBuffer(this.cap * STRIDE); new Uint8Array(nb).set(this.b.subarray(0, this.n * STRIDE)); this.buf = nb; this.view(); }
    if (this.ni + i > this.idx.length) { let l = this.idx.length; while (this.ni + i > l) l *= 2; const ni = new Uint32Array(l); ni.set(this.idx.subarray(0, this.ni)); this.idx = ni; }
  }
  style(o = {}) { // colours and numbers of the following corners
    const q = { ...this.o, ...o }, c = srgb(q.c || '#ffffff'), B = v => Math.round(clamp(v) * 255), id = q.id ?? (this.auto = this.auto % 250 + 1);
    this.sC = (B(c[0]) | B(c[1]) << 8 | B(c[2]) << 16 | B((q.e || 0) / 8) << 24) >>> 0;
    this.sM = ((typeof q.m === 'number' ? q.m : Mesh.mat(q.m || 'plain')) | B((q.rough ?? 1) / 2) << 8 | B(q.metal ?? 0) << 16 | B(q.ink ?? 1) << 24) >>> 0;
    this.sX = ((id & 255) | B(q.sway || 0) << 8 | ((q.art ?? -1) + 1) << 16 | (q.flags || 0) << 24) >>> 0; if ((q.flags || 0) & FL.glassy) this.glass = true; this.uvs = 1 / (q.uv || 1); this.q = q; return q;
  }
  vert(p, n, u, v) {
    const m = this.M, i = this.n++, a = i * 9, x = m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3], y = m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7], z = m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11];
    let nx = m[0] * n[0] + m[1] * n[1] + m[2] * n[2], ny = m[4] * n[0] + m[5] * n[1] + m[6] * n[2], nz = m[8] * n[0] + m[9] * n[1] + m[10] * n[2]; const l = 511 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    this.f[a] = x; this.f[a + 1] = y; this.f[a + 2] = z; this.u[a + 3] = ((Math.round(nx * l) & 1023) | (Math.round(ny * l) & 1023) << 10 | (Math.round(nz * l) & 1023) << 20) >>> 0; this.f[a + 4] = u; this.f[a + 5] = v; this.u[a + 6] = this.sC; this.u[a + 7] = this.sM; this.u[a + 8] = this.sX;
    if (x < this.lo[0]) this.lo[0] = x; if (y < this.lo[1]) this.lo[1] = y; if (z < this.lo[2]) this.lo[2] = z; if (x > this.hi[0]) this.hi[0] = x; if (y > this.hi[1]) this.hi[1] = y; if (z > this.hi[2]) this.hi[2] = z; return i;
  }
  tri(a, b, c) { this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  // at(place(...) or x, y, z, ry, rx, rz, s, function): everything drawn inside the function is moved there
  at(...a) { const fn = a.pop(), m = Array.isArray(a[0]) ? a[0] : place(...a); this.stack.push(this.M); this.M = mmul(this.M, m); try { fn(this); } finally { this.M = this.stack.pop(); } return this; }
  with(o, fn) { const old = this.o; this.o = { ...old, ...o }; fn(this); this.o = old; return this; }

  // ---------- basic shapes ----------
  box(x, y, z, w, h, d, o = {}) { // stands on y, x and z are the middle; o.r bevel, o.ry o.rx o.rz turn
    const q = this.style(o), r = Math.min(q.r ?? .015, w * .49, h * .49, d * .49), k = r > .0005 ? 1 : 0, X = w / 2, Y = h / 2, Z = d / 2, s = this.uvs, ou = q.uo ?? hash(x * 3.1 + z * 7.7 + y) * 4, ov = q.vo ?? hash(x * 5.3 + y * 2.9) * 4;
    this.stack.push(this.M); this.M = mmul(this.M, mmul(place(x, y, z, q.ry || 0, q.rx || 0, q.rz || 0), place(0, Y, 0)));
    const e = [X, Y, Z], st = k ? [[-1, -1], [-1, 0], [1, 0], [1, 1]] : [[-1, 0], [1, 0]], m = st.length; this.grow(6 * m * m, 6 * 6 * (m - 1) * (m - 1));
    for (const [a, u, v] of [[0, 2, 1], [1, 0, 2], [2, 0, 1]]) for (const S of [1, -1]) {
      const b0 = this.n;
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
        const p = [0, 0, 0], n = [0, 0, 0], cu = st[i], cv = st[j]; n[a] = S; n[u] = cu[1]; n[v] = cv[1]; const l = norm(n);
        p[a] = S * (e[a] - r) + l[a] * r; p[u] = cu[0] * (e[u] - r) + l[u] * r; p[v] = cv[0] * (e[v] - r) + l[v] * r;
        this.vert(p, l, (a === 0 ? -S * p[u] : a === 2 ? S * p[u] : p[u]) * s + ou, p[v] * s + ov);
      }
      const flip = (a === 2 ? S > 0 : S < 0);
      for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const p = b0 + j * m + i, r1 = p + m; if (flip) { this.tri(p, p + 1, r1 + 1); this.tri(p, r1 + 1, r1); } else { this.tri(p, r1 + 1, p + 1); this.tri(p, r1, r1 + 1); } }
    }
    this.M = this.stack.pop(); return this;
  }
  quad(a, b, c, d, o = {}) { // four corners against the clock seen from the front; the picture fills it when o.fit or o.art is given
    const q = this.style(o), n = norm(cross(sub(b, a), sub(d, a))), w = len(sub(b, a)), h = len(sub(d, a)), f = q.fit || q.art != null, s = this.uvs; this.grow(4, 6);
    const i = this.vert(a, n, f ? 0 : 0, f ? 1 : 0); this.vert(b, n, f ? 1 : w * s, f ? 1 : 0); this.vert(c, n, f ? 1 : w * s, f ? 0 : h * s); this.vert(d, n, 0, f ? 0 : h * s); this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3); return this;
  }
  card(x, y, z, w, h, o = {}) { return this.at(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0, 1, () => this.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0], { ...o })); } // upright picture that looks to +z
  floor(x, z, w, d, o = {}) { const y = o.y || 0; return this.at(x, y, z, o.ry || 0, 0, 0, 1, () => this.quad([-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], o)); }
  surf(nu, nv, fn, o = {}) { // any surface: fn(u, v) gives a point, u and v run 0..1; o.wrap joins the u ends; o.flip turns it inside out
    const q = this.style(o), P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(fn(i / nu, j / nv));
    const g = (i, j) => P[clamp(j, 0, nv) * (nu + 1) + (q.wrap ? (i + nu) % nu : clamp(i, 0, nu))], s = this.uvs, U = [0], V = [0], mj = nv >> 1, mi = nu >> 1;
    for (let i = 1; i <= nu; i++) U.push(U[i - 1] + len(sub(P[mj * (nu + 1) + i], P[mj * (nu + 1) + i - 1]))); for (let j = 1; j <= nv; j++) V.push(V[j - 1] + len(sub(P[j * (nu + 1) + mi], P[(j - 1) * (nu + 1) + mi])));
    if (q.wrap) { const k = Math.max(1, Math.round(U[nu] * s)) / (U[nu] * s || 1); for (let i = 0; i <= nu; i++) U[i] *= k; }
    this.grow((nu + 1) * (nv + 1), nu * nv * 6); const b0 = this.n, F = q.flip ? -1 : 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { let n = cross(sub(g(i + 1, j), g(i - 1, j)), sub(g(i, j + 1), g(i, j - 1))); if (len(n) < 1e-9) n = cross(sub(g(i + 1, j === 0 ? 1 : nv - 1), g(i - 1, j === 0 ? 1 : nv - 1)), sub(g(i, j + 1), g(i, j - 1))); if (len(n) < 1e-9) n = [0, j ? 1 : -1, 0]; this.vert(P[j * (nu + 1) + i], mul(norm(n), F), q.fit || q.art != null ? i / nu : U[i] * s, q.fit || q.art != null ? 1 - j / nv : V[j] * s); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b0 + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; if (F > 0) { this.tri(a, b, d); this.tri(a, d, c); } else { this.tri(a, d, b); this.tri(a, c, d); } } return this;
  }
  lathe(x, y, z, prof, o = {}) { // a turned shape: prof = [[radius, height], ...] from bottom to top; corners sharper than 40 degrees stay sharp; o.seg, o.a0, o.a1 (part of the circle)
    const q = this.style(o), sg = q.seg || 28, a0 = (q.a0 ?? 0) * DEG, a1 = (q.a1 ?? 360) * DEG, s = this.uvs, N = [], np = prof.length;
    for (let i = 0; i < np - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; N.push([dy / l, -dr / l]); }
    const mx = Math.max(...prof.map(p => p[0])), circ = mx * (a1 - a0), ru = Math.max(1, Math.round(circ * s)); let vv = 0; this.grow((sg + 1) * 2 * (np - 1), sg * (np - 1) * 6);
    this.stack.push(this.M); this.M = mmul(this.M, place(x, y, z, q.ry || 0, q.rx || 0, q.rz || 0));
    for (let i = 0; i < np - 1; i++) {
      const jn = (a, b) => a && b && a[0] * b[0] + a[1] * b[1] > .766 ? (() => { const n = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l]; })() : null, nA = jn(N[i - 1], N[i]) || N[i], nB = jn(N[i], N[i + 1]) || N[i], L = Math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]), b0 = this.n;
      for (const [p, n, v] of [[prof[i], nA, vv], [prof[i + 1], nB, vv + L]]) for (let k = 0; k <= sg; k++) { const a = lerp(a0, a1, k / sg), c = Math.cos(a), t = Math.sin(a); this.vert([t * p[0], p[1], c * p[0]], [t * n[0], n[1], c * n[0]], k / sg * ru, v * s); }
      for (let k = 0; k < sg; k++) { const a = b0 + k, c = a + sg + 1; this.tri(a, a + 1, c + 1); this.tri(a, c + 1, c); } vv += L;
    }
    this.M = this.stack.pop(); return this;
  }
  cyl(x, y, z, r, h, o = {}) { const b = Math.min(o.r ?? .012, r * .4, h * .4), t = o.top ?? r; return this.lathe(x, y, z, [[0, 0], [r - b, 0], [r, b], [t, h - b], [Math.max(0, t - b), h], [0, h]], o); }
  cone(x, y, z, r, h, o = {}) { return this.lathe(x, y, z, [[0, 0], [r, 0], [0, h]], o); }
  ball(x, y, z, r, o = {}) { // centre at x y z; r number or [rx, ry, rz]
    const R = Array.isArray(r) ? r : [r, r, r], n = o.seg || 24, m = Math.max(6, n >> 1); return this.at(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0, 1, () => this.surf(n, m, (u, v) => { const a = u * TAU, b = (v - .5) * PI, w = o.bump ? 1 + o.bump * (fbm(Math.sin(a) * Math.cos(b) * 2 + (o.seed || 0) * 9 + 9, Math.sin(b) * 2 + 9, Math.cos(a) * Math.cos(b) * 2 + 9) - .47) * 2 : 1; return [Math.sin(a) * Math.cos(b) * R[0] * w, Math.sin(b) * R[1] * w, Math.cos(a) * Math.cos(b) * R[2] * w]; }, { ...o, wrap: true })); }
  torus(x, y, z, R, r, o = {}) { const n = o.seg || 32, m = o.sides || 12, a0 = (o.a0 ?? 0) * DEG, a1 = (o.a1 ?? 360) * DEG; return this.at(x, y, z, o.ry || 0, o.rx || 0, o.rz || 0, 1, () => this.surf(n, m, (u, v) => { const a = lerp(a0, a1, u), b = -v * TAU, k = R + Math.cos(b) * r; return [Math.cos(a) * k, Math.sin(a) * k, Math.sin(b) * r]; }, { ...o, wrap: o.a1 == null })); } // ring that looks to +z
  tube(pts, r, o = {}) { // a pipe along points (o.smooth n makes it a soft curve); r number or function(0..1)
    const P = o.smooth ? catmull(pts, o.smooth) : pts, n = P.length - 1, sd = o.sides || 10, R = typeof r === 'function' ? r : () => r, F = []; let up = null;
    for (let i = 0; i <= n; i++) { const t = norm(sub(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)])); if (!up) up = Math.abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; const s = norm(cross(t, up)); up = norm(cross(s, t)); F.push([s, up]); }
    this.surf(sd, n, (u, v) => { const i = Math.round(v * n), a = u * TAU, k = R(i / n), [s, w] = F[i]; return add(P[i], add(mul(s, Math.cos(a) * k), mul(w, Math.sin(a) * k))); }, { ...o, wrap: true });
    if (o.caps !== false) for (const e of [0, n]) { const k = R(e / n); if (k > .002) this.ball(...P[e], k, { ...o, seg: Math.max(8, sd) }); } return this;
  }
  extrude(shape, depth, o = {}) { // flat outline [[x, y], ...] made thick: front looks to +z, back at z - depth; o.holes [[...]], o.r bevel of the front edge
    const q = this.style({ ...o }), id = this.sX & 255, b = Math.min(q.r ?? .012, depth * .45), s = this.uvs, area = p => p.reduce((t, a, i) => { const c = p[(i + 1) % p.length]; return t + a[0] * c[1] - c[0] * a[1]; }, 0);
    const inset = (p, d) => p.map((a, i) => { const e = p[(i + p.length - 1) % p.length], f = p[(i + 1) % p.length], n1 = norm([a[1] - e[1], e[0] - a[0], 0]), n2 = norm([f[1] - a[1], a[0] - f[0], 0]), m = norm(add(n1, n2)), k = d / Math.max(.35, dot(m, n1)); return [a[0] - m[0] * k, a[1] - m[1] * k]; });
    const O = area(shape) > 0 ? shape : shape.slice().reverse(), Hs = (q.holes || []).map(h => area(h) < 0 ? h : h.slice().reverse()), f = q.fit || q.art != null; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of O) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    this.stack.push(this.M); this.M = mmul(this.M, place(q.x || 0, q.y || 0, q.z || 0, q.ry || 0, q.rx || 0, q.rz || 0));
    for (const [z, nz, d] of [[0, 1, b], [-depth, -1, 0]]) { if (nz < 0 && q.back === false) continue; const { pts, tri } = earcut(inset(O, d), Hs.map(h => inset(h, d))); this.grow(pts.length, tri.length); const i0 = this.n; for (const p of pts) this.vert([p[0], p[1], z], [0, 0, nz], f ? (p[0] - x0) / (x1 - x0) : p[0] * s, f ? 1 - (p[1] - y0) / (y1 - y0) : p[1] * s); for (let i = 0; i < tri.length; i += 3) nz > 0 ? this.tri(i0 + tri[i], i0 + tri[i + 1], i0 + tri[i + 2]) : this.tri(i0 + tri[i], i0 + tri[i + 2], i0 + tri[i + 1]); }
    if (f) this.style({ ...q, art: null, fit: false, id, m: q.side || q.m, c: q.sideC || q.c });
    for (const L of [O, ...Hs]) { const I = inset(L, b); let u = 0; for (let i = 0; i < L.length; i++) { const j = (i + 1) % L.length, a = L[i], c = L[j], w = Math.hypot(c[0] - a[0], c[1] - a[1]); if (w < 1e-6) continue; const n = [(c[1] - a[1]) / w, (a[0] - c[0]) / w, 0], nb = norm([n[0], n[1], 1]); this.grow(8, 12);
      if (b > .0005) { const k = this.n; this.vert([a[0], a[1], -b], nb, u * s, 0); this.vert([c[0], c[1], -b], nb, (u + w) * s, 0); this.vert([I[j][0], I[j][1], 0], nb, (u + w) * s, b * s); this.vert([I[i][0], I[i][1], 0], nb, u * s, b * s); this.tri(k, k + 1, k + 2); this.tri(k, k + 2, k + 3); }
      const k = this.n; this.vert([a[0], a[1], -depth], n, u * s, 0); this.vert([c[0], c[1], -depth], n, (u + w) * s, 0); this.vert([c[0], c[1], -b], n, (u + w) * s, depth * s); this.vert([a[0], a[1], -b], n, u * s, depth * s); this.tri(k, k + 1, k + 2); this.tri(k, k + 2, k + 3); u += w; } }
    this.M = this.stack.pop(); return this;
  }
  terrain(x, z, w, d, nu, nv, h, o = {}) { return this.surf(nu, nv, (u, v) => { const X = x + (u - .5) * w, Z = z + (.5 - v) * d; return [X, h(X, Z), Z]; }, o); }
  rock(x, y, z, s, seed = 1, o = {}) { const k = Array.isArray(s) ? s : [s, s * .75, s]; return this.ball(x, y + k[1] * .55, z, k, { m: 'rock', seg: 14, bump: .55, seed, ry: hash(seed) * 360, ...o }); }
  puffs(x, y, z, s, n, seed = 1, o = {}) { const r = rng(seed); for (let i = 0; i < n; i++) { const a = r() * TAU, q = Math.sqrt(r()) * s * .62, k = s * (.38 + r() * .3); this.ball(x + Math.cos(a) * q, y + (r() - .35) * s * (o.flat ?? .55), z + Math.sin(a) * q * (o.deep ?? 1), [k, k * (o.squash ?? .85), k], { m: 'plain', seg: 14, id: 251, ...o, ry: r() * 360 }); } return this; } // round clumps: clouds, bushes, tree tops
}
// materials get their number when a shape first uses them; only used ones are loaded
Mesh.names = []; Mesh.known = null; Mesh.mat = n => { let i = Mesh.names.indexOf(n); if (i < 0) { if (Mesh.known && !Mesh.known.includes(n)) throw new Error('unknown material "' + n + '", there are: ' + Mesh.known.join(' ')); i = Mesh.names.push(n) - 1; } return i; };
if (typeof module !== 'undefined') module.exports = { Mesh, rng, clamp, lerp, TAU, PI };
