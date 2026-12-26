# All names

**Pictures with names** in `docs/look/`: `people.jpg` (70 persons), `faces.jpg`, `arms.jpg`, `hand-things.jpg`, `hats-hair.jpg`, `clothes.jpg`, `extras.jpg`, `props-1.jpg` to `props-7.jpg` (things people make), `nature.jpg`, `places.jpg`, `walls.jpg` (wallpapers, brick, iron). Open the ones you need before you choose.

**Look names up instead of guessing:** `python ENGINE/make.py names` prints every person, face, arm, thing, hat, builder and place. `python ENGINE/make.py names lamp door` prints the options of the builders whose name contains these words. `python ENGINE/make.py names place throne` prints where people can stand and the ready cameras. (`ENGINE` = the folder `engine` of this skill.)

Plain JavaScript, no imports: every file shares one space. Order of loading: mesh, render, mats, stage, doodle, props, nature, special, sets-*, film, then `sets.js` and `film.js` of the clip. Metres, y is up, a grown person is 1.85 high. Angles in degrees.

## 1. The film file (`film.js` in the clip folder)
```js
film({
  title: 'Name', music: { mood: 'sly', marks: [7.2, 31] },      // moods and marks: see Sound
  rest: .75,                                                     // seconds that the last picture stays after the last word (left out: as the voice file ends)
  cast: { hero: { ...CAST.monk, hat: { k: 'straw', c: '#e0b04a' } } },   // or use names of CAST directly
  people: { throne: T => [{ who: 'king', at: SETS.throne.marks.king, pose: act(T, [...]) }] },   // who is always in a place: nobody pops in or out between shots
  env: { sat: 1.1 },                                             // small change for the whole clip, optional
  shots: [ { say: 'He walked', set: 'throne', cam: 'wide', who: (t, d) => [ ... ], sfx: [[.3, 'clink', .5]] }, ... ],
});
```
| Field of a shot | Meaning |
|---|---|
| `say` or `at` | the words where it starts (searched forward from the shot before), or seconds. `lead` starts earlier (0.05) |
| `set` | place |
| `cam` | one camera, a list, a name from the place, or `(t, d) => camera`. Camera: `{ eye, at, fov, roll }`, in lists also `t` (seconds or a word) or `u` (0..1 of the shot; the last one gets `u: 1`) and `ease: 'land'` or `'line'`. `creep` 0.05 = moves on by 5 percent |
| `come` | `'fly'` same place (0.53 s), `'fade'` other place (0.2 s), `'cut'`, `'whip'` fast turn (0.34 s), `'dive'` into the picture (0.4 s), or `{ k, d, via, side, swap }` with your own length `d`. A flight goes around heads by itself (`side: 0` = straight). In its first third the shot before goes on, then people, things and light of the new one take over inside the blur (`swap` = that share, 0.36; the light changes softly, so a flight may lead from day to night). Whip and dive use half of their time from the end of the shot before: make them short (`d: .2`) when its last word matters. `dive` opens the new shot with 2.5 times its fov: for three pictures one sees everything around the new view, so behind a hole there may be nothing but the inside, with walls, floor and ceiling |
| `who` | `(t, d, W) => [{ who, pose, at: [x, y, z], size, flip, id, lean, tint, a, shadow, minor }]`. `a` 0..1 makes a person see-through (ghost, mirror, memory). `minor: true` = may be cut off or covered. The feet stand on `y`. People of the place (`people` above) are added by themselves; `without: ['king']` sends them away for one shot |
| `more` | `(t, d) => ({ movers, sprites, lamps })` things of this shot |
| `o` | object or function, handed to `live(t, o)` of the place |
| `env` | light of this shot, object or function |
| `focus`, `blur` | point or person that is sharp (left out: everybody who is not `minor`; nobody in the picture: what the camera looks at). It never jumps, a change takes a quarter of a second. `blur`: 0 sharp all over, 0.08 to 0.2 normal, 0.3 for a close scene at a table, 0.4 and more only when the background should disappear. Always set it: an own place that says nothing gets 0.4. A camera may carry `focus: metres` |
| `look` | another light of the place, by name: `look: 'night'`. A look is a small `env`, its `o` goes to `live(t, o)` |
| `shake`, `flash`, `lines` | `[[second, strength, length]]`, `[[second, colour, length]]`, `[[second, length, [x, y]]]` |
| `over` | `(ctx, t, d)` flat drawing over the picture, 1080 x 1920 |
| `sfx`, `quiet` | `[[second, name, loudness, pan]]`; no automatic whoosh |
| `cap` | `false` or another height 0..1 |

