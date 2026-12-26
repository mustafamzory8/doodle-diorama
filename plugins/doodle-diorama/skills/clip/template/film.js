'use strict';
// A small clip that works as it is: python ENGINE/make.py FOLDER draft (computer voice), then plan, look s0-2.
// Replace script.txt, then this list. One entry for every view, two to three seconds each (in clips under 25 s 1.2 to 2). All names: docs/API.md, a complete film: example/
const SACK = { k: 'bag', c: '#b98a4a', text: ' ', s: 1.25 };   // a thing for the hand: name of THINGS, colour, size, writing on it
film({
  title: 'The Empty Sack',
  music: { mood: 'sly', marks: ['Then he:r'] },       // sly wonder tense funny sad epic calm. At every mark the music changes, r = a short rest before it. A mark is a second or a word, like every time in this file
  cast: { hero: dress('merchant', { name: 'hero' }) },  // your people: names of CAST, or changed ones. A person looks the same in every shot

  // who is always in a place, in every shot of it. T = second of the film. So nobody pops in or out when the camera flies
  people: { throne: T => { const M = SETS.throne.marks, late = T > 2.6 && T < 4.4; return [
    { who: 'king', at: M.king, pose: late ? { ...laugh(T), armR: 'belly' } : act(T, [{ t: 0, face: 'bored', look: [0, .4], armR: 'chin' }, { t: 1.5, face: 'suspicious', look: [-.2, .5] }], { seed: 1 }) },
    { who: 'guard', id: 'left', at: M.guardL, pose: late ? laugh(T + .3) : { face: 'stern', look: [.5, 0] } },
    { who: 'guard', id: 'right', at: M.guardR, pose: late ? laugh(T + .7) : { face: 'sleep' } },
  ]; } },

  shots: [
    { say: 'He walked', set: 'throne', cam: 'wide', blur: .3,                              // say = the words where this view starts
      who: (t, d) => [{ who: 'hero', at: [-.35, .02, 2.6 - walk.pace * t], pose: both(walk(t, 1, 1), { back: true, turn: 0, armR: { to: [30, -116], bend: 8, front: 1, hold: SACK } }) }],   // to = where the hand is, in cm from the feet, y up is negative
      sfx: [[.1, 'steps_stone', .4]] },

    { say: 'The whole court', set: 'throne', cam: 'medium', come: 'fly', focus: 'king',   // same place: the camera flies there in half a second
      sfx: [['laughed-.2', 'laugh', .6]] },                                               // a word instead of a second: it moves by itself when the real voice comes

    { say: 'Then he opened', set: 'throne', come: 'fly', cam: [{ eye: [.35, 1.5, 3.3], at: [-.2, 1.18, .4], fov: 42 }, { eye: [.16, 1.42, 2.75], at: [-.17, 1.16, .4], fov: 40, t: 'opened+.1', ease: 'land' }],   // the last view lands early and then stands still
      who: (t) => [{ who: 'hero', at: SETS.throne.marks.hero, pose: act(t, [
        { t: 0, face: 'sly', look: [.3, .5], armR: { k: 'hold', hold: SACK }, armL: 'down' },
        { t: 'opened', face: 'smug', look: [0, 0], armL: 'show' }], { seed: 4 }) }],
      more: (t, d, W) => { const a = W.at('opened'), u = smooth(a, a + .25, t); return { sprites: u ? [{ k: 'glow', p: [.1, 1.05, .5], s: .9 * u, c: '#ffcf5a', power: 1.1 * u }] : [], lamps: u ? [{ p: [.2, 1.1, .8], c: '#ffcf5a', power: 1.3 * u, range: 4 }] : [] }; },
      sfx: [['opened', 'shine', .5], ['opened+.05', 'magic', .35]] },
  ],
});
