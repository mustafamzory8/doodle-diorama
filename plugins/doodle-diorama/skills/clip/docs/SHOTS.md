# Shot recipes

Each recipe says when it is used, how it is built and what makes it go wrong. Code is for `film.js`; names of people, things and places are in `API.md`. Distances in metres, times in seconds after the shot starts. Change the numbers, keep the idea.

## Camera
Positions for a standing person at `[x, 0, z]` who looks to the camera (head middle at 1.56 m, body from 0.76 to 1.34 m, person 1.85 m):

| View | eye | at | fov | Person fills |
|---|---|---|---|---|
| wide | 5 to 7 m away, 1.4 high | 1.2 high | 42 | 30 to 40 percent |
| medium | 2.8 to 3.4 m, 1.35 high | 1.2 high | 40 | 60 to 75 percent |
| close | 1.5 to 1.9 m, 1.45 high | 1.42 high | 36 | head 35 to 45 percent of the width |
| low hero | 2.6 m, 0.5 high | 1.35 high | 46 | looks big, sky behind |
| over the shoulder | 0.9 m behind and 0.6 to 0.7 beside a second person, 1.75 high | the other face | 42 | back of a head fills a third, soft. Seen from the lens the two heads are at least 22 degrees apart, else one covers the other face |
| from above | 3 m straight above the desk | desk | 34 | things on the table |

Leave the head above 62 percent of the picture height: the caption sits at 70.

```js
// creeps forward by itself; something near at the picture edge gives depth
{ say: 'He walked', set: 'throne', cam: { eye: [-.6, 1.4, 3.1], at: [.2, 1.2, 0], fov: 40 }, focus: 'hero', who: ... }
// flight to the next view of the same place: past something close
{ say: 'an empty sack', set: 'throne', come: { k: 'fly', d: .55 }, cam: 'medium', ... }
// pull back when it gets funny: two cameras in one shot
{ say: 'The whole court', set: 'throne', cam: [{ ...near, t: 0 }, { ...wide, t: .6, ease: 'land' }], ... }
// other place: dissolve of 0.2 s is the default. Surprise or joke: come: 'cut'. Fast change of topic: come: 'whip'. Into a small thing: come: 'dive'
```
Wrong: camera inside furniture (look at `sheets`), a flight longer than 0.7 s, two flights within one second, a fov above 60 except in `dive`.

**Moving together.** Whoever runs beside a travelling camera stays clear by himself while the ground flies past: let `at` of the person and `eye` and `at` of the camera be the same function of the word times. Whoever STANDS while the camera travels past is smeared: pass a face that has to be read with at most 0.3 m a second. A long way is often clearer from a camera that stands, with start and goal in one picture and somebody running through it.

**What a flight does.** For its first third (0.2 s) the shot before goes on: its people, things and light. Only when the camera is fast the new shot takes over, inside the blur, so nothing jumps while the picture still stands. So a flight can also carry a new light (day to night), another pose, a changed table. And so nothing that matters may happen in the first 0.2 s of the new shot: nobody would see it. Whoever is new and important comes in after that, from the edge, from below or out of a hand. Whoever was in the old shot and is not in the new one melts away while the camera lands. All this works when the camera travels more than about 1 m. In a shorter flight everything large that is missing or new in the next shot (a newspaper, a sheet, a head from behind) leaves or comes by a movement of its own, and a thing that changes its shape (a suitcase that gets legs) changes inside smoke that covers all of it; `check` says when such a jump can be seen. `come: { k: 'fly', swap: 0 }` = the new shot at once. `make.py FOLDER joins` shows every flight picture by picture.