**A word instead of a second.** Wherever a second is expected, a word that is spoken in the shot can stand: `sfx: [['spoon', 'clink', .5]]`, `cam: [{ ... }, { ..., t: 'hotel' }]`, `shake`, `flash`, `lines`, beats of `act(t, [{ t: 'spoon', face: 'shock' }])`, music marks (`marks: ['You see:n']`, searched in the whole film). `'spoon-.1'` = a tenth of a second earlier, `'spoon+.2'` = a fifth later, `'tower#2'` = the second time it is said in this shot. A music mark is searched after the mark before it. What begins when a run or a fall ends hangs on the word plus the time of the way: `W.at('them') + way / speed`. In your own functions `W.at('spoon')` gives the second: `W` is the last value handed to `who`, `o`, `more`, `env`, `cam` (`(t, d, W)`) and `over` (`(ctx, t, d, W)`). Use words for everything that belongs to a word: the clip is built with the draft voice, and when the real voice comes with other times, all of it moves by itself. `plan` finds words that are not spoken, and beats of `act` that overtake each other, also with a faster or a slower voice: put them in the order in which they are said, and tie the number to a word. `check --voice 1.15` looks at the whole clip as if the voice were slower.

Helpers: `smooth(a, b, x)`, `lerp`, `clamp`, `eio`, `eout`, `land`, `hash(n)`, `vnoise(x, y, z)`, `rng(seed)`, `catmull(points, n)`, `arc(cx, cy, r, from, to, n)`. `place(x, y, z, ry, rx, rz, s)` = where a moving part stands (degrees; `s` a number or [x, y, z]).

## 2. A place (`sets.js` in the clip folder, or ready ones)
```js
SETS.cellar = {
  env: { key: '#ffd9a0', keyPower: 1.6, keyDir: [-.5, .8, .6], ambTop: '#7f7ac0', ambBottom: '#4d3350', ... },
  build(m, art) { m.floor(0, 0, 8, 8, { m: 'slabs', c: '#8f87a0', uv: 2.4 }); P.table(m, 0, 0, 0); },   // stands still
  parts: { ball(m, art) { m.ball(0, 0, 0, .2, { m: 'gold', c: '#e0a02c', metal: 1 }); } },                      // moves
  live: (t, o) => ({ movers: [{ g: 'ball', copies: [{ m: place(0, 1 + (o.up || 0), 0) }] }], sprites: [...] }),      // o = what the shot hands over, {} when it gives none
  lamps: [{ p: [0, 2, 0], c: '#ffb45c', power: 1, range: 7, flicker: .3 }],
  marks: { hero: [0, 0, 1] }, cams: { wide: { eye: [0, 1.4, 5], at: [0, 1.2, 0], fov: 42 } },
};
```
Change a ready place: `SETS.tomb = { ...SETS.throne, env: { ...SETS.throne.env, key: '#7f9cff' }, build(m, art) { SETS.throne.build.call(this, m, art); /* more things */ } }` (with `call(this`, so that the lamps belong to the new place). Lamps that are built inside a `part` do not shine by themselves: give them in `live` as `lamps: [...]`.

### Shapes of a Mesh `m` (stand on their y; `ry rx rz` turn them)
`box(x, y, z, w, h, d, o)` with bevel `r`; `cyl(x, y, z, r, h, o)` with `top` radius; `cone`; `ball(x, y, z, r or [rx, ry, rz], o)` centre, `bump` and `seed` make it lumpy; `lathe(x, y, z, [[radius, height], ...], o)` turned shapes; `torus(x, y, z, R, r, o)` a ring that stands upright (lying on a table: `rx: 90`); `tube(points, r or t => r, o)` with `smooth: 8`; `extrude([[x, y], ...], depth, o)` with `x y z`, `holes`, `r`: the front lies at z, the body goes BACK to z - depth, so writing belongs a little before z (lying flat: `rx: -90`, then y is its upper side); `surf(nu, nv, (u, v) => [x, y, z], o)`; `terrain(x, z, w, d, nu, nv, (x, z) => height, o)`; `quad(a, b, c, d, o)`; `card(x, y, z, w, h, o)` upright picture; `floor(x, z, w, d, o)`; `rock(x, y, z, size, seed, o)`; `puffs(x, y, z, size, number, seed, o)`; `at(x, y, z, ry, rx, rz, size, m => { ... })` moves a group; `with(o, m => { ... })` common options.

