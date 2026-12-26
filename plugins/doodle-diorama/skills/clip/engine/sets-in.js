'use strict';
/* Doodle Diorama: three complete places inside houses, made with P (props.js). Load it after props.js.
   throne  a hall of three naves with pointed vaults: gold and crimson before deep teal cloth, grey violet stone, sun beams from tall windows on the left, fire bowls, a round window
   office  an open office in the evening: blue air, city lights behind the windows, warm pools under the lamps, thick lines
   shop    a corner shop: teal walls, yellow lamps, full lit shelves, a counter, dusk in the street outside
   Each has marks (places to stand), cams and looks (other light: env: SETS.throne.looks.night in a shot). live(t, o) knows: o.on (0..1 all lamps), o.dust (0 = none).
   Without focus in a shot all its people are sharp; the cameras that look over a shoulder carry their own focus. A shot takes a light with look: 'night'.
   throne  cams wide talk medium face sit close (the scribe) low over side windows. looks night quiet. The king sits: at: marks.throne, pose: { legs: 'sit', seat: 62 }
   office  cams wide medium close desk low over (the board DAYS WITHOUT COMPLAINTS) top windows waiting door. looks day dusk night. o.view: what is seen through the windows: 'dusk' (default) 'day' 'city'. Colleagues sit: at: marks.desk1 desk2 desk3, on the chairs of the waiting row: [3.62, 0, -1.82], pose: { legs: 'sit', seat: 50 or 46 }
   shop    cams wide medium close low over corner front, and outside street across road (these three with env: SETS.shop.looks.street). looks morning closed street */
{
  // ---------- the throne hall. Nave along z, throne at the back (-z), door at z = 7.5. The floor of the throne lies at y = .68 ----------
  const TEAL = '#1d7f8e', CRIM = '#84182a', GOLD = '#d99a2b', STONE = '#83799a', LIGHT = '#978db0', BAY = [-5.1, -1.5, 2.1, 5.7], ROW = [-3.3, .3, 3.9];
  SETS.throne = {
    env: { ...P.PAINTED, key: '#ffd9a0', keyPower: 4.6, keyDir: [-.8, .58, -.1], ambTop: '#8c88cc', ambBottom: '#57406a', ambPower: .68, fog: '#75668f', fogDensity: .011, fogStart: 5, air: { shafts: .028, reach: 18, lamps: .08, focus: 2 }, shadowSize: 20, shadowAt: [0, 2, -1.2], shadowDepth: 50, softness: .7, focus: { blur: .16, clear: 2.8 }, sky: { top: '#7fb0e8', mid: '#bcd8f4', hor: '#fdf2d8' }, figTint: '#fffaf0', figShade: '#ded2ea' },
    looks: {
      night: { key: '#8aa8ff', keyPower: 3.2, ambTop: '#3d54e0', ambBottom: '#2b2676', ambPower: .66, fog: '#27349e', fogDensity: .015, air: { shafts: .03, lamps: .1 }, sky: { top: '#18206a', mid: '#2f3f9a', hor: '#6a7ad0' }, figTint: '#e6e4ff', figShade: '#9fa2ea', o: { on: .7 } }, // moonlight falls in, fires stay warm
      quiet: { keyPower: .5, ambTop: '#6a62b0', ambBottom: '#3a2850', ambPower: .34, vignette: .55, air: { shafts: .004, lamps: .1 }, figTint: '#fbf0e4', figShade: '#c4b4d4' }, // only fire and candles
    },
    build(m) {
      const A = 5.25, N = 2.55;
      P.floor(m, 0, 0, .3, { w: 10.6, d: 14.6, c: '#7d7492', uv: 2.1 });
      // outer walls: tall windows on the left, blind arches on the right, throne wall, entrance
      P.wall(m, -A, 0, .3, { ry: 90, w: 14.6, h: 7.6, d: .4, c: STONE, c2: LIGHT, uv: 2, top: 0, holes: BAY.map(z => ({ x: .3 - z, y: 1.7, w: 1.15, h: 4.3, top: 'gothic', window: { kind: 'lead', glass: ['#ffe0a0', '#dceaff'], e: 1.1, deep: .22, glow: 1.6 } })) });
      P.wall(m, A, 0, .3, { ry: -90, w: 14.6, h: 7.6, d: .4, c: STONE, c2: LIGHT, uv: 2, top: 0 });
      P.wall(m, 0, 0, -6.9, { w: 10.6, h: 7.6, d: .4, c: STONE, c2: LIGHT, uv: 2, top: 0, base: 0, holes: [-3.9, 3.9].map(x => ({ x, y: 1.9, w: .8, h: 3.4, top: 'gothic', window: { kind: 'stained', stain: x < 0 ? 'sun' : 'green', sign: x < 0 ? 'bird' : 'moon', e: .9, glow: .9 } })) });
      P.wall(m, 0, 0, 7.6, { ry: 180, w: 10.6, h: 7.6, d: .4, c: STONE, c2: LIGHT, uv: 2, top: 0, holes: [{ x: 0, w: 2.2, h: 3.4, top: 'round', door: { kind: 'castle', double: true, open: 0, c: '#6b3f22' } }] });
      P.rose(m, 0, 5.02, -6.74, { r: .74, sign: 'sun', glass: 'blue', glow: 2, e: 1.25 }); P.rose(m, 0, 4.5, 7.44, { ry: 180, r: .8, sign: 'star', glass: 'gold', glow: 1.4 });
      // columns, vaults, one great arch before the throne
      for (const z of ROW) for (const x of [-N, N]) P.column(m, x, 0, z, { h: 4.3, r: .3, c: LIGHT, kind: z === -3.3 ? 'twist' : 'round', ring: z === -3.3 ? GOLD : null });
      for (const x of [-N, N]) P.column(m, x, 0, -6.75, { h: 4.3, r: .2, c: LIGHT, kind: 'bundle' });
      for (const z of BAY) { P.vault(m, 0, 4.3, z, { w: 2 * N, d: 3.6, h: 3, top: 'gothic', c: '#5f577c', c2: LIGHT }); for (const S of [-1, 1]) P.vault(m, S * 3.9, 4.3, z, { w: 2.7, d: 3.6, h: 2.9, top: 'gothic', c: '#575072', c2: LIGHT, boss: false, fine: false }); }
      // steps, throne, cloth
      m.box(0, 0, -5.72, 5, .68, 2.44, { m: 'stone', c: '#7a7094', uv: 1.6, r: 0 }); m.floor(0, -5.72, 5, 2.4, { y: .684, m: 'slabs', c: '#8a80a0', uv: 1.5 });
      P.stairs(m, 0, 0, -3.06, { w: 3.7, n: 4, rise: .17, run: .36, c: '#8a80a0', carpet: 'red', cw: 1.7 }); P.carpet(m, 0, 0, 2.02, { w: 1.7, d: 10.1, kind: 'runner', c: 'red', fringe: null }); P.carpet(m, 0, .684, -5.06, { w: 1.7, d: 1.15, kind: 'runner', c: 'red', fringe: null });
      P.canopy(m, 0, .68, -6.78, { w: 3.5, h: 4.05, c: TEAL, back: '#1c6c7c', trim: GOLD, d: .62, tie: 1.5 }); P.throne(m, 0, .684, -5.72, { kind: 'sun', w: 1.5, h: 3.05, c: CRIM, sign: 'sun' });
      for (const S of [-1, 1]) { P.statue(m, S * 2.12, 0, -2.62, { kind: 'lion', h: .95, plinth: .6, c: '#a49ab2', ry: -S * 14 }); P.firebowl(m, S * 1.95, .684, -4.95, { r: .3, h: .95, power: .5, range: 5 }); P.banner(m, S * 2.55, 1.55, -2.93, { w: .62, h: 2.3, c: S < 0 ? CRIM : '#23305f', c2: S < 0 ? '#23305f' : CRIM, sign: S < 0 ? 'sun' : 'moon' }); }
      m.at(1.24, .684, -5.25, -20, 0, 0, 1, () => { P.stool(m, 0, 0, 0, { kind: 'box', h: .5, r: .27, c2: TEAL }); P.crown(m, 0, .51, 0, { r: .23 }); }); m.at(-1.2, .684, -5.3, 16, 0, 0, 1, () => { P.table(m, 0, 0, 0, { kind: 'round', d: .56, h: .62, c: '#6b3f22' }); P.cup(m, -.15, .625, .1, { kind: 'goblet', s: 1.3 }); P.plate(m, .08, .625, -.05, { food: 'fruit', r: .13, s: 1.3 }); });
      P.chandelier(m, 0, 5.42, -1.9, { r: .86, n: 10, chain: 1.76, power: .85, range: 8 }); // hangs above the round window, seen from the door
      // left aisle: the scribe and his papers. right aisle: arms and gifts
      m.at(-1.62, 0, 1.35, 62, 0, 0, 1, () => { P.desk(m, 0, 0, 0, { kind: 'old', w: 1.35, d: .72, c: '#6b3f22', pad: '#5a1a28' }); P.map(m, .12, .765, .04, { flat: true, w: .72, h: .5 }); P.quill(m, .3, .76, .24); P.candle(m, .5, .76, -.2, { stick: 'stick', sh: .2, h: .16, power: .16, glow: .5 }); P.book(m, -.4, .765, .17, { n: 3, seed: 4 }); P.scroll(m, .02, .77, -.24, { open: false, l: .3, ry: 80 }); P.chair(m, 0, 0, -.74, { kind: 'wood' }); });
      m.at(1.72, 0, -1.55, -28, 0, 0, 1, () => { P.chest(m, 0, 0, 0, { w: .9 }); P.coins(m, .28, 0, .42, { r: .15, n: 22, h: .05 }); P.sack(m, .72, 0, .06, { open: 'coins', h: .5, r: .2 }); P.shield(m, -.5, 0, .3, { r: .24, rx: -24, ry: 20, sign: 'tower', c: '#23305f' }); });
      for (const [x, z, a, w] of [[-2.0, .34, 58, 'spear'], [2.0, .34, -58, 'sword'], [-1.98, 3.9, 58, 'spear'], [1.98, 3.9, -58, 'spear']]) P.armour(m, x * 1.02, 0, z, { ry: a, weapon: w, shield: x > 0, plume: x < 0 ? '#b02a34' : '#2a5ab0' });
      for (const z of [.3, 3.9]) for (const S of [-1, 1]) P.torch(m, S * 2.24, 2.55, z, { ry: -S * 90, power: .4, range: 4 });
      P.bookcase(m, -4.98, 0, -3.3, { ry: 90, w: 1.5, h: 2.6 }); P.telescope(m, -4.3, 0, -5.4, { ry: 130 }); P.globe(m, -3.5, 0, -6.2, { big: true, h: 1.05 }); P.ladder(m, -4.75, 0, .3, { ry: 90, h: 3, lean: 9 }); P.bucket(m, -4.2, 0, .75, { kind: 'wood' }); P.bench(m, -4.6, 0, 3.9, { ry: 90 });
      P.rack(m, 4.95, 0, -1.5, { ry: -90 }); P.frame(m, 5.02, 2.3, 2.1, { ry: -90, w: 1.4, h: 1.8, kind: 'castle', wide: .14 }); P.frame(m, 5.02, 2.5, -5.1, { ry: -90, w: 1, h: 1.35, kind: 'portrait', wide: .12, seed: 3 }); P.barrel(m, 4.7, 0, 3.6); P.barrel(m, 4.6, 0, 4.4, { open: 'apples' }); P.crate(m, 4.6, 0, 5.3, { ry: 12, mark: 'sun' }); P.sack(m, 3.95, 0, 4.9, { mark: 'cup' }); P.candelabra(m, 3.5, 0, -5.9, { h: 1.7, power: .8 }); P.bigclock(m, 4.92, 0, .3, { ry: -90 }); P.vase(m, 4.6, .0, -4.4, { h: .8, flowers: false, c: '#2f6f8a' });
      this.L = P.lights(m);
    },
    live(t, o = {}) { return P.shine(this.L || SETS.throne.L, t, { on: o.on, dust: o.dust === 0 ? null : { n: 110, box: [-2.6, .2, -5, 2.6, 4.2, 5], size: .008, a: .55, c: '#ffe4b0' } }); },
    marks: { king: [0, .684, -4.75], throne: [0, .83, -5.08], hero: [-.35, .02, .4], second: [.75, .02, -.2], guardL: [-1.5, .02, -1.9], guardR: [1.5, .02, -1.9], door: [0, .02, 5.8], scribe: [-2.35, 0, 1.05] },
    cams: {
      wide: { eye: [.25, 1.5, 6.6], at: [.07, 2.14, -1.7], fov: 51 },
      talk: { eye: [.35, 1.42, 4.3], at: [.27, 1.62, -.9], fov: 48 },
      medium: { eye: [.35, 1.75, -.6], at: [-.02, 1.95, -4.75], fov: 46 },
      face: { eye: [.32, 2.0, -2.5], at: [0, 2.12, -4.75], fov: 42 },
      sit: { eye: [.2, 1.72, -2.1], at: [0, 1.9, -5.08], fov: 46 }, // for the king on mark throne
      close: { eye: [-.55, 1.52, 2.85], at: [-1.9, 1, 1.1], fov: 49, focus: 2.3 },
      low: { eye: [.62, .42, -.45], at: [.08, 1.72, -4.75], fov: 50 },
      over: { eye: [.76, 2.42, -5.82], at: [-.26, 1.66, .8], fov: 49, focus: 6.4 }, // focus: the ones in front of the king are sharp, not his back
      side: { eye: [1.72, 1.62, -2.45], at: [0, 1.92, -4.75], fov: 48 },
      windows: { eye: [3.3, 1.35, 1.9], at: [-.7, 2.18, .1], fov: 54 },
    },
  };

  // ---------- the complaints office, after hours. Back wall z = -4.5, windows on the left (x = -4.2), waiting chairs on the right, entrance z = 4.5. The clerk's desk is at -.55, -1.7 ----------
  const WALL = '#dbe4fa', LOW = '#8ea6ec', CORAL = '#f0703f', BRICK = '#e2563a', TEALO = '#2f9aa0';
  SETS.office = {
    env: { ...P.COMIC, key: '#ff8f4a', keyPower: 1.9, keyDir: [-.62, .2, .72], ambTop: '#4a6af4', ambBottom: '#2f38bc', ambPower: .54, fog: '#2a3ed0', fogDensity: .014, fogStart: 3, air: { shafts: .012, reach: 14, lamps: .15 }, shadowSize: 13, shadowAt: [0, 1.2, -.6], shadowDepth: 40, softness: .16, focus: { blur: .15, clear: 2 }, bloom: .15, vignette: .2, sky: { top: '#4a3f9a', mid: '#c0588f', hor: '#ffb070' }, figTint: '#fbf3ff', figShade: '#bcc4fb' },
    looks: {
      day: { key: '#fff6e2', keyPower: 1.1, ambTop: '#ffffff', ambBottom: '#f4f5fd', ambPower: 1, fog: '#e6eeff', fogDensity: 0, air: { shafts: 0, lamps: .06 }, bloom: .03, contrast: .24, figTint: '#ffffff', figShade: '#e4eaff', vignette: .08, o: { view: 'day', on: .5 } }, // white walls, deep blue floor
      dusk: { keyPower: 5, ambTop: '#7f98ff', ambBottom: '#5a60d0', ambPower: .58, fog: '#5f70e8', fogDensity: .012, air: { shafts: .03, lamps: .16 } },
      night: { key: '#6f8cff', keyPower: 1.1, ambTop: '#3f58e0', ambBottom: '#2a30a0', ambPower: .42, fog: '#1f2fa8', figTint: '#eee9ff', figShade: '#8f9af0', o: { view: 'city', on: .55 } },
    },
    build(m) {
      P.look(m, 'comic'); const top = .762;
      P.floor(m, 0, 0, 0, { w: 8.4, d: 9, kind: 'tiles', c: '#1638b8', uv: 2.4, rough: 2 }); P.ceiling(m, 0, 2.9, 0, { w: 8.4, d: 9, c: '#d3dcf6', lights: [[-2.4, -3.3], [0, -3.3], [2.4, -3.3], [-2.4, -.9], [-2.4, 1.5], [0, 1.5], [0, 3.6]], on: false }); P.ceiling(m, 2.4, 2.885, .3, { w: .01, d: .01, lights: [[0, -1.2], [0, 1.2]], power: .24, e: 1.4, light: '#ffd296', range: 3.8 });
      const wall = (x, z, ry, w, holes = []) => m.at(x, 0, z, ry, 0, 0, 1, () => { P.wall(m, 0, 0, 0, { w, h: 2.9, d: .2, c: WALL, c2: '#f2f5fd', holes, uv: 3 }); const D = holes.filter(h => h.door).map(h => [h.x - h.w / 2 - .11, h.x + h.w / 2 + .11]).sort((a, b) => a[0] - b[0]); let a = -w / 2; for (const [b, c] of [...D, [w / 2, w / 2]]) { if (b - a > .05) { m.box((a + b) / 2, .14, .006, b - a, .86, .012, { m: 'plain', c: LOW, r: 0 }); m.box((a + b) / 2, 1, .012, b - a, .05, .024, { m: 'plain', c: CORAL, r: .006 }); } a = c; } });
      wall(0, -4.5, 0, 8.4, [{ x: -3.05, w: 1.05, h: 2.2, door: { kind: 'glass', c: '#5a78d8', sign: 'BOSS', glass: '#ffd98a', lit: .9 } }]);
      wall(-4.2, 0, 90, 9, [2.55, .35, -1.85].map((x, i) => ({ x, y: 1.06, w: 1.7, h: 1.35, window: { open: 'glass', glass: ['#ffb489', '#ffb489'], kind: 'bars', bars: [3, 2], blind: [.62, .34, .5][i], e: .75, glow: 1.2, deep: .14 } })));
      wall(4.2, 0, -90, 9); wall(0, 4.5, 180, 8.4, [{ x: 1.4, w: 1.9, h: 2.2, door: { kind: 'glass', double: true, c: '#5a78d8', glass: '#7f9cf4', lit: .3 } }]);
      // back wall: who, what, when
      P.sign(m, -1.3, 2.32, -4.49, { text: 'COMPLAINTS', w: 2, h: .36, fg: '#d8402f' }); P.corkboard(m, -1.3, 1.16, -4.49, { w: 1.6, h: 1, n: 9 }); P.clock(m, .35, 2.28, -4.49, { kind: 'station', r: .25, hour: 6, minute: 12, second: null }); P.calendar(m, .35, 1.38, -4.49, { month: 'MAY', day: '31', name: 'FRI' });
      P.walllamp(m, .98, 2.2, -4.49, { c: CORAL, light: '#ffa94e', power: .72, range: 4.6, r: .16 }); P.poster(m, 3.05, 1.28, -4.49, { w: .62, h: .84, title: 'SMILE!', sub: 'it is free', sign: 'sun', c: '#ffd24a', c2: '#2f6fd0', tilt: -3 });
      P.cabinet(m, 1.18, 0, -4.16, { h: 1.3, c: '#7f93d8' }); P.cabinet(m, 1.72, 0, -4.16, { h: 1.3, c: '#7f93d8', open: 1 }); P.cabinet(m, 2.26, 0, -4.16, { h: 1.3, c: '#7f93d8' }); P.binders(m, 1.18, 1.3, -4.02, { n: 6 }); P.papers(m, 1.74, 1.3, -4.2, { n: 24, seed: 3 }); P.papers(m, 1.7, 1.3, -3.98, { n: 9, seed: 5 }); P.plant(m, 2.28, 1.3, -4.16, { kind: 'dead', h: .52, pot: '#f2b03a' });
      P.coatrack(m, -2.05, 0, -4.15, { coat: '#d8a23a', hat: '#3a4a9a' }); P.plant(m, 3.72, 0, -4.05, { kind: 'snake', h: 1.15, pot: CORAL });
      // in front of the desk: what the people who wait may read
      m.at(-.55, 0, -2.13 + .86, () => { P.sign(m, -.02, .47, .018, { text: 'TAKE A NUMBER', w: .56, h: .15, d: .02, fg: '#d8402f' }); P.ticketbox(m, .52, .4, .012, { number: '847' }); P.note(m, -.52, .45, .014, { text: 'LUNCH\n12 - 1', tilt: -5 }); P.note(m, -.74, .5, .014, { text: 'NO!', c: '#a8e0f4', fg: '#24408f', w: .13, h: .12, tilt: 7 }); P.note(m, .78, .47, .014, { text: 'BE NICE', c: '#f6b0c0', fg: '#a8202f', tilt: 5 }); });
      m.floor(-.5, -.66, 1.9, .07, { y: .004, m: 'plain', c: '#ffcf3a', ink: .7 }); P.lay(m, -.5, .005, -.26, 1.15, .24, P.pic('wait here', 384, 80, (x, w, h) => { x.clearRect(0, 0, w, h); P.text(x, 'WAIT HERE', w / 2, h / 2, w * .96, h * .9, 'fat', '#ffcf3a'); }), { flags: FL.cut | FL.noink });
      // the desk that has seen too much paper
      m.at(-.55, 0, -1.7, 180, 0, 0, 1, () => P.desk(m, 0, 0, 0, { w: 2.15, d: .86, c2: CORAL, c: '#d9e1f4' })); P.chair(m, -.62, 0, -2.62, { ry: 14, h: 1.16 });
      P.computer(m, -1.22, top, -1.76, { kind: 'old', ry: 214, screen: 'mail', power: .25 }); P.papers(m, .3, top, -1.66, { n: 44, seed: 2 }); P.papers(m, .04, top, -1.86, { n: 26, seed: 8 }); P.papers(m, .28, top, -1.98, { n: 16, seed: 4 }); P.tray(m, -.62, top, -1.94, { ry: 180, n: 2 });
      P.bell(m, -.42, top, -1.36, { kind: 'desk', r: .058 }); m.at(-.72, top, -1.4, 6, 0, 0, 1, () => { m.extrude([[0, 0], [.09, 0], [.045, .085]], .34, { x: .17, z: .045, ry: 90, m: 'plain', c: '#2c3560', r: .004 }); P.face(m, 0, .005, .0475, .31, .08, P.label('NEXT PLEASE', 192, 48, '#f6d27a', '#1b1420'), { rx: -28, ink: .4 }); }); P.cup(m, -.2, top, -1.44, { c: '#3f9ad0', steam: true, ry: -40 }); P.papers(m, -.33, top, -1.68, { kind: 'one', form: true, ry: -9 }); P.pencil(m, -.24, top + .004, -1.64, { ry: 58 }); P.phone(m, -.86, top, -1.92, { kind: 'desk', ry: 170, c: '#2c3560' });
      P.hanglamp(m, -1.1, 2.06, -1.62, { c: '#1f93a4', cord: .52, power: .42, r: .25, beam: .1 }); P.hanglamp(m, .1, 2.06, -1.62, { c: '#1f93a4', cord: .52, power: .42, r: .25, beam: .1 });
      // the bin and the shots that missed
      P.bin(m, .92, 0, -1.3, { c: '#4a5ab0' }); for (const [x, z, s] of [[1.2, -1.02, .05], [.72, -.92, .044], [1.34, -1.5, .052], [.98, -.7, .046], [1.62, -1.16, .042], [.42, -.62, .048]]) m.ball(x, s * .8, z, s, { m: 'paper', c: '#f8f4ea', bump: 1.1, seed: x * 9, seg: 9 });
      // waiting: chairs, number, cooler, copier
      for (let i = 0; i < 3; i++) P.chair(m, 3.72, 0, -2.5 + i * .68, { kind: 'waiting', ry: -90, c: ['#f0703f', '#f2b03a', '#f0703f'][i], h: .98 }); P.neon(m, 4.18, 1.72, -1.82, { ry: -90, text: 'NOW 012', w: 1.15, h: .4, bulbs: false, c: '#ff6a4a', font: 'type', power: .3 }); P.papers(m, 3.7, .47, -1.82, { kind: 'one' });
      P.cooler(m, 3.9, 0, -3.3, { ry: -90 }); P.printer(m, 3.72, 0, .35, { ry: -90 }); m.at(2.95, 0, .3, 20, 0, 0, 1, () => P.papers(m, 0, .003, 0, { kind: 'scatter', n: 9, seed: 6 })); P.frame(m, 4.18, 1.3, .4, { ry: -90, kind: 'boat', w: .9, h: .66 }); P.alarm(m, 4.18, 1.3, 1.5, { ry: -90 }); P.shelf(m, 4.18, 1.5, 2.6, { ry: -90, w: 1.3 });
      for (const z of [-2.55, -.35, 1.85]) P.radiator(m, -4.18, .02, z, { ry: 90, w: 1.3, h: .66 }); P.plant(m, -3.75, 0, -3.72, { h: 1.35, pot: '#f2b03a' }); P.vent(m, 4.18, 2.4, -3.6, { ry: -90 });
      // two colleagues at the windows, one near the wide camera, binders everywhere
      P.workplace(m, -3.05, 0, .62, { ry: 90, wall: 0, c2: BRICK, screen: 'mail', seed: 3 }); P.workplace(m, -3.05, 0, 2.62, { ry: 90, wall: 0, c2: BRICK, screen: 'code', seed: 8, turn: 24, away: .1 }); P.divider(m, -3.24, 0, 1.62, { w: 1.5, h: 1.3, c: TEALO, notes: 3, seed: 4 }); P.divider(m, -3.24, 0, -.32, { w: 1.5, h: 1.3, c: BRICK, notes: 0 }); P.divider(m, -3.24, 0, 3.6, { w: 1.5, h: 1.3, c: BRICK, notes: 2, seed: 6 });
      P.workplace(m, 2.62, 0, 1.62, { ry: -6, w: 1.6, wall: 0, side: -1, c2: '#5a78d8', screen: 'graph', seed: 5, turn: -34, away: .06 }); P.divider(m, 3.52, 0, 1.6, { ry: -96, w: 1.2, h: 1.3, c: TEALO, notes: 2 }); P.chair(m, 1.42, 0, 2.72, { ry: 205, h: 1.08, c: '#8a9ccf' });
      P.filing(m, 3.98, 0, -.5, { ry: -90, w: .95, h: 1.05, seed: 2 }); P.plant(m, 3.98, 1.06, -.66, { kind: 'fern', h: .4, pot: '#f2b03a' }); P.binders(m, 3.94, 1.06, -.24, { ry: -90, n: 3 }); P.filing(m, .74, 0, 4.24, { ry: 180, w: 1.75, h: .84, seed: 7 }); P.bin(m, -2.32, 0, 1.62, { c: '#4a5ab0' });
      // entrance side
      P.blackboard(m, .74, 1.02, 4.48, { ry: 180, w: 1.9, h: 1.12, key: 'complaints', draw: (x, w, h, ch) => { P.text(x, 'DAYS WITHOUT\nCOMPLAINTS', w * .33, h * .27, w * .58, h * .4, 'hand', ch, { line: ch, lw: .03 }); x.lineCap = 'round'; x.strokeStyle = '#d8323a'; x.lineWidth = h * .055; x.beginPath(); x.ellipse(w * .33, h * .7, w * .075, h * .19, .06, 0, TAU); x.stroke(); x.strokeStyle = ch; x.lineWidth = 4; x.beginPath(); x.moveTo(w * .66, h * .14); x.lineTo(w * .66, h * .84); x.lineTo(w * .94, h * .84); x.stroke(); x.strokeStyle = '#d8323a'; x.lineWidth = 6; x.beginPath(); for (const [a, b] of [[.67, .8], [.73, .74], [.77, .77], [.82, .55], [.86, .5], [.91, .13]]) x.lineTo(w * a, h * b); x.stroke(); } }); P.walllamp(m, .74, 2.3, 4.49, { ry: 180, c: CORAL, light: '#ffb45e', power: .75, range: 4, r: .15, beam: .1 }); P.sign(m, -1.4, 2.42, 4.49, { ry: 180, text: 'EXIT', w: .6, h: .22, bg: '#1f9a62', fg: '#ffffff' }); P.poster(m, 2.62, 1.22, 4.49, { ry: 180, w: .66, h: .9, title: 'WE CARE', sub: 'on Mondays', sign: 'fish', c: '#a8e0f4', c2: '#24408f', tilt: 2 }); P.bookcase(m, -3.5, 0, 4.25, { ry: 180, w: 1.1, h: 2 }); P.fan(m, 3.6, 0, 3.7, { ry: 215 }); P.box(m, 3.7, 0, 1.45, { open: true, ry: -80 }); P.box(m, 3.72, 0, 2.05, { ry: -96, w: .56, text: 'OLD' }); P.box(m, 3.72, .38, 2.03, { ry: -84, w: .42, h: .28 });
      this.L = P.lights(m);
    },
    parts: { second(m) { P.look(m, 'comic'); P.clockhand(m, 0, 0, 0, { l: .2, w: .008, c: '#d8323a', back: .25 }); }, ...Object.fromEntries(['dusk', 'day', 'city'].map(k => [k, m => { P.look(m, 'comic'); [[-2.55, .6, 1], [-.35, .28, .68], [1.85, 0, .4]].forEach(([z, a, b]) => P.view(m, -4.34, 1.06, z, 1.7, 1.35, k, { ry: 90, pan: [a, b], e: k === 'day' ? .9 : .75 })); }])) },
    live(t, o = {}) { const s = Math.floor(t), tick = s + smooth(0, .09, t - s); return { movers: [{ g: 'second', copies: [{ m: place(.35, 2.28, -4.432, 0, 0, -tick * 6 - 90) }] }, { g: o.view || 'dusk', copies: [{ m: place(0, 0, 0) }] }], ...P.shine(this.L || SETS.office.L, t, { on: o.on, dust: o.dust === 0 ? null : { n: 60, box: [-3.6, .3, -4, 2, 2.6, 2], size: .006, a: .45, c: '#ffd9a8' } }) }; },
    marks: { clerk: [-.6, 0, -2.45], visitor: [-.5, 0, -.5], second: [1.35, 0, -.35], waiting: [3.45, 0, -1.8], boss: [-3.05, 0, -3.7], door: [-1.4, 0, 3.6], desk1: [-2.3, 0, .62], desk2: [-2.2, 0, 2.62], desk3: [2.7, 0, 2.44] },
    cams: {
      wide: { eye: [2.95, 1.86, 4.2], at: [.02, 1.12, -1.1], fov: 52 },
      medium: { eye: [.75, 1.45, .95], at: [-.62, 1.18, -2.1], fov: 44, focus: 3.5 },
      close: { eye: [-.22, 1.42, .1], at: [-.5, 1.12, -2.3], fov: 45 },
      desk: { eye: [-.3, 1.42, -.5], at: [-.42, .74, -1.66], fov: 44, focus: 1.3 },
      low: { eye: [.86, .24, .8], at: [-.3, 1.08, -2.3], fov: 50, focus: 3.5 },
      over: { eye: [.2, 1.78, -3.95], at: [-.06, 1.16, .9], fov: 50, focus: 5 },
      top: { eye: [-.36, 2.86, -1.46], at: [-.36, .76, -1.66], fov: 46 },
      windows: { eye: [.9, 1.62, 2.75], at: [-2.5, 1.12, .75], fov: 54 },
      waiting: { eye: [1.9, 1.5, .55], at: [3.56, 1.2, -1.85], fov: 50 },
      door: { eye: [.35, 1.6, -.7], at: [-1.0, 1.42, 3.6], fov: 52 },
    },
  };

  // ---------- the corner shop. Counter along the back (z = -1.9), the keeper behind it, front window and door at z = 4, the street outside ----------
  const WALLT = '#2b8c92', CREAM = '#eadfc2', SUN = '#f0b63e', RED = '#d8452f';
  SETS.shop = {
    env: { ...P.PAINTED, key: '#8f9cff', keyPower: 2.2, keyDir: [-.42, .46, .78], ambTop: '#8fc4d8', ambBottom: '#8a6a86', ambPower: .6, fog: '#5a6ab8', fogDensity: .008, fogStart: 5, ink: 2.2, bumps: .7, cel: .75, air: { shafts: .02, reach: 14, lamps: .22 }, shadowSize: 15, shadowAt: [0, 1.4, 1], shadowDepth: 50, softness: .4, focus: { blur: .17, clear: 1.5 }, bloom: .18, vignette: .34, sky: { top: '#2f2f86', mid: '#6a4fae', hor: '#ff9a7a', stars: .5, clouds: .3, cloud: '#8a6ac0' }, figTint: '#fffaf0', figShade: '#d6d2ee' },
    looks: {
      morning: { key: '#ffe2a8', keyPower: 3.4, ambTop: '#e2f4fb', ambBottom: '#b8a4b4', ambPower: 1.05, fog: '#d8ecf8', fogDensity: .003, air: { shafts: .008, lamps: .05 }, bloom: .1, vignette: .2, o: { on: .3 }, sky: { top: '#5fa9ea', mid: '#a9d4f6', hor: '#fff0d8', stars: 0, clouds: .5, cloud: '#ffffff' }, figShade: '#ece6f4' },
      closed: { key: '#8fa6ff', keyPower: 3.6, ambTop: '#4f6fe0', ambBottom: '#3a3486', ambPower: .5, fog: '#2f3a9a', figTint: '#e2e2ff', figShade: '#9aa0ea', o: { on: .12 } },
      street: { key: '#7f86ff', keyPower: .7, ambTop: '#4a5ce0', ambBottom: '#33307e', ambPower: .42, fog: '#2c3490', bloom: .26, air: { shafts: 0, lamps: .07 }, focus: { clear: 3.6, blur: .1 }, figTint: '#ece8ff', figShade: '#a9a6ea' }, // for the cams street, across and road
    },
    build(m) {
      const top = 1.055;
      P.floor(m, 0, 0, 0, { w: 7.6, d: 8, kind: 'duo', c: CREAM, c2: '#3b8f98', uv: .5 }); P.ceiling(m, 0, 3.1, 0, { w: 7.6, d: 8, kind: 'beams', c: '#7a5a3a' });
      const wall = (x, z, ry, w, holes = [], pan = true) => m.at(x, 0, z, ry, 0, 0, 1, () => { P.wall(m, 0, 0, 0, { w, h: 3.1, d: .24, m: 'plain', c: WALLT, c2: CREAM, holes, uv: 2.4, frame: 'wood', base: 0, top: .16, fade: [.92, 1.04] }); if (pan) { const D = holes.filter(h => !h.y).map(h => [h.x - h.w / 2 - .12, h.x + h.w / 2 + .12]).sort((a, b) => a[0] - b[0]); let a = -w / 2; for (const [b, c] of [...D, [w / 2, w / 2]]) { if (b - a > .3) P.panels(m, (a + b) / 2, 0, 0, { w: b - a, h: .95, c: CREAM, m: 'board' }); a = c; } } });
      wall(0, -4, 0, 7.6, [{ x: 2.75, w: 1, h: 2.2, door: { kind: 'panel', c: SUN, open: 0 } }]); wall(-3.8, 0, 90, 8); wall(3.8, 0, -90, 8);
      wall(0, 4, 180, 7.6, [{ x: 1.25, y: .95, w: 3, h: 1.6 }, { x: -1.95, w: 1.15, h: 2.25, door: { kind: 'glass', c: SUN, sign: 'OPEN', glass: 'clear' } }]); P.gleam(m, [[-2.75, .95], [.25, .95], [.25, 2.55], [-2.75, 2.55]], 4.14, { bands: [[.2, .31], [.335, .36], [.7, .76]], e: .09 });
      // behind the counter: two lit shelves, name of the shop, ladder
      P.goods(m, -1.78, 0, -3.78, { w: 1.9, h: 2.2, rows: 5, c: SUN, lit: '#ffdf9e', seed: 3 }); P.goods(m, .3, 0, -3.78, { w: 1.9, h: 2.2, rows: 5, c: SUN, lit: '#ffdf9e', seed: 11 }); P.sign(m, -.74, 2.36, -3.97, { text: 'ODDS & ENDS', w: 3.1, h: .5, c: '#a8322a', fg: '#ffe2a0', font: 'book', sign: 'key', lamps: true }); P.ladder(m, .86, 0, -3.2, { h: 2.3, lean: 9, c: '#b0713a' });
      // the counter and what stands on it
      P.counter(m, -1.35, 0, -1.9, { w: 2.7, c: '#c98a42', c2: '#3aa0a6', text: 'FRESH TODAY' }); P.counter(m, .95, 0, -1.9, { w: 1.7, kind: 'glass', c: '#a86a34', items: 'goods' });
      P.register(m, -2.28, top, -1.9, { c: RED, ry: 16 }); P.jar(m, -1.6, top, -2.04, { kind: 'sweets', h: .36, seed: 2 }); P.jar(m, -1.3, top, -2.06, { kind: 'sweets', h: .42, seed: 5, fill: '#e87ab0' }); P.jar(m, -1.0, top, -2.04, { kind: 'sweets', h: .34, seed: 8, fill: '#7ac04a' }); P.scales(m, .42, top, -1.86, { kind: 'shop', h: .5, ry: -12 }); P.cake(m, 1.02, top, -1.88, { r: .17, candles: 0, cut: true, ry: 150 }); P.basket(m, 1.52, top, -1.9, { fill: 'bread', handle: false, ry: 10 }); P.bell(m, -.66, top, -1.72, { kind: 'desk', r: .055 }); P.papers(m, -.36, top, -1.8, { n: 8, w: .24, d: .32, ry: 12 }); P.newspaper(m, -1.42, top, -1.72, { w: .27, h: .33, ry: 16, title: 'CAT WINS\nELECTION', picture: 'night' }); P.coins(m, -1.03, top, -1.74, { n: 8, r: .075, h: .004 }); P.cup(m, -1.94, top, -2.12, { c: '#fbf0d8', steam: true });
      for (const x of [-2, -.75, .9]) P.hanglamp(m, x, 2.0, -1.75, { kind: 'cone', c: SUN, r: .24, cord: .84, power: .4, light: '#ffcf86', beam: .1 });
      // left side: machines and barrels. right side: sweets for pennies, balloons, posters
      P.slotmachine(m, -3.42, 0, -.95, { ry: 78, h: 1.65, power: .35 }); P.barrel(m, -3.3, 0, .35, { open: 'apples', h: .82 }); P.barrel(m, -3.35, 0, 1.12, { h: .82 }); P.crate(m, -3.36, .82, 1.12, { w: .5, h: .3, d: .4, open: true, fill: 'bottles', ry: 82 }); P.sack(m, -2.72, 0, .74, { open: 'grain', h: .56, r: .22 }); P.frame(m, -3.78, 1.55, .35, { ry: 90, kind: 'boat', w: .8, h: .58, c: SUN, gold: false }); P.poster(m, -3.78, 1.42, 1.5, { ry: 90, title: 'LOST CAT', sub: 'reward: 5 fish', sign: 'fish', c: '#fbf0d8', c2: RED });
      P.goods(m, 3.58, 0, -1.6, { ry: -90, w: 2, h: 1.55, rows: 3, c: SUN, seed: 21, kinds: ['bag', 'box', 'ball', 'can'] }); P.poster(m, 3.78, 1.75, -1.1, { ry: -90, title: 'BIG SALE', sub: 'on Sunday', sign: 'sun' }); P.poster(m, 3.78, 1.8, -2, { ry: -90, title: 'TRY IT!', sub: 'new flavour', sign: 'drop', c: '#8fd8d0', c2: '#2f6fb0' }); P.clock(m, 2.75, 2.62, -3.97, { kind: 'station', r: .2, hour: 7, minute: 42 });
      P.gumball(m, 1.47, 0, 1.86, { h: 1.3 }); P.balloons(m, 2.35, 1.05, -1.9, { n: 7, h: 1.05, r: .16 }); P.vending(m, 3.44, 0, .28, { ry: -90, title: 'ICE COLD', power: 0 }); P.box(m, 3.35, 0, 1.42, { ry: -70, w: .56, open: true }); P.box(m, 3.4, 0, 2.05, { ry: -84, text: 'FRAGILE' }); P.box(m, 3.42, .38, 2.02, { ry: -98, w: .4, h: .26 }); P.poster(m, 3.78, 1.55, 1.75, { ry: -90, title: 'WANTED', sub: 'a good joke', kind: 'wanted', face: 2, w: .56, h: .78 }); P.bin(m, 2.0, 0, -1.45, { c: '#3a6a9a' }); P.fan(m, .75, 3.1, -.55, { kind: 'ceiling', part: 'body' }); P.hanglamp(m, -.35, 2.28, 1.15, { kind: 'globe', r: .15, cord: .6, c: '#33304a', light: '#ffdca4', power: .5, range: 6 }); P.rug(m, 1.95, .004, 3.1, { r: .52, c: '#a8323a' }); P.coatrack(m, 3.2, 0, 3.4, { coat: null, hat: '#3a5a8a' }); P.chair(m, -2.9, 0, 2.2, { kind: 'wood', ry: 60 }); P.radio(m, -.05, 2.23, -3.72, { ry: 8 }); P.plant(m, .7, 2.23, -3.74, { kind: 'fern', h: .46, pot: RED }); P.globe(m, -2.4, 2.23, -3.74, { h: .42 });
      // the front window with things in it, seen from both sides; name on the glass
      m.box(-1.25, .6, 3.62, 3, .06, .6, { m: 'board', c: '#b0713a' }); m.box(-1.25, 0, 3.7, 2.96, .6, .4, { m: 'board', c: '#c98a42', r: 0 }); for (const [k, x, o] of [['vase', -2.4, { h: .4, flowers: true, seed: 3 }], ['globe', -1.86, { h: .5 }], ['bigclock', -.2, { h: .98 }], ['jar', -.68, { h: .34, kind: 'ginger' }], ['telescope', -1.25, { h: .74, ry: 200 }]]) P[k](m, x, .66, 3.62, o);
      // street
      m.at(0, 0, 4.27, () => {
        P.wall(m, 0, 0, 0, { w: 9.6, h: 7.4, d: .14, m: 'brick', c: '#8f4a44', c2: '#d8c9b0', uv: 1.4, frame: 'none', top: .3, base: 0, holes: [{ x: -1.25, y: .95, w: 3, h: 1.6 }, { x: 1.95, w: 1.15, h: 2.25 }, ...[-2.4, 0, 2.4].map(x => ({ x, y: 4.55, w: 1.05, h: 1.6, window: { frame: 'wood', c: '#eadfc2', c2: '#5a3a2a', kind: 'cross', glass: x ? ['#4a5fae', '#7f8fe0'] : ['#ffc873', '#ffdf9e'], e: x ? .12 : .5, deep: .08, glow: x ? 0 : 1 } }))] }); m.box(0, 4.0, .02, 9.6, .16, .16, { m: 'plaster', c: '#d8c9b0', r: .03 }); P.trim(m, [[-2.75, .95], [.25, .95], [.25, 2.55], [-2.75, 2.55]], [[.1, 0], [.1, .08], [0, .08], [0, -.1]], { m: 'board', c: SUN, closed: true }); P.trim(m, [[2.525, 0], [2.525, 2.25], [1.375, 2.25], [1.375, 0]], [[.1, 0], [.1, .08], [0, .08], [0, -.1]], { m: 'board', c: SUN });
        P.awning(m, -1.25, 2.5, .02, { w: 3.5, d: .85, h: .42, c: '#2f9aa0' }); P.sign(m, -.2, 3.2, .02, { text: 'ODDS & ENDS', w: 4, h: .62, c: '#a8322a', fg: '#ffe2a0', sign: 'key', lamps: true }); P.walllamp(m, 3.1, 2.15, .02, { c: '#33304a', power: .6, light: '#ffc46a' });
        m.box(0, -.16, 1.35, 30, .16, 2.7, { m: 'slabs', c: '#8f89a6', uv: 1.5, r: 0 }); m.floor(0, 7, 30, 8.7, { y: -.15, m: 'asphalt', c: '#4a4a66', uv: 3 }); for (let i = 0; i < 22; i++) m.box((i - 10.5) * 1.2, -.15, 2.74, 1.19, .16, .14, { m: 'plaster', c: i % 3 ? '#a39cb8' : '#968fae', r: .02 }); for (let i = 0; i < 8; i++) m.floor(-12.6 + i * 3.6, 7, 1.7, .14, { y: -.146, m: 'plaster', c: '#e8dcc0', ink: .4 });
        // the other side: pavement, five houses, one lamp, a telephone; neighbours beside the shop; a house across each end
        m.box(0, -.16, 12.65, 30, .16, 2.6, { m: 'slabs', c: '#857fa0', uv: 1.6, r: 0 }); for (let i = 0; i < 11; i++) m.box((i - 5) * 2.4, -.15, 11.3, 2.38, .16, .14, { m: 'plaster', c: i % 3 ? '#a39cb8' : '#968fae', r: 0 });
        m.at(0, 0, 13.95, 180, 0, 0, 1, () => { P.facade(m, .2, 0, 0, { w: 5.6, h: 7.2, c: '#7a6aa8', c3: '#a8453a', shop: 'BAKERY', roof: 'tiles', seed: 3, door: -1, power: .5 }); P.facade(m, 5.3, 0, 0, { w: 4.5, h: 8.4, c: '#8a5a72', c3: '#2f6b70', roof: 'gable', seed: 11, lit: .4, m: 'plaster' }); P.facade(m, -4.9, 0, 0, { w: 4.5, h: 6.6, c: '#5f7a9a', c3: '#c98a2e', shop: 'HATS', awning: '#e0a63a', seed: 6, power: .5 }); P.facade(m, 10.3, 0, 0, { w: 5.4, h: 6.9, c: '#6a6aa0', roof: 'tiles', seed: 21 }); P.facade(m, -9.9, 0, 0, { w: 5.4, h: 7.8, c: '#8a6a86', c3: '#3f5a8a', roof: 'gable', seed: 17 }); });
        P.facade(m, 7.5, 0, 0, { w: 5.3, h: 6.4, c: '#6f6f9a', c3: '#8a4a3a', roof: 'tiles', seed: 8, lit: .4 }); P.facade(m, -7.6, 0, 0, { w: 5.5, h: 8, c: '#7f6a5f', c3: '#3f6b5a', seed: 14, lit: .3 }); P.facade(m, -13.6, 0, 7, { ry: 90, w: 14, h: 7.4, c: '#6a628f', door: 0, seed: 5 }); P.facade(m, 13.6, 0, 7, { ry: -90, w: 14, h: 7, c: '#75648a', door: 0, seed: 9 });
        P.manhole(m, 1.1, -.148, 5.6, {}); P.lamppost(m, -1.9, 0, 11.75, { h: 3.4, power: .8, range: 7 }); P.phonebox(m, 3.1, 0, 12.6, { ry: 180, h: 2.35 }); P.bench(m, -4.6, 0, 13.3, { ry: 180, kind: 'street', w: 1.5 });
        P.lamppost(m, 2.75, 0, 2.1, { h: 3.3, power: .8 }); P.light(m, [-1.25, 1.75, .3], { c: '#ffbe68', power: .6, range: 4.6, wrap: .35 }); P.hydrant(m, -3.1, 0, 1.7); P.bin(m, 3.4, 0, .5, { kind: 'street', c: '#2f5a6a' }); P.sign(m, .95, 0, 1.15, { kind: 'stand', text: 'HOT\nTEA', w: .55, h: .5, c: '#6b3f22', ry: -12, s: .62 }); P.crate(m, -3.2, 0, .5, { open: true, fill: 'apples', h: .5, ry: 6 });
      });
      this.L = P.lights(m);
    },
    parts: { blades(m) { P.fan(m, 0, 0, 0, { kind: 'ceiling', part: 'blades' }); } },
    live(t, o = {}) { return { movers: [{ g: 'blades', copies: [{ m: place(.75, 3.1, -.55, t * 70) }] }], ...P.shine(this.L || SETS.shop.L, t, { on: o.on, dust: o.dust === 0 ? null : { n: 70, box: [-3, .3, -3, 3, 2.8, 3], size: .006, a: .5, c: '#ffe6b0' } }) }; },
    marks: { keeper: [-.76, 0, -2.58], customer: [-.85, 0, -.95], second: [.35, 0, -.6], door: [1.95, 0, 2.9], street: [-.95, 0, 5.7], machine: [-2.6, 0, -.7] },
    cams: {
      wide: { eye: [1.55, 1.62, 3.3], at: [-.37, 1.46, -1.6], fov: 52 },
      medium: { eye: [.1, 1.5, .55], at: [-.86, 1.37, -2.42], fov: 46, focus: 3.1 },
      close: { eye: [-.5, 1.5, -.55], at: [-1.62, 1.2, -2.0], fov: 42 },
      low: { eye: [-1.95, .36, 1.15], at: [-.72, 1.26, -1.75], fov: 54 },
      over: { eye: [-1.48, 1.86, -3.42], at: [-.86, 1.28, -.72], fov: 52, focus: 2.9 },
      street: { look: 'street', eye: [-3.7, 1.42, 10.3], at: [-1.28, 1.62, 4.35], fov: 48, focus: 7.4 },
      across: { look: 'street', eye: [.9, 1.5, 15.7], at: [.5, 2.05, 5.4], fov: 50 },
      road: { look: 'street', eye: [-.2, 1.6, 5.35], at: [2.05, 1.9, 12], fov: 54 },
      corner: { eye: [.35, 1.45, 1.7], at: [-3.3, 1.02, -.5], fov: 50 },
      front: { eye: [1.98, 1.55, -1.2], at: [1.24, 1.42, 2.9], fov: 56 },
    },
  };
}
