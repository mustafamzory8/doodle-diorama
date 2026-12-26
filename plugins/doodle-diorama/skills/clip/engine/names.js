'use strict';
/* All names of the kit, read from the code itself. (make.py starts it with the right program: python make.py names lamp)
   make.py names                      everything there is: people, faces, things, furniture, nature, places
   make.py names lamp door            everything whose name contains a word; for builders their options with the defaults and what they mean
   make.py names place throne         marks, cameras and looks of a place          make.py names CLIPFOLDER/sets.js place   also the places of a clip */
const fs = require('fs'), path = require('path'), a = process.argv.slice(2), own = a.filter(x => x.endsWith('.js')), q = a.filter(x => !x.endsWith('.js'));
const list = ['mesh.js', 'render.js', 'mats.js', 'stage.js', 'doodle.js', 'props.js', 'nature.js', 'special.js', ...fs.readdirSync(__dirname).filter(f => /^sets-.*\.js$/.test(f)).sort()].map(f => path.join(__dirname, f)).filter(f => fs.existsSync(f)).concat(own), src = list.map(f => fs.readFileSync(f, 'utf8'));
class Path2D { } for (const k of ['moveTo', 'lineTo', 'bezierCurveTo', 'quadraticCurveTo', 'closePath', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'addPath']) Path2D.prototype[k] = () => { };
const has = n => `typeof ${n} === 'undefined' ? {} : ${n}`, X = new Function('module', 'window', 'document', 'Path2D', 'performance', src.join('\n;') + `\n;return { SETS, P: ${has('P')}, N: ${has('N')}, CAST: ${has('CAST')}, LOOKS: ${has('LOOKS')}, ARMS: ${has('ARMS')}, THINGS: ${has('THINGS')}, EXTRAS: ${has('EXTRAS')}, HATS: ${has('HATS')}, HAIR: ${has('HAIR')}, BODY: ${has('BODY')}, HEADS: ${has('HEADS')}, RECIPES: ${has('RECIPES')}, X: ${has('X')} };`)({ exports: {} }, {}, {}, Path2D, { now: () => 0 });
const say = {}; for (const s of src) for (const m of s.matchAll(/def\('([a-zA-Z0-9]+)',[^\n]*?=> \{ ?\/\/ ([^\n]*)/g)) say[m[1]] = m[2].trim();
// functions of the second t (moving things): their first values, read from the text of the function
const moving = Object.keys(X.N).concat(Object.keys(X.X).map(k => 'X.' + k)).map(k => { const f = k.startsWith('X.') ? X.X[k.slice(2)] : X.N[k]; if (typeof f !== 'function' || f.options) return null; const t = f.toString(), a = t.slice(0, t.indexOf('=>')).trim().replace(/^\(|\)$/g, ''), q = (t.match(/const q = \{([\s\S]*?),? \.\.\.o \}/) || [])[1]; return { n: k.startsWith('X.') ? k : 'N.' + k, a, q }; }).filter(Boolean);
const B = K => Object.keys(K).filter(k => K[k] && K[k].options), num = v => Array.isArray(v) ? '[' + v.map(x => typeof x === 'number' ? +x.toFixed(2) : x).join(', ') + ']' : v;
const place = n => { const S = X.SETS[n]; console.log(`\n${n}\n  marks  ` + Object.entries(S.marks || {}).map(([k, v]) => k + ' ' + num(v)).join('   ') + `\n  cams   ` + Object.entries(S.cams || {}).map(([k, c]) => `${k} eye ${num(c.eye)} at ${num(c.at)} fov ${c.fov}`).join('\n         ') + `\n  looks  ` + Object.keys(S.looks || {}).join(' ') + (S.parts ? `\n  parts  ` + Object.keys(S.parts).join(' ') : '')); };
// drawn by hand: only names. The third entry is the picture that shows them all
const FLAT = [['PEOPLE (CAST)', X.CAST, 'people'], ['faces (LOOKS)', X.LOOKS, 'faces'], ['arms (ARMS)', X.ARMS, 'arms'], ['in the hand (THINGS)', X.THINGS, 'hand-things'], ['extras', X.EXTRAS, 'extras'], ['hats', X.HATS, 'hats-hair'], ['hair', X.HAIR, 'hats-hair'], ['clothes (BODY)', X.BODY, 'clothes'], ['head shapes', X.HEADS], ['materials', X.RECIPES]];
if (!q.length) {
  for (const [t, K] of FLAT) console.log(`${t}: ${Object.keys(K).join(' ')}\n`);
  console.log(`P. (${B(X.P).length} things people make): ${B(X.P).join(' ')}\n`); console.log(`N. (${B(X.N).length} outdoors): ${B(X.N).join(' ')}\n   moving, functions of the second t: ${Object.keys(X.N).filter(k => typeof X.N[k] === 'function' && !X.N[k].options && !['names', 'on', 'join', 'along', 'land'].includes(k)).join(' ')}\n`); console.log('X. (special pictures): ' + Object.keys(X.X).join(' ') + '\n'); console.log('places: ' + Object.keys(X.SETS).join(' '));
} else if (q[0] === 'place') for (const n of q[1] ? q.slice(1) : Object.keys(X.SETS)) X.SETS[n] ? place(n) : console.log('no place ' + n + ', there are: ' + Object.keys(X.SETS).join(' '));
else { let hit = 0; for (const [t, K, pic] of FLAT) { const L = Object.keys(K).filter(k => q.some(w => k.toLowerCase().includes(w.toLowerCase()))); if (L.length) { hit += L.length; console.log(`${t}: ${L.join(' ')}${pic ? `   (see docs/look/${pic}.jpg)` : ''}`); } }
  for (const [n, K] of [['P', X.P], ['N', X.N]]) for (const k of B(K)) if (q.some(w => k.toLowerCase().includes(w.toLowerCase())) && ++hit) console.log(`${n}.${k}  ${say[k] ? say[k] + '\n    ' : ''}${JSON.stringify(K[k].options).replace(/"/g, '')}`);
for (const f of moving) if (q.some(w => f.n.toLowerCase().includes(w.toLowerCase())) && ++hit) console.log(`${f.n}(${f.a})  moves${f.q ? '\n    {' + f.q.slice(0, 600) + '}' : ''}`);
  if (!hit) console.log('nothing is called like that. All names: make.py names');
}