Options: `m` material, `c` colour, `uv` size of the texture in metres, `e` glow 0..8, `rough` 0..2, `metal` 0..1, `ink` 0..1, `art` picture number, `sway` 0..1 wind, `id`, `flags: FL.cut | FL.unlit | FL.water | FL.noshadow | FL.noink | FL.glassy` (glassy = thin clear glass, one sees what is behind it, `e` makes it milky).

**Real sizes.** One tile of a material is `uv` metres wide. At `uv: 1` one piece is: brick 25 x 8 cm, stone 33 x 17, blocks 50 x 25, slabs 50, floor and check 25, cobble 20, gravel 11, roof tiles 14, scales 12, wood planks 20 wide, tufted 25, ceiling 50, leather grain 4 cm. So cobbles want `uv: 1.1`, not 3; a desk pad of leather `uv: .14`; a castle wall `uv: 1.8`. Too large a pattern is the fastest way to a toy look.

Materials: plain, plaster, stone, slabs, brick, blocks, wood (planks along the second texture direction), board, cloth, damask stripes lozenge sprigs (four wallpapers, `docs/look/walls.jpg`), tufted, metal, gold, scales, tiles, floor, check, grass, dirt, gravel, cobble, rock, cliff, sand, snow, bark, leaves, paper, carpet, asphalt, ceiling, leather. All are grey-white: give a colour. A new one: add a recipe in `engine/mats.js` (height, shade, roughness for u and v); the next `look` or `snap.py` paints it by itself. An update of the kit overwrites this file, so keep a copy of the recipe in the clip folder. **Every room of a clip has another wall**: the same pattern in another colour looks like the same room. Wallpaper, `board`, `brick`, `blocks`, `tiles`, plain `plaster`, panels.

Pictures: `const n = art('sign', (x, w, h) => { ... })` draws 1024 x 1024 with Canvas 2D, then `{ art: n }` on a quad, card, extrude or surf. See-through edges need `flags: FL.cut`. Shown exactly as drawn: `FL.unlit`.

### Light, sky, air (`env`)
| | |
|---|---|
| Key light | `key` colour, `keyPower` 1.2 to 2.6, `keyDir` direction to the light, `shadowSize` metres around the view (small = sharper), `softness` 0.5 to 3, `shadowAt` |
| Fill | `ambTop`, `ambBottom`, `ambPower` 0.4 to 0.9, `rim`, `rimPower`, `ao` 1.5, `aoRadius` |
| Air | `fog`, `fogDensity` 0.002 to 0.03, `fogStart`, `fogHeight`, `fogSun`; `air: { shafts: 0.006 to 0.05, reach, lamps: 0.2 to 1, focus }`. `air.lamps` is the haze of every lamp of the place, also of one with `glow: 0`: when a lamp hangs before a face or a sign, `air: { lamps: 0 }` |
| Sky | `sky: { top, mid, hor, sun, sunDir, sunSize, sunPower, rays: 0..1, stars: 0..1, clouds: 0..1, cloud, cloudScale, horizon, glow }` |
| Drawing | `ink` 1.5 painted, 3 comic, `inkColor`, `edge` light line beside the ink 0.5, `bumps` 1, `cel` 0.65 (1 = hard comic light), `wind` |
| Picture | `exposure`, `bloom` 0.2, `bloomFrom`, `sat` 1.12, `contrast` 0.16, `lift` colour of the darkest parts, `gain`, `vignette` 0.38, `focus: { z, clear, blur }`, `samples` 4 |
| People | `figTint` (night `#c9d0ff`, sunset `#ffe3cf`), `figShade`, `figSide`, `figLift` 0..1 softer lines in haze, `figLight`, `figRim` |

