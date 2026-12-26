---
name: clip
description: Makes a finished vertical short film (1080 x 1920) in the Doodle Diorama style, from a topic, a title or a story to the mp4, as long as the story needs. Flat hand-drawn doodle people with big white heads and thick dark lines act inside richly lit 3D places, with one fast narrator (ElevenLabs voice Jarnathan, emotion tags set automatically), word captions, a flying camera, its own music and sounds. Everything is drawn by code on this computer, no AI video. Use it whenever somebody asks for a Doodle Diorama clip, for doodle people in 3D, for a true strange story, a history fact or an explainer as a Short, Reel or TikTok in this look, or for a new character, place, voice, script or change in such a clip. Also for Arabic requests like "سوي قصة" or "سوي مقطع" in this style.
argument-hint: "[topic, title or story]"
license: MIT
compatibility: Claude Code on the user's own computer with Windows 10 or 11, macOS 14 or newer, or Linux (Ubuntu 22.04, Debian 12 or newer), Python 3.10 to 3.14, a graphics chip and about 2 GB of free space. Not for sessions that do not run on the user's own computer (chat, cloud).
---

# Doodle Diorama

A true, strange little story as a vertical short: 1080 x 1920, 30 pictures a second, one voice, no pause, the camera never stands still, exactly as long as the story needs. Flat doodle people act inside lit 3D places. The style was measured on the 36 public shorts of one channel, 15 of them above 10 million views, and rebuilt from zero as code: everything is drawn on this computer, no AI video, no downloads of pictures or sounds. We use the way such clips are made, never the stories, scenes, characters, names or logos of others.

`ENGINE` below means the folder `${CLAUDE_SKILL_DIR}/engine` (if this line still shows a placeholder: the folder `engine` beside this file); always write the whole path in quotes. Every clip gets its own folder in the user's working folder, for example `clips/the-coat`, never inside the plugin. Talk with the user in the language they write, in simple words; the clip itself is in English. `python` is `python3` on Mac and Linux; if Windows has none, `py -3`, or after a yes of the user `winget install -e --id Python.Python.3.12` (a terminal opened before does not find it: use the whole path or `py -3.12`).

## Rules that always hold
1. **True or honestly labelled.** Check every claim of a script with a source before the voice is made. A legend is told as a legend. Leave out what cannot be checked.
2. **Ask before money and before publishing.** The voice costs the user's ElevenLabs credits: half a credit for each character of `voice.txt` and each take, so about 470 for 19 seconds and 1,300 to 1,500 for a minute with two takes (with an API key it can be twice as much). `make.py FOLDER voice --price` prints it, the connector call with `estimate_only: true` tells it exactly, both for nothing. Show the finished script with the price, ask once, then make it. Uploading or posting only after a clear yes for this clip, naming account and platform.
3. **One render at a time**, nothing heavy beside it. The tools wait for their turn by themselves, nine minutes at most: if one says that the browser was not free, start it again in the background. `plan`, `where`, script and shot list need no browser, do them in the meantime. Everything over two minutes runs in the background.
4. **Look at every picture yourself** before you say it is good. Never judge from code.
5. **The whole way, every time.** The steps below are the reason why the clips look the way they do. Do not leave out the shot list, the three rounds of looking, the joins, the written judgement or the check, also when the user is in a hurry: say how long it takes instead (a whole clip of a minute is two to three hours of your work).
6. The words are timed by an English speech model on this computer. For another language `words.json` must come with the voice (`{ "duration": 12.3, "words": [{ "w": "He", "s": 0, "e": 0.21 }, ...] }`).
7. Long work: write a short progress file into the clip folder, so that it can go on after a stop.
8. `film.js` and `sets.js` are programs: use only clip folders that were made here or by somebody the user trusts.