## People
```js
who: (t, d) => [{ who: 'king', at: SETS.throne.marks.king, pose: act(t, [
  { t: 0,   face: 'bored', look: [-.4, 0], armR: 'chin' },
  { t: .55, face: 'shock', look: [.8, .1], armR: 'up', lean: -6 },   // eyes shut for two pictures in between: act() does it
  { t: 1.2, face: 'laugh', lean: 18, armL: 'belly' },
]) }]
```
- At least one change of face for every 0.6 s of the person that matters. Changes sit on words: 0.05 s before the word, never after it. Write the word instead of a second: `{ t: 'spoon-.05', face: 'shock' }`, then everything stays right when the voice changes (`API.md`, "A word instead of a second").
- Who speaks: `mouth: talk(t, words)`. Others react a beat later (0.15 to 0.3 s), not together.
- Entrance: slides in from the edge in 0.25 s with a lean against the direction, small overshoot. Exit the same, faster.
- Holding a thing: `hold` in the arm; big things are part of the place.
- Walk only where the way matters. Otherwise the person is there already.

## The ten special pictures, ready to use
They come back in almost every clip of this kind. Take at least three for each clip. All names start with `X.` or are places (`engine/special.js`). A picture of every one: `docs/look/special.jpg` (the last row is taken from the two examples).

| # | Picture | How |
|---|---|---|
| 1 | **Cut open**: the ground in coloured layers, things buried in them, normal life on top | place `slice` with a small room under the earth (`marks.surface second room`): `cam: [{ ...SETS.slice.cams.top }, { ...SETS.slice.cams.wide, ease: 'land' }]`. Your own cut in any place: `X.slice(m, x, y, z, { layers: [{ h, c, m, pebbles }], room: { x, w, h, layer }, finds })`. The skin of the cut thing stays in the picture left and right, in front of the flesh, at least 5 percent of the width each, in the colour it had before the cut: an apple whose red lies outside of the frame is a white house |
| 2 | **Glowing line**: heat, force, a crack, a way. Colour tells the state | in `slice`: `o: t => ({ crack: t / .7 })`. Anywhere: `more: t => X.crack(t, u, points)`, jagged points from `X.path(a, b)` |
| 3 | **From above on a desk**: photos, cards, coins and one long black arm | camera 3 to 3.7 m straight above, `who: 'arm'` with `from`, `to`, `hold`. See `cashdesk` in `example/the-coat/sets.js`. An arm that waits is not there: return it from 0.2 s before its word, else its hand sits at the edge as a black ball. A thing that is known by its outline (a hat, a bottle, a small tower) is shown from at most 45 degrees above: a top hat from straight above is a cake |
| 4 | **Over the shoulder**: a large soft back of a head | person one `pose: { back: true }, minor: true`, 0.9 to 1.6 m before the lens, `focus` on person two |
| 5 | **Hole in the dark**: black with a round light | `over: (x, t) => X.hole(x, radius, 540, 800)` |
| 6 | **Ghost**: what is only talked about ("if", "imagine") is pale and see-through | `X.ghost({ who, at, pose }, .45)` in `who`, `.8` when the face has to act. Behind him a middle blue or something dark, never white: there his face is lost |
| 7 | **Wish**: two seconds of the hero's silly dream life | `env: X.WISH`, crown and sunglasses, then a hard cut back to something sad. Outdoors in the sun `X.WISH_OUT`, else the picture burns out. Memory: `env: X.MEMORY` |
| 8 | **Same frame, one change** | the same `cam` again with `come: 'cut'`; only the light, the calendar or one person is different |
| 9 | **Inside**: a glowing body, a machine as a drawing of light, the control room behind the eyes | `pose: { xray: { nerve: t } }`; `env: X.BLUEPRINT` in any place; place `head` with `o: { view: 'city', shut: 0..1 }` (the eyelids), looks `panic asleep` |
| 10 | **Too big an ending**: the hero calm in front of it | `more: t => X.boom(t - .1, { at: [-1, 0, -34], s: 5 })`, `shake: X.shakeOf(.1)`, `flash: X.flashOf(.1)`; also `N.tornado`, `N.lightning`, a wave with `N.sea` |

## Showing an invisible thing
Heat: a line that changes its colour. Time: calendar, clock, sun and moon in the same frame. Many: hundreds of the same small thing in rows. Force: arrows made of light, dust, bent wood. An idea: a small room, a map, a blueprint in white lines on blue. A rule: a sign. A number: big digits that stand in the landscape.