### Sprites
`{ k, p: [x, y, z], s: size or [w, h], c, a, power, turn, seed }`: `glow`, `flame`, `smoke`, `dust` (also sparks), `ring` with `width`, `cone` light beam with `width` of its top, `streak` with `dir`, `art` with `art` number. `p` is the middle and `s` is HALF the size, `turn` in degrees against the clock, `power` above 1 glows, `a` 0..1. Pictures fade in the fog like everything else. Lamps: `{ p, c, power, range, flicker, dir, cone }`, the sixteen that matter most for the view count.

## 3. People
A person is a name of `CAST` (`'king'`) or a description. Everything is in centimetres around the feet, y points down, a grown person is 185 high without a hat. Pictures of all names: `docs/look/people.jpg faces.jpg arms.jpg hats-hair.jpg clothes.jpg`. Every option with a short meaning stands in the first lines of `engine/doodle.js` (`head -60 engine/doodle.js | cut -c1-900`): read them before the first clip. `make.py FOLDER plan` finds wrong names of people, faces, arms, legs, cameras, looks and prints the right ones.

```js
cast: {
  captain: { name: 'captain', head: 'wide', hat: { k: 'officer', c: '#2c4488', c2: '#c22f3a' }, moustache: { k: 'walrus', c: '#dcd8e4' }, body: { k: 'captain', c: '#2c4488' }, shoes: '#241c28' },
  oldKing: dress('king', { glasses: 'half', beard: { k: 'long', c: '#e8e4f0' } }),       // changed copy of a ready person
}
```
- Head: egg round wide long pear square chin. **Everybody in a clip has another head, hat or hair and another colour**, so that they are known from behind and as dots. This holds for extras too: a ready person plays one part in a clip. `{ ...CAST.granny, name: 'buyer' }` is the same woman for the viewer; a second part needs another hat or hair and other clothes.
- The same person in two costumes keeps head, moustache and hair. That is how the viewer knows him.
- Pose: `{ face, look: [x, y], turn: -1..1 (2 = from behind), back, mouth, tint, lean, bob, air, spin, squash, legs, phase, seat, armL, armR, extra }`. Left and right are sides of the PICTURE.
- Arms: a name (`'point'`), `{ k: 'hold', hold: 'coin', a: 20 }` or `{ to: [x, y], bend: 8, hold: ... }`. `'help'` = comes to the thing in the other hand.
- Use `turn: -1`, not `flip`, to look the other way: `flip` mirrors writing.
- Light from the other side: `env: { figLight: -1 }`; coloured edge near a torch or the moon: `env: { figRim: '#ffb45c' }`.

### Acting
```js
pose: act(t, [
  { t: 0, face: 'sly', look: [.6, 0], armR: 'point' },
  { t: .8, face: 'shock', armL: 'cheeks', armR: 'cheeks', extra: ['shock'] },
], { seed: 3 })
```
Somebody says what the narrator says: `who: (t, d, W) => [{ who: 'king', pose: act(t, [...], { words: W, seed: 3 }) }]`. `W` are the spoken words in the time of the shot. A beat with `talk: false` keeps the mouth quiet.

`act` swings arms and body over in 3 to 5 pictures and a little too far, shuts the eyes for 1 or 2 pictures between two looks, blinks, breathes. Give everybody another `seed`. `walk(t, speed, dir)`, `run(t, speed, dir)`, `march(t, speed)` (towards the lens) give moving legs: the person must travel `walk.pace * speed` metres a second (`run.pace`, `march.pace`) or the feet slide. `laugh(t)`. `both(a, b)` lays poses on top of each other: `both(act(...), march(t))`.