## Steps
| | What | Command or file |
|---|---|---|
| 1 | **Is everything there?** The first time `make.py` says NOT SET UP YET: tell the user that about 400 MB are loaded into one own folder, then run `python ENGINE/install.py` in the background (about ten minutes, can be repeated). If `pc` or the set-up says `graphics: slow`, stop here and tell the user before anything is written or bought: this computer has no usable graphics chip, a finished clip would take days; check the graphics driver or use another computer. Look now whether the ElevenLabs tool `creative_generate_speech` can be found; if not, ask the user to sign in (`/mcp`, elevenlabs, Authenticate, or in a terminal `claude mcp login plugin:doodle-diorama:elevenlabs`, then a new session). Then make the clip folder, before anything is written into it | `python ENGINE/make.py FOLDER pc`, `make.py FOLDER new` |
| 2 | **Topic.** The user's, or offer three from `docs/TOPICS.md` | one line each: the strange act, the hidden reason, the last line |
| 3 | **Script** after `docs/SCRIPT.md`. The story decides the length (part 0): count its steps, not seconds. Check the facts. Show script, length and price of the voice to the user and stop until they like it | `FOLDER/script.txt`, only spoken words; `FOLDER/facts.md`: claim, mark (sure, check, legend), source, as in the examples; title and post text too. The price: `make.py FOLDER tags`, then `voice --price` |
| 4 | **Tags.** Written automatically, then read once as an actor and corrected | `make.py FOLDER tags` -> `voice.txt` |
| 5 | **Voice: Jarnathan**, always (`docs/SCRIPT.md` part 14). With an ElevenLabs key by itself; without one the step prints the exact values for the ElevenLabs connector, then `take` gets the finished takes (addresses in quotes). It chooses the better take, sets the pace and finds every word. Never ask for a key in the chat and never print one: whoever wants to use a key writes it into the file that `pc` names. While the user has not said yes yet, or for trying things out: a free computer voice. Times that are written as words (`API.md`, "A word instead of a second") move by themselves when the real voice comes | `make.py FOLDER voice`, or `take "ADDRESS1" "ADDRESS2"`; `draft` |
| 6 | **Shot list.** Shots = seconds / 2.3 (under 25 s: / 1.6), each starts on a spoken word. For every shot: place, who, the ONE thing that is new, the kind of view (never the same twice in a row), camera, way in, sound. Use `docs/STYLE.md` (part 4: where the eye goes, part 7: how full it has to be) and `docs/SHOTS.md`. Plan the ending first. Under every shot write its words in one line and below them, word by word, what appears: a gap of more than 0.6 s gets a beat before anything is built, first of all in the sentence after the hook | `FOLDER/shots.md` |
| 7 | **Places and people.** Nine places are ready: look at `docs/look/places.jpg`, then at one from all sides with `python ENGINE/snap.py OUT.jpg --place road`. Take them, change light and things, or build new ones (`docs/API.md`). Three to six places in 20 seconds, up to nine in a minute, each with its own colour idea and its own wall, and each seen a second time if the story allows it. What you draw yourself is tested alone first: would a stranger call it by the right name (`docs/API.md` part 7)? | `FOLDER/sets.js` |
| 8 | **Film** | `FOLDER/film.js`, then `make.py FOLDER plan`: times, captions, every typing mistake and what is not tied to its word (one second, no browser). `where s4` tells where faces, hands and held things are in the picture |
| 9 | **Look, judge, repair**, at least three rounds. `sheets` shows every shot at 12, 50 and 92 percent, never the first picture, the flights and the last second, where most mistakes sit: `joins` shows those. How something moves is only seen in `look 3.5-5` (ten pictures a second). `check` measures what the eye forgets, `check --voice 1.15` and `--voice .88` the same with a slower and a faster voice, before the real one is paid for. No tool sees these, look for them in full size: a thing of the place that goes through another (cloth through a board), a sign that is whole for less than half a second, a thing that a stranger would call by another name. Then the judgement in writing (below) | `sheets`, `joins`, `check`, `look 1.2,3.4` (or `s4` = shot 4, counted from 0 as `plan` prints them; `--full --w 640` = large) |
| 10 | **Sound**, 3 to 5 for each shot | `make.py FOLDER sound` |
| 11 | **Quick version** in half size, to show it to the user | `make.py FOLDER render --half` (says how many minutes, about ten for a minute of film), `join --half`, `final --half` -> `out/preview.mp4`. Then `strip`: every flight, whip, dive and shake out of the finished film, picture by picture (or `strip 47-47.7`). Mistakes that last three pictures are only seen there. After a change only the changed shots are rendered again: a change in one place only its shots, a change above `film({` or in a person all of them, so finish those first |
| 12 | **Finished pictures.** `install.py` has measured how long one takes here (0.3 to 1.5 s): a clip of 60 s has 1800. In the background, in parts so that a stop loses little | `make.py FOLDER render 0-5`, `render 6-12` ..., then `join`, `final` -> `FOLDER/NAME.mp4` |
| 13 | Look at `out/final.jpg`, give the user the file, say honestly what is weak. You cannot hear: ask them to listen once | the file is `FOLDER/NAME.mp4`. Lighter copy for a phone: `"FFMPEG" -i NAME.mp4 -vf scale=720:-2 -c:v libx264 -crf 26 -c:a aac -b:a 128k -movflags +faststart NAME-small.mp4` (FFMPEG = the path that `pc` prints) |