## Sound on the picture
A flight gets a whoosh by itself. Add one sound for each thing that lands, opens, breaks or is held up, 0.3 to 0.6 loud, exactly on the picture. Crowd reactions 0.25 to 0.4 under the voice. Before the last line 0.2 s of nothing but the voice.

## Fitting people into the narrow picture (learned with the first clip)
Half the width of the picture = distance x tan(fov / 2) x 0.5625. At 46 degrees: 0.6 m at 2.5 m, 0.72 m at 3 m, 1.0 m at 4.2 m. A head is 0.61 m wide, a hat 0.75.
- Two people side by side: 0.45 m left and right of the middle, camera 3.2 m away. A third one stands behind them in the gap, or cut by the edge with `minor: true`.
- Put the person who acts in front and to one side, what he points at behind and higher (the mayor hangs 0.4 m above the soldiers). Then no head hides another.
- Three or more who come towards the lens walk as a wedge: the main person in the middle in front, the others one step back at both sides, raised arms on the outer side. The gap behind two people closes when they come nearer.
- Rows of people: from eye height one sees two faces. Lift the camera to 2.4 m (hall) or 3.7 m (square) and look down: the rows separate.
- Before a flight the camera needs 1.5 m of air before every face it passes.

## More recipes, all used in `example/the-coat/film.js`
| Shot | How |
|---|---|
| First picture is the thing itself | start 1.8 m before it, fly back in 0.45 s, so that the hook is seen before the first word ends. It is also the cover, so its writing has edges as hard as a face. The sharpness finds the thing by itself as long as the person of `focus` is not in the picture yet. A sign far in the background that belongs to the story: `blur: .08` |
| Dragging a thing | the thing is a `part` of the place, `o: t => ({ box: [x, z, turn] })`, two figures `who: 'arm'` with the same movement in `to` |
| Writing | a flat thing whose `draw` paints the first `u` percent of a line, the pen hand follows the same points. It starts on its word, its end keeps 8 percent of the picture width away from the edge, and it is whole and free of the hand for 0.4 s before the picture changes. What gives the joke away is never on the paper before the word: it is written after it |
| A way on a map | seen from 3.4 m above; the way is a red line that grows, what travels has legs and a shadow. A map is a place like any other: waves, a ship, a whale, mountains, a compass, and one soft thing near the lens (lamp, magnifying glass). Both names are whole in the first picture, the goal lies on the side to which the camera moves |
| March towards the lens | everybody moves `march.pace * speed` metres a second along z, camera `at` and `eye` move with them, after one second it rises and shows the rows |
| Quick change | down behind a hedge in 0.15 s, clothes fly up on a throw curve, smoke, up again as somebody else; the cap stays behind |
| Newspaper | first it hides the face (`armR: { k: 'read', hold: 'paper', by: [0, -22] }, armL: { k: 'help', by: [0, -22] }`, `by` = centimetres to the right and down for both hands), 0.5 s to read it, then it sinks and the face laughs; camera pulls back over the court |
| Mirror | a flat picture as glass, two figures of 0.84 size a hand's breadth before it: one with `a: 1 - k`, the other with `a: k` |
| Room becomes a prison | chalk marks fill the wall (a flat thing that paints n strokes), then bars fall in 0.1 s: `shake`, dust, clang |
| Same frame, one change, then truth | the same camera twice with `come: 'cut'`, 0.34 s later it flies up and shows everybody |