### Things of your own
```js
CAST.coat = { name: 'coat', box: [-70, -214, 74, 8], draw(x, pose, t) { const { ink, shape } = PEN; ink(x, shape([[-17, -133, 1], [17, -133, 1], [31, -50], [-31, -50]]), '#2c4488'); } };   // stands, flies, is seen like a person: { who: 'coat', at, pose, lean, a }
THINGS.pardon = { b: [-24, -32, 24, 32], d(x, o) { ... } };                 // is held in a hand, 0,0 = the hand
HATS.spike = { top: 28, side: 12, d(h, o) { HATS.bowler.d(h, { c: '#302e40' }); ... } };      BODY.tunic = { c: ['#2c4488', '#c22f3a', '#ecb53a'], d(b) { b.creases(); b.zone(-1.2, -.73, b.c2); b.buttons(0, [-.6, -.4], b.c3); b.belt(-.2, '#2a2333'); } };
```
- `lean` turns around the feet. A thing that tumbles through the air wants `pose: { spin: degrees }`: it turns around its middle (or `pivot: [x, y]` in cm).
- What a hand holds has the hand at 0,0, and the black dot of the hand is painted on top of it. So 0,0 lies on the rim, the handle or the lower corner of your thing, never in its opening, its writing or its face: a hat held out with the dot in the middle is an eye.
- What a hand puts down exists twice, flat in `THINGS` and as a body in the place: the same outline, colour and length in centimetres, and they change places in the picture in which the hand still covers the handle. A ready pair: `hold: 'spoon'` and `P.spoon`. Never take a similar thing from the catalogue for one of the two.
- A paper that lies on a table all the time is a part of the place (`P.lay`, `m.box`), not a figure of `who`. A figure can lie too: `{ who: 'note', at, right: [1, 0, 0], up: [0, 0, -1] }`.
- Money, uniforms and calendars belong to the country and the year of the story: `hold: { k: 'cash', text: 'F', c: '#c9a8d8' }` for francs.
- Seen from above (camera steeper than 53 degrees) arms and flat things lie level on the table at the height `at[1]`, also when the camera is tilted; people turn to the lens.
- Sheets and newspapers: draw them shifted so that a lower corner lies on the hand, or give the thing `g2: [42, 26]` (cm from the middle to the hands) and use `armR: { k: 'read', hold: 'paper' }, armL: 'help'`: both hands hold it. `flat: 1` keeps writing readable.
- An empty coat, hat or helmet on a black stand looks like a person with a black face. Show the bare pole and a gap of air.

`PEN`: `ink(x, path, colour, width)` filled shape with the outline of the people, `shape(points)` smooth closed path (third number 1 = corner), `edgy(points)`, `oval(x, y, a, b)`, `block(x, y, w, h, r)`, `pen(x, points, width, colour)`, `brush`, `strap`, `gleam` light line, `ball`, `starAt`, `clumps`, `dk` and `lt` darker and lighter colour. Words in capital letters, at least 9 cm high, at most two words.

### Crowds
Inside `build(m, art)`: `people(m, art, crowd({ n: 60, x: [-9, 9], z: [-19, -4], who: ['peasant', 'farmer'], seed: 2 }), { name: 'left' })`: any number of people for almost no time. They stand still and only sway, so keep them in the back. In front of the lens at most 16 different persons and flat things count at once (equal person, pose and `t` share one picture); more than that are left out, the farthest first.

## 4. Sounds
`sfx: [[second, name, loudness, pan]]`. All 140 with meaning and length: `python ENGINE/sound.py list`. Listen to one: `python ENGINE/sound.py one coins coins.wav`.
movement whoosh swish arrow whip · small pop click tick clock tap knock · blows thud punch slap bonk boom impact explosion cannon crash glass · metal bell bigbell gong coin coins clink sword swords chain anvil clang · house creak squeak door_open door_close lock stone_slide hammer saw dig zip cash · steps steps_stone steps_wood steps_grass steps_snow run horse cart train train_whistle car_pass engine rocket horn siren · nature wind rain thunder storm waves splash drip bubbles fire torch fuse steam · animals crickets birds owl wolf gull dog cat cow sheep pig rooster bee · people laugh chuckle cheer gasp ooh boo murmur applause snore gulp bite kiss · office keyboard typewriter buzz beep ring message paper page pen stamp camera printer slot robot static sonar · magic magic shine power_up electric zap teleporter · cartoon boing slide_up slide_down springs heartbeat snap · stings drum_roll cymbal rimshot cymbal_swell trombone tada riser reverse record_stop wrong right alarm · places (6 s, quietly under a scene, .1 to .2) amb_hall amb_office amb_street amb_forest amb_sea amb_night amb_crowd amb_machine

Music: `music: { mood: 'sly', marks: [7.2, '31r'] }`. Moods sly wonder tense funny sad epic calm. At every mark the music changes: a plain number lets the composer choose, `31r` = half a bar of rest just before it (for the punch line), `31u` = up, `31n` = new part. Marks need 1.2 s to each other, to the start and to the end.