`python ENGINE/make.py FOLDER new` puts a small working clip into the folder to start from (`template/`); files that are there already stay. `example/` holds two complete clips. `the-coat` (19 s, four own places): clothes, own things, a mirror, a march, a desk from above, an ending seen from the sky. `comet-pills` (12 s, ready places with own things in them): made in a test by a Claude that knew nothing but these documents. Read both `film.js` before you write your first one.

## What makes it look right (the short version of docs/STYLE.md)
- Heads pure white, lopsided, one dark line weight everywhere, faces that change every half second, eyes shut for one or two pictures between two looks.
- Something large and soft at the picture edge, people in the middle, a readable background.
- One colour idea for each place; shadows violet or blue, never black; warm lamps against cool air.
- The camera creeps inside a shot, flies in half a second to the next view of the same place, dissolves in 0.2 s to another place.
- Captions: about 1.3 words, exactly on the word, at 70 percent of the height. Faces stay above them.
- At least three of the ten special pictures in every clip (cut open, glowing line, from above on a desk, over the shoulder, hole in the dark, ghost, wish, same frame one change, inside the head, too big an ending). All ten are ready to use: `docs/SHOTS.md`, `docs/look/special.jpg`.
- First word in the first picture. The last picture leads back to the first.
- The picture is narrow: at 3 m distance and 46 degrees it is 1.45 m wide. Two people fit, a third stands behind them. Stack in depth, do not line up.

## Judge your own work (step 9)
Put your sheet beside a picture of the style in `docs/look/`. Then answer with yes or no **for every single shot and in writing**: `out/judge.txt`, one line for each shot, every no with its second. Asked once for the whole film, these questions find nothing: a careful author read them, answered yes, and three hidden faces and a cut table stood on his own sheet.
1. Would a stranger know at 120 pixels width who is who and what happens?
2. Does every face change, and does it fit the word that is spoken?
3. Is there a near, a middle and a far thing in every shot?
4. Do two neighbouring places differ in colour at first sight?
5. Is any surface plain, any edge without ink, anything floating, torn or cut through, and does anything behind a person (curtain, pole, lamp, sign) end on the hat?
6. Is a face, a word or the thing the sentence is about hidden behind the caption, behind something that a person holds, behind somebody nearer, or cut off by the edge?
7. Does something new happen at least every half second (a face, a person, a thing, a sound)?
8. From which second to which second is the joke seen that the words do not say? Take the seconds from the finished pictures, not from `shots.md`: under 0.5 s, smaller than a tenth of the picture width, cut by the edge or behind somebody, it is not there.
9. Is exactly one thing new at a time, and is it the largest, the brightest or the only moving one?
10. Is this view of another kind than the one before?
And for the film: is the first picture sharp and readable as a cover? Does the last view land before the last word and then stand still? Is the joke of the last line nowhere to be read before it is said?

Every no is repaired before the final render. Then look once more with fresh eyes, or ask one helper who has not seen the code. `python ENGINE/style.py FOLDER/out/sheet-00.jpg` compares brightness, contrast and colour with the measured range of the style.

**A second version after remarks.** First copy script, voice, `words.json`, `film.js`, `sets.js`, sheets, joins and preview into `old/`: the seconds in the remarks belong to that preview, and new sheets overwrite the old ones. Repair every point, and ask of each one where else in the clip the same mistake sits, it is seldom alone. Then go through the steps from 9 on again.

## Files
- `docs/STYLE.md` the look and the movement with numbers: read it before every clip
- `docs/SCRIPT.md`, `docs/TOPICS.md` length, story building, voice and tags; 41 ideas with sources
- `docs/SHOTS.md` ready recipes for shots, camera moves and gags, with code
- `docs/API.md` how a film, a place, a person, light and sound are written. `python ENGINE/make.py names` lists every name, `make.py names lamp` the options
- `docs/look/` pictures made with this kit, as measure for the next clip: `the-coat.jpg` a whole clip, `places.jpg` the ready places, `special.jpg` the special pictures, `techniques.jpg` what each technique of the renderer does. Catalogues with names: `people faces arms hand-things hats-hair clothes extras props-1..7 nature walls`
- `engine/` the renderer and tools (`install.py check` says what is missing, `install.py remove` takes the set-up off this computer again), `template/` the small start clip, `example/` two complete ones