## What a strict judge found in the first clip
Read this before you say a clip is finished.
1. **The point must be seen, not only said.** "They obeyed the coat": the salute was hidden under the helmets, and only two of ten soldiers were visible. Now the camera rises and everybody is seen.
2. **Who is who.** When somebody changes clothes, show the change (smoke, pop, the same face in new clothes). An office needs a sign on the person: a chain for the mayor, a crown, a badge.
3. **The group comes with its word.** "Ten soldiers" shows ten soldiers in the first half second, from above, and only then the faces.
4. **Nobody directly behind the hero.** A skirt or hair that sticks out behind him becomes his own. The same holds for things: a curtain, a lamp or a pole that ends on a hat grows out of it. Clear the space behind the people who matter, or move camera or thing 0.3 m to the side, and never give it a colour the hero wears.
5. **Every place another main colour**: green shop, brick square, blue cellar, violet evening. At the size of a thumbnail one must see that the place has changed.
6. **Use the flight.** In the same place the camera flies (0.5 s) past something near, it does not dissolve.
7. **A gag needs a second person who feels the opposite**: the whole court laughs, only the robbed mayor is purple with rage.
8. The signature, the plate, the newspaper line must lie above the caption (y below 0.64 of the height, see `STYLE.md` part 5) and be readable: dark on light, `flags: FL.unlit` if the light is strong.

## What a second judge found in a clip that was made with this kit alone
A Claude that knew nothing but these documents made 55 seconds in one go. Another one judged it: as good as the examples, better in story and jokes, weaker in its most expensive seconds. This is where it lost:
1. **The end.** A clever circle back to the first picture, but the last view landed 0.5 s before the end and the camera rushed on. The word of the punch line was spoken during the flight. Now `STYLE.md` part 6 has a rule for the ending, and `check` measures it.
2. **The joke was on the paper before it was said.** The second line of a form was filled in from the start.
3. **A letter before the face that asks the key question.** The sentence of the whole story was spoken by a sheet of paper.
4. **Two spoons.** The word "spoon" belonged to the wife, the bigger and brighter one was in the husband's hand.
5. **Eight things in two seconds.** Beam, splash, shock, old man, purse, moth, tears, light bulb: none was seen.
6. **One wallpaper in five rooms.** Another colour of the same pattern is the same room.
7. **The same extra twice under two names,** three seconds apart.
All of it was visible on the author's own sheets. Therefore the questions in `SKILL.md` are answered for every single shot, in writing.

The clip was repaired and judged once more: now on the level of the examples in story, jokes, places and camera, half a step below in the finish. What was left:
8. **The spoon was a fried egg.** Yellow soup in a white spoon, and in the hand another spoon than on the table. The author knew what it was; nobody had looked at it alone.
9. **Four jokes stood only in the shot list**: a waiter who faints behind a hat, a policeman who sleeps for 0.15 s, painters 4 percent wide, a sign that is whole for 0.3 s.
10. **Cloth went through wood**, and torn scraps of it hung beside two faces.
11. **The last line lay on the writing of a form.**

## What goes wrong most often
- A sheet, letter or bill in the hand never covers a face, least of all of the one who speaks, and nothing that happens behind it. Its upper edge stays below the chin (1.26 m above the feet standing, 1.0 m sitting), or the arm is stretched to the outer side of the picture. No room for that? First the sheet alone for 0.4 s, then it sinks and the face speaks. The same holds for a thin tip: a spire, a pen or a flag pole that ends between moustache and chin hides one percent of the face and all of its expression.
- Cloth that moves needs air: the height of its waves and 3 cm more between it and every board, and it is lifted away from the wood, never through it. A flat disc on a round body lies 2 cm in front of it, else the body pokes through its middle.
- People are flat cards: a table, a bed or a fence in the same depth cuts a step out of them. Beside a round table with the middle at depth z and radius r a person stands at z + r + 0.15 or z - r - 0.15, or r + 0.3 to the side. Behind a window 0.3 m behind its bars, with the eyes between two bars. `check` finds it ("something goes through ...").
- Text on things is mirrored: `flat: 1` in the thing.
- White paper, stone and steps at noon burn out: give them a middle tone (`#a8967c`), the light does the rest.
- A dark room with one lamp of power 2 is not dark any more: lamp 1.1, `ambPower` 0.5, deep blue `ambTop` and `ambBottom`.
- Two people of a place who do not matter are sharp and stare: `minor: true`, and let them look at the hero.