## 5. Things for places
`P.name(m, x, y, z, { options })` = things people make (179), `N.name(...)` = outdoors (77). First the mesh, then the point where it stands (hanging things: the lower edge), the front looks to +z. All look good without options and all know `ry rx rz` (degrees), `s` (size), `seed` (copies differ), `c c2 c3` (colours).

```js
build(m, art) {
  P.floor(m, 0, 0, 0, { w: 7, d: 8, kind: 'planks', c: '#a8683c' });
  P.wall(m, 0, 0, -3, { w: 7, h: 3, m: 'plaster', c: '#c79a62', holes: [{ x: 1.5, y: 1, w: 1.1, h: 1.3, window: { kind: 'cross', view: 'garden' } }, { x: -2, w: 1, h: 2.2, door: { kind: 'panel', open: 30 } }] });
  P.hanglamp(m, 0, 2.1, -1, { kind: 'cone', c: '#1f6f5a', power: 1 });
  this.L = P.lights(m);                                            // last line: every lamp, candle, fire, screen and window remembers where it shines
},
live(t, o) { return P.shine(this.L, t, { on: o.on, dust: { n: 80, box: [-3, .2, -3, 3, 2.8, 2] } }); },      // light with flicker, glow, dust in the air
```
- Two looks: painted (nothing to do, `env: { ...P.PAINTED, ... }`) or comic (first line `P.look(m, 'comic')`, `env: { ...P.COMIC, ... }`).
- Own light: `P.light(m, [x, y, z], { c, power, range, flicker, glow, dir, cone, beam })`.
- Own picture once for many shapes: `const n = P.pic('key', 256, 256, (x, w, h) => ...)`, then `P.paint(m, n, o => m.quad(a, b, c, d, { ...o }))`. Writing: `P.sign(m, x, y, z, { text: 'TOWN HALL', w: 3, h: .5 })`.
- Real glass: `m.lathe(..., P.clear('#e6f6fb', { e: .1 }))` for jars and bottles (`e` = milky), `P.gleam(m, [[x, y], ...], z)` slanting stripes of light on a pane, `P.door { kind: 'glass', glass: 'clear' }`, `P.window { open: 'glass' }`.
- What is seen through a window: `P.view(m, x, y, z, w, h, 'city' | 'dusk' | 'day' | 'garden' | 'sea')`. Soft padding: `P.quilt`. Office: `P.workplace`, `P.divider`, `P.filing`, `P.note`, `P.ticketbox`. A whole house front: `P.facade`.
- Table things have real size and look small beside the big heads: `s: 1.4`, or `P.look(m, 'painted', { small: 1.4 })` for all of them.
- Moulding and frames: `P.trim(m, line, profile, { closed: true })`, beams `P.bar(m, a, b, w, h, o)`, rods `P.rod(m, a, b, r, o)`. Iron lattice from point a to b for cranes, bridges, masts: `P.truss(m, [0, 0, 0], [0, 6, 0], .5, { c })`. The tower of Paris, as a giant or as a model for a table: `P.eiffel`.
- Land: `const G = N.land([[x, z, rx, rz, height], ...])` gives the height at every point, then `N.ground(m, 0, 0, 0, { ground: G })`, `N.path`, `N.grass`, `N.flowers` with the same `ground`, and `N.on(m, G, [[x, z], ...], (x, y, z, i) => N.tree(m, x, y, z))`.
- Moving nature is a function of the second: `N.sea(t, o) N.clouds(t, o) N.birds(t, o) N.rain(t, o) N.snow(t, o) N.fire(t, o) N.smoke(t, o) N.lightning(t, o) N.explosion(u, o)` (u = 0..1). Several together: `live(t, o) { return N.join(P.shine(this.L, t), N.birds(t, { at: [0, 9, -20] }), { movers: [...] }); }`. In a film they also work in `more`.

- Looking back (camera towards +z): there the right side of the picture is -x, and things show their back. Build what stands there inside `m.at(x, 0, z, 180, 0, 0, 1, () => { ... })`: inside it front and right are correct again.
- A comet for any sky: `N.comet(t, { at, dir, len, s, c })`.

**What a place needs** (else it looks empty): something large at the edge near the lens, the stage in the middle, a readable background; one colour idea; 15 to 35 ready things of 11 to 15 kinds, each with a reason, as in the rooms and squares of the examples; warm lamp light against cool shade; dust, smoke, a flag or leaves that move; marks for at least three people and four cameras. Limit: about 240,000 corners for each place, and less than 3 seconds to build.

