# Two complete clips

They are here to be read and to be rendered once as a test, not to be posted again. The two `voice.mp3` files were made with ElevenLabs and are not under the MIT licence (see `THIRD-PARTY.md` of the project).

| Folder | Clip | Learn from it |
|---|---|---|
| `the-coat` | "The Coat That Arrested a Mayor", 19 s, 11 shots, 70 words. Wilhelm Voigt, Köpenick 1906 | four own places, clothes of 1906, one man in two costumes, own flat things (coat, coin, newspaper, chalk marks), a mirror, a march, a desk from above, same frame with one change |
| `comet-pills` | "The Pills Against the Comet", 12 s, 8 shots, 44 words. Halley's comet, May 1910 | ready places (`shop`, `night`) with own things in them, a big close-up (keyholes), a planet as a person, a sign that changes for the last joke |

In each folder: `script.txt`, `voice.txt` (the script with tags), `voice.mp3` (the finished narrator), `words.json` (when each word is spoken), `sets.js`, `film.js`, `facts.md` (every claim with its source).

`check` finds no mistake in either. It asks to look at one crowd in each (`comet-pills` shot 1, `the-coat` shot 9): both are wanted, people who push to the counter, and soldiers who are shown from above in the next shot.

Everything is included, so a clip can be made again without a new voice: copy the folder into the working folder, then `python ENGINE/make.py FOLDER plan`, `look s0-10`, `sound`, `render --half`, `join --half`. It must look and sound exactly like the original.