## 6. Ready places
| Place | Idea | Looks |
|---|---|---|
| `throne` | hall with pointed vaults, crimson and gold throne before teal cloth, sun beams; nearly at the limit, add little | night quiet |
| `office` | complaints office after hours, blue air, warm lamp pools, comic look | day dusk night |
| `shop` | corner shop, teal walls, full lit shelves, the street outside | morning closed street |
| `sunset` | hill with a mill, orange pink sky, purple ground | dawn dusk |
| `night` | moonlit meadow, village with orange windows | dawn storm |
| `road` | country road at noon, big tree, car | evening night storm |
| `sea` | sailing ship in a storm | calm night |
| `slice` | the ground cut open, houses on top, a room under the earth, a crack that glows | night |
| `head` | inside a head: control desk behind two round eye windows that can blink | panic asleep |

**See them:** `docs/look/places.jpg`, or every camera of one with people on the marks: `python ENGINE/snap.py OUT.jpg --place road --look evening`. Marks and cameras as numbers: `python ENGINE/make.py names place road`, of your own places: `python ENGINE/make.py names FOLDER/sets.js place NAME`. The king sits with `at: marks.throne, pose: { legs: 'sit', seat: 62 }`; the office has chairs for colleagues at `marks.desk1` to `desk3` (`seat: 50`) and `o: { view: 'dusk' | 'day' | 'city' }`; the outside cameras of the shop (`street across road`) bring their own light. A change of light: `look: 'night'` in the shot. 

Free floor, for own things in ready places (metres): `throne` nave x -2.2 to 2.2, z -3 to 7, steps begin at z -3.2, dais y 0.684 around z -4.7, windows at x -5. `office` room x -4.2 to 4.2, z -4.5 to 4.5, front of the desk z -1.27, floor before it z -1 to 3. `shop` room x -3.8 to 3.8, z -4 to 4, counter z -1.9, front window x -2.75 to 0.25 at z 4, door x 1.95, floor x -2.4 to 1.2, z -1 to 3.2, pavement outside z 4.4 to 7. `head` floor radius 2, desk z -1.2, eyes at y 1.6. `slice` surface y 0.04, z -0.3 to -4, front of the cut z 0. Outdoors the ground is not flat: take the height from `marks`, or `y` of the nearest mark.

Everything that only one place needs (painting functions, lists) belongs inside its `SETS.name = { ... }`: what stands outside counts for every shot, and a new cloud colour renders all of them again.

Take a ready place for at most half of the shots of a clip: own places make a clip its own. Four own places built from these parts: `example/the-coat/sets.js`. Ready places changed (a stand in the shop, a comet in the night sky): `example/comet-pills/sets.js`.

## 7. Small tests without a film
Before a new place or person goes into the film, look at it alone. A file with test scenes, for example `FOLDER/try.js`:
```js
SCENES.cellar_wide = { set: 'cellar', cam: 'wide', o: { lamp: 1 }, env: {}, t: .5, figs: [{ who: 'king', at: [0, 0, 0], pose: { face: 'smug' } }] };     // a rendered picture
SHEETS.people = { w: 1200, h: 500, draw(x) { ['hero', 'villain'].forEach((k, i) => { x.save(); x.translate(200 + i * 300, 440); x.scale(2, 2); drawFigure(x, CAST[k], { face: 'sly' }, 0); x.restore(); }); } };      // a flat drawing
```
**What would a stranger call it?** Everything that was drawn only for this story comes alone on one sheet, without its writing, 120 pixels high and from the angle of its shot. Write beside each thing the word a stranger would say, and draw it again if that is not the word of the script: yellow soup in a white spoon is a fried egg, a purse held upside down is a road sign, a top hat from above is a cake.

**Where is it in the picture?** `python ENGINE/make.py FOLDER where 12.3,s5` prints faces, hands and held things, 0..1 across and down, in a second and without the browser; `where 12.3 cup=.3,.8,1` adds a point of the place. Fit people into the narrow frame with it, then look at the picture.

`who` is a name of `CAST`, also of your own people and flat things. `python ENGINE/snap.py OUT.jpg FOLDER/sets.js FOLDER/try.js [--only cellar_wide] [--scale .5] [--n 4] [--cols 4]`
