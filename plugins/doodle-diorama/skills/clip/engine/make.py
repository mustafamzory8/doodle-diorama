"""One command for every step of a clip:   python make.py FOLDER STEP [options]

FOLDER holds one clip:   script.txt  only the spoken words      film.js  its shots (see film.js in engine)      sets.js  own places, optional
                         voice.mp3 or voice.wav      words.json  when each word is spoken      out/  everything that is made      NAME.mp4  the finished clip
  new               makes the folder with a small working example
  pc                is everything installed, does the graphics chip work, how much space and memory is free
  tags              script.txt -> voice.txt: the same words with audio tags for the voice (auto-tag)      [--again]
  voice             the real narrator from ElevenLabs, two takes, the better one is used. With a key in ELEVENLABS_API_KEY by itself, without one it prints what the ElevenLabs connector needs      [--price] only says what it will cost   [--takes 2] [--voice ID] another voice
  take FILE|URL ..  finished takes (own recording, or from the connector): measures them, uses the best one, takes out the pauses, sets the pace, writes voice.wav and words.json      [--use 2] [--speed 3.75] [--keep] leaves the pace alone
  draft             a free computer voice and its words.json, only for trying out the timing (never for the finished clip)      [--speed 3.75] words a second
  words             only for a voice.mp3 or voice.wav that was put there by hand: -> words.json (listens on this computer, nothing is uploaded)      [--again]
  plan              list of shots with their times and captions, typing mistakes, and what is not tied to its word (tried with a faster and a slower voice). Takes a second, needs no browser
  where 12.3,s5     where faces, hands and held things are in the picture, 0..1 across and down, also: where 3-4, where 12.3 cup=.3,.8,1 for a point of the place. Takes a second, needs no browser
  look 1.2,3.4      single moments side by side -> out/look.jpg         [--cols 6] [--w 300] [--full] also: look s4 = three moments of shot 4, look 3.5-5 = ten pictures a second: the only way to see how something MOVES
  sheets [0-9]      three moments of every shot with the spoken words -> out/sheet-*.jpg
  joins             where the sheets never look and most mistakes sit: the first 0.6 s, the last 1.5 s and every flight picture by picture -> out/joins-*.jpg
  check             finds mistakes by measuring: a face hidden behind a hand, a lamp, a table, under the caption, smeared or cut off; a mouth behind a thing; writing that can never be read; people who stand inside a table; somebody who jumps in a flight; camera still; shots too long or too fast; a last view that does not rest; people who do not act; too few sounds or special pictures      [--voice 1.15] the same as if the voice were slower (.88 = faster): do it before the real voice is paid for
  strip 47-47.7     every picture of the finished film (or of out/preview.mp4, whichever is newer) from there to there -> out/strip-*.jpg. Without seconds: all flights, whips, dives and shakes
  sound             events.json, music.wav, mix.wav                     [--music mood]
  render [all|3-5]  finished pictures shot by shot -> out/shots/NN.mp4  [--half] quick half size   [--again]      only new and changed shots are made
  join              all shots + sound -> NAME.mp4      [--half] the small ones -> out/preview.mp4
  final             last test of NAME.mp4: length, size, stills, black pictures, loudness, overview picture out/final.jpg      [--half] the same for out/preview.mp4
  all               sound, render all, join, final

Without a folder:   python make.py names [word]  everything that is ready to use      python make.py names place throne"""
import base64, io, json, pathlib, re, shutil, subprocess, sys, time
sys.stdout.reconfigure(line_buffering=True, encoding="utf8")
HERE = pathlib.Path(__file__).resolve().parent; sys.path.insert(0, str(HERE)); PY, FPS = sys.executable, 30
from computer import HOME, MODEL, Turn, bake, browser, ffmpeg, label, listener, memory, missing, model, node, own_python, pictures as count, probe
if __name__ == "__main__" and len(sys.argv) > 1: own_python()
ENC = ["-vf", "scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-aq-mode", "3", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]


def run(*a, quiet=False, **k):
    a = [ffmpeg() if a[0] == "ffmpeg" else a[0], *a[1:]]; r = subprocess.run([str(x) for x in a], stdout=subprocess.PIPE if quiet else None, stderr=subprocess.STDOUT if quiet else None, text=True, encoding="utf8", errors="replace", **k)
    if r.returncode: sys.exit("stopped at: " + " ".join(str(x) for x in a)[:300] + ("\n" + (r.stdout or "")[-1500:] if quiet else ""))
    return r.stdout or ""


class Page:  # the film in a hidden browser
    def __init__(self, clip, scale=1.0, words=None):
        from playwright.sync_api import sync_playwright
        from snap import scripts, serve, short
        self.turn = Turn(); self.turn.__enter__(); bake(); self.pw = sync_playwright().start(); self.short = short; self.err = []; t0 = time.time()
        try:
            self.b = browser(self.pw); self.pg = self.b.new_page(viewport={"width": 320, "height": 240}); self.pg.set_default_timeout(180000)
            self.pg.on("pageerror", lambda e: self.err.append(short(str(e) + " " + (e.stack or ""))[:900])); self.pg.on("console", lambda m: self.err.append(m.text[:600]) if m.type == "error" else print("  log:", m.text[:300]) if m.type == "log" else None); serve(self.pg)
            for f in scripts([*sorted(HERE.glob("sets-*.js")), HERE / "film.js", *[x for x in (clip.dir / "sets.js", clip.dir / "film.js") if x.exists()]]):
                self.pg.add_script_tag(path=str(f))
                if self.err: sys.exit(f"error in {f.name}: " + " | ".join(self.err)[:1500])
            self.info = self.ask("([w, c]) => openFilm(w, c)", [words or clip.words(), {"scale": scale, "figs": 16, "arts": 16, **({"figW": 384, "figH": 576} if scale < .3 else {})}]); self.start = time.time() - t0
        except BaseException: self.close(); raise

    def ask(self, code, arg=None):
        r = self.pg.evaluate("async a => { try { return { ok: await (" + code + ")(a) } } catch (e) { return { err: e.message + ' ' + (e.stack || '').split('\\n').slice(1, 6).join(' ') } } }", arg)
        if "err" in r: raise RuntimeError(self.short(r["err"])[:1200])
        return r["ok"]

    def picture(self, t, **o): self.ask("t => readyAt(t)", t); return base64.b64decode(self.ask("([t, o]) => shoot(t, o)", [t, o]))

    def close(self):
        for f in (lambda: self.b.close(), lambda: self.pw.stop(), lambda: self.turn.__exit__()):
            try: f()
            except Exception: pass

    def __enter__(self): return self
    def __exit__(self, *a): self.close()


class Clip:
    def __init__(self, folder): self.dir = pathlib.Path(folder).resolve(); self.out = self.dir / "out"; self.name = self.dir.name; self.film = self.dir / f"{self.name}.mp4"
    def voice(self): return next((self.dir / f for f in ("voice.wav", "voice.mp3", "voice.m4a") if (self.dir / f).exists()), None)

    def words(self):
        f = self.dir / "words.json"
        if not f.exists(): sys.exit("words.json is missing: make the voice first (step voice, take or draft), it writes words.json by itself")
        return json.loads(f.read_text("utf8"))

    def opt(self, a, k, d): return type(d)(a[a.index(k) + 1]) if k in a else d

    def new(self, a):
        if (self.dir / "film.js").exists(): sys.exit("this clip exists already")
        self.dir.mkdir(parents=True, exist_ok=True)
        kept = [f.name for f in (HERE.parent / "template").glob("*") if (self.dir / f.name).exists()]
        for f in (HERE.parent / "template").glob("*"):
            if f.name not in kept: shutil.copy(f, self.dir / f.name)
        print("made", self.dir, f"(kept what was there: {', '.join(kept)})" if kept else "")

    def script(self): return re.sub(r"\s+", " ", (self.dir / "script.txt").read_text("utf8")).strip()

    def pc(self, a):
        import voice; gone = missing(); print("ok      Python packages" if not gone else "MISSING " + ", ".join(gone)); print("ok      ffmpeg", ffmpeg()); print("ok      node", node()); print("ok     " if model() else "MISSING", "speech model", MODEL)
        gb = shutil.disk_usage(self.dir if self.dir.exists() else HERE).free / 1e9; print("ok     " if gb > 2 else "TOO FULL", f"disk: {gb:.1f} GB free, a clip needs about 0.6 GB while it is made"); m = memory()
        if m: print("ok     " if m[0] > 400 else "TIGHT  ", f"memory: {m[0]:.0f} MB free of {m[1] / 1024:.1f} GB" + ("" if m[0] > 400 else ", it works but slowly: close other programs before the final render"))
        from playwright.sync_api import sync_playwright
        with Turn(), sync_playwright() as p: print("ok      ", end=""); browser(p, say=True).close()
        print("ok      ElevenLabs key: the step voice works by itself" if voice.key() else f"hint    no ElevenLabs key: get the voice through the ElevenLabs connector (the step voice says how), or put a key into {voice.KEYFILE}")

    def draft(self, a):
        if self.voice() and not (self.dir / "voice.draft").exists() and "--again" not in a: sys.exit("there is a real voice already")
        import voice
        t = self.script(); n = len(t.split()); w, raw = self.dir / "voice.wav", self.dir / "voice-raw.wav"; speed = self.opt(a, "--speed", 3.75)
        if voice.computer(t, raw): voice.pace(raw, w, n, speed, 1.6, .6); raw.unlink(); align(w, self.dir / "script.txt", self.dir / "words.json")
        else: W = voice.tones(t, w, speed); (self.dir / "words.json").write_text(json.dumps({"duration": round(probe(w)["sec"], 3), "words": W}, ensure_ascii=False, indent=0), "utf8"); print(f"this computer has no English voice: quiet tones stand for the words, the timing is a guess, {W[-1]['e']:.1f} s")
        (self.dir / "voice.draft").write_text("computer voice, only for the timing")

    def tags(self, a):
        import voice; f = self.dir / "voice.txt"
        if f.exists() and "--again" not in a: sys.exit(f"voice.txt is there already (--again makes it new):\n{f.read_text('utf8')}")
        f.write_text(voice.tag(self.script()) + "\n", "utf8"); print(f"{f}:\n{f.read_text('utf8')}\nRead it once as an actor: does every tag fit the words behind it, is the word in capitals the one that matters? Change it if not.")

    def voice_(self, a):
        import voice; f = self.dir / "voice.txt"
        if not f.exists(): f.write_text(voice.tag(self.script()) + "\n", "utf8")
        t = re.sub(r"\s+", " ", f.read_text("utf8")).strip(); wrong = voice.differs(t, self.script())
        if wrong: sys.exit(f"voice.txt and script.txt do not say the same: {wrong}")
        print(voice.price(t, self.opt(a, "--takes", 2)))
        if "--price" in a: return
        L = voice.speak(t, self.dir / "takes", self.opt(a, "--takes", 2), self.opt(a, "--voice", voice.VOICE))
        if L: self.take([*map(str, L), *a])

    def take(self, a):
        import voice
        skip = [i + 1 for i, x in enumerate(a) if x in ("--use", "--speed", "--takes", "--voice")]; L = [x for i, x in enumerate(a) if not x.startswith("--") and i not in skip]; box = self.dir / "takes"
        if not L: sys.exit("take needs files or addresses: take 1.mp3 2.mp3")
        L = [voice.fetch(x, box, i + 1) if re.match("https?://", x) else pathlib.Path(x) for i, x in enumerate(L)]; gone = [str(x) for x in L if not x.exists()]
        if gone: sys.exit("not there: " + " ".join(gone))
        t = self.script(); R = voice.takes(L, t, listener()); use = self.opt(a, "--use", 0); best = str(L[use - 1]) if use else R[0]["file"]; w = self.dir / "voice.wav"
        if "--keep" in a: voice.write(w, voice.read(best)); print(f"uses {pathlib.Path(best).name} as it is")
        else: voice.pace(best, w, len(t.split()), self.opt(a, "--speed", 3.75))
        was = (self.dir / "voice.draft").exists(); (self.dir / "voice.draft").unlink(missing_ok=True); align(w, self.dir / "script.txt", self.dir / "words.json")
        if was and (self.dir / "film.js").exists(): print("The real voice has taken the place of the draft. In film.js everything that is tied to a word has moved with it, plain numbers of seconds have not: look at sheets, joins and check again, then sound and render")

    def words_(self, a):
        f = self.dir / "words.json"
        if f.exists() and "--again" not in a: sys.exit("words.json is there already (--again makes it new)")
        if not self.voice(): sys.exit("no voice yet: the step voice, take or draft")
        align(self.voice(), self.dir / "script.txt", f)

    def plan(self, a):
        if True:
            i = self.info(); print(f"{i['title']}: {i['dur']:.1f} s, {len(i['plan'])} shots, places: {', '.join(i['sets'])}")
            for s in i["plan"]: print(f"{s['i']:3} {s['t']:6.2f} {s['end'] - s['t']:5.2f}s {s['come']:5} {s['set']:10} {' '.join(w['w'] for w in self.words()['words'] if s['t'] - .06 <= w['s'] < s['end'] - .06)[:110]}")
            print("captions:", " | ".join(c["text"] for c in i["chunks"]))
            for x in [*i.get("typos", []), *i.get("other", [])]: print("MISTAKE ", x)

    def pictures(self, moments, out, cols, w, scale, head=22):  # moments: [(t, text)]
        from PIL import Image, ImageDraw
        with Page(self, scale) as p:
            h = w * 16 // 9; cols = min(cols, len(moments)); font = label(15); sh = Image.new("RGB", (cols * w, -(-len(moments) // cols) * (h + head)), "#15181f"); d = ImageDraw.Draw(sh); t0 = time.time(); bad = 0
            for j, (t, text) in enumerate(moments):
                x, y = j % cols * w, j // cols * (h + head)
                try: sh.paste(Image.open(io.BytesIO(p.picture(t))).resize((w - 2, h), Image.LANCZOS), (x + 1, y + head)); c = "#ffd92e"
                except RuntimeError as e: print(f"{t:.2f}s: {e}"); c = "#ff5a4b"; bad += 1
                d.text((x + 4, y + 2), text[:int(w / 7.6)], fill=c, font=font)
            out.parent.mkdir(exist_ok=True); sh.save(out, quality=90); print(f"-> {out}  {len(moments)} pictures, {(time.time() - t0) / len(moments):.1f}s each, browser ready after {p.start:.0f}s")
            if p.err: print("browser says:", *dict.fromkeys(p.err), sep="\n  ")
            return bad

    def moments(self, spec, info=None):
        shots = self.times(); o = []
        for x in spec.split(","):
            if x.startswith("s"):
                a, z = (x[1:].split("-") * 2)[:2]
                for s in shots[int(a):int(z) + 1]: o += [(s["t"] + (s["end"] - s["t"]) * u, f"#{s['i']} {s['t'] + (s['end'] - s['t']) * u:.2f}") for u in (.06, .5, .94)]
            elif "-" in x[1:]:
                a, z = (float(v) for v in x.split("-", 1)); n = max(1, min(64, round((z - a) * 10))); o += [(a + (z - a) * i / n, f"{a + (z - a) * i / n:.2f}") for i in range(n + 1)]
                if (z - a) * 10 > 66: print(f"{x}: {n + 1} pictures at most, so there is one for every {(z - a) / n:.2f} s. For all ten a second take 6 seconds at a time")
            else: o.append((float(x), x))
        return o

    def info(self):  # everything the film file says (shots, captions, sounds), kept in out/plan.json as long as nothing changed: no browser needed then
        f = self.out / "plan.json"; src = [self.dir / "film.js", self.dir / "words.json", HERE / "film.js", HERE / "doodle.js"] + ([self.dir / "sets.js"] if (self.dir / "sets.js").exists() else [])
        if not f.exists() or f.stat().st_mtime < max(x.stat().st_mtime for x in src):
            self.out.mkdir(exist_ok=True); d = self.think("plan")
            if d is None:
                with Page(self, .25) as p: d = json.dumps(p.info)
            f.write_text(d, "utf8")
        return json.loads(f.read_text("utf8"))

    def think(self, *a):  # asks the film file without a browser. None = that did not work here (then the browser is asked)
        self.words(); n = node(); r = subprocess.run([n, *(["--permission", "--allow-fs-read=*"] if "driver" in n else []), str(HERE / "where.js"), str(self.dir), *map(str, a)], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf8", errors="replace"); t = r.stdout
        if r.returncode or not t: return None
        if t.startswith('{"err"'): raise RuntimeError(json.loads(t)["err"])
        return t

    def where(self, a):
        if not a: sys.exit("where needs moments, for example: where 12.3 or where s4,7-7.5")
        print((self.think(*a) or "that did not work, look at the picture with the step look").strip("\n"))

    def times(self): return self.info()["plan"]

    def look(self, a):
        if not a: sys.exit("look needs seconds, for example: look 1.2,3.4 or look s0-2")
        sys.exit(1 if self.pictures(self.moments(a[0]), self.out / "look.jpg", self.opt(a, "--cols", 6), self.opt(a, "--w", 300), 1 if "--full" in a else .5) else 0)

    def sheets(self, a):
        S = self.times(); q = (a[0] if a and a[0][0].isdigit() else f"0-{len(S) - 1}").split("-"); S = S[int(q[0]):int(q[-1]) + 1]; W = self.words()["words"]
        if not (a and a[0][0].isdigit()): self.tidy("sheet")
        for k in range(0, len(S), 6):
            m = [(s["t"] + (s["end"] - s["t"]) * u, f"#{s['i']} {s['t'] + (s['end'] - s['t']) * u:.2f} " + (" ".join(w["w"] for w in W if s["t"] - .06 <= w["s"] < s["end"] - .06) if j == 0 else "")) for s in S[k:k + 6] for j, u in enumerate((.12, .5, .92))]
            self.pictures(m, self.out / f"sheet-{S[k]['i']:02d}.jpg", 6, 260, .5)

    def joins(self, a):  # first and last pictures, and every flight: the last one of the old view, the first of the new one, the moment when the new shot takes over, the landing
        from PIL import Image, ImageChops, ImageDraw
        S = self.times(); end = S[-1]["end"]; one = 1 / FPS; last = end - one; fly = [s for s in S[1:] if s["come"] == "fly"]; w, h, cols = 200, 356, 8; font = label(14); jump = []
        def row(L, title): return [(t, (title if i == 0 else "") + f" {t:.2f}") for i, t in enumerate(L)]
        R = [row([0, .07, .13, .2, .3, .4, .5, .6], "START"), row([max(0, last - 1.4 + .2 * i) for i in range(8)], "END")]
        for s in fly: R.append(row([s["t"] - 2 * one, s["t"] - one, s["t"], s["t"] + .1, s["t"] + .2, s["t"] + .27, s["t"] + .4, s["t"] + .6], f"#{s['i']}"))
        self.tidy("joins")
        with Page(self, .5) as p:
            for k in range(0, len(R), 4):
                sh = Image.new("RGB", (cols * w, len(R[k:k + 4]) * (h + 20)), "#15181f"); d = ImageDraw.Draw(sh)
                for y, L in enumerate(R[k:k + 4]):
                    P = []
                    for x, (t, text) in enumerate(L):
                        im = Image.open(io.BytesIO(p.picture(min(max(t, 0), last)))).convert("RGB").resize((w - 2, h), Image.LANCZOS); P.append(im); sh.paste(im, (x * w + 1, y * (h + 20) + 20)); d.text((x * w + 4, y * (h + 20) + 2), text.strip(), fill="#ffd92e", font=font)
                    if k + y > 1:  # how much of the picture changes from one to the next, before the flight and at its first picture
                        new = [sum(ImageChops.difference(u, v).convert("L").resize((100, 178)).histogram()[27:]) / 178 for u, v in ((P[0], P[1]), (P[1], P[2]))]
                        if new[1] > 6 and new[1] > 2.5 * new[0]: jump.append(f"flight into shot {fly[k + y - 2]['i']}: {new[1]:.0f} % of the picture jumps in its first picture ({new[0]:.0f} % just before)")
                f = self.out / f"joins-{k // 4 + 1}.jpg"; self.out.mkdir(exist_ok=True); sh.save(f, quality=90); print("->", f)
        print("\n".join(jump) if jump else "no flight begins with a jump"); print("Look at them: is the first picture sharp, does the last view stand still, does anybody or anything appear out of nothing?")

    def tidy(self, kind):  # sheets of the version before are gone at once, so that nobody judges them by mistake
        for f in self.out.glob(f"{kind}-*.jpg"): f.unlink(missing_ok=True)

    def strip(self, a):  # the finished film picture by picture: a flight, a whip, a shake or a run can only be judged there
        from PIL import Image, ImageDraw
        F = [f for f in (self.film, self.out / "preview.mp4") if f.exists()]; S = self.times(); w, h, cols, most = 150, 266, 10, 60
        if not F: sys.exit("there is no film yet: first render --half, sound, join --half")
        f = max(F, key=lambda f: f.stat().st_mtime); R = [tuple(float(v) for v in (x.split("-") * 2)[:2]) for x in a[0].split(",")] if a and a[0][0].isdigit() else [(max(0, s["t"] - (.2 if s["come"] in ("whip", "dive") else .07)), s["t"] + .6) for s in S if s["come"] in ("fly", "whip", "dive")] + [(q, q + .5) for q in self.info().get("shakes", [])]; P, font = [], label(12)
        for x, z in sorted(R):
            x, z = round(x * FPS) / FPS, max(z, x + .5 / FPS); d = subprocess.run([ffmpeg(), "-v", "error", "-nostdin", "-ss", f"{max(0, x - .005):.4f}", "-i", str(f), "-t", f"{z - x + .5 / FPS:.4f}", "-vf", f"scale={w}:{h}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE).stdout; b = w * h * 3
            P += [(x + i / FPS, Image.frombytes("RGB", (w, h), d[i * b:(i + 1) * b])) for i in range(len(d) // b)]
        if not P: sys.exit("no pictures at these seconds")
        self.tidy("strip"); print(f"{f.name}: {len(P)} pictures")
        for k in range(0, len(P), most):
            L = P[k:k + most]; sh = Image.new("RGB", (cols * (w + 2), -(-len(L) // cols) * (h + 15)), "#15181f"); d = ImageDraw.Draw(sh)
            for i, (t, im) in enumerate(L): x, y = i % cols * (w + 2), i // cols * (h + 15); sh.paste(im, (x, y + 14)); d.text((x + 2, y), f"{t:.2f}", fill="#ffd92e", font=font)
            g = self.out / f"strip-{k // most + 1}.jpg"; sh.save(g, quality=88); print("->", g)
        print("Look at them: a picture that is empty or half sharp in a whip, a face that is smeared for more than 0.3 s, a thing that is gone for one picture, something that jumps?")

    def check(self, a):
        k = self.opt(a, "--voice", 1.); other = None
        if k != 1: other = self.think("words", k); other = json.loads(other) if other else {"duration": self.words()["duration"] * k, "words": [{**w, "s": w["s"] * k, "e": w["e"] * k} for w in self.words()["words"]]}; print(f"as if the voice took {k:g} times as long, every second sentence faster than the others:")
        with Page(self, .25, other) as p: p.ask("async () => { await allSets(); return 1 }"); r = p.ask("() => inspect()"); L = p.ask("() => life()"); ch, dur, odd = p.info["chunks"], p.info["dur"], p.info["typos"]; W = (other or self.words())["words"]
        bad = [*odd]; d = [s["d"] for s in r]; T = sum(d); av = T / len(d); lo, hi = (1.2, 2) if T < 25 else (1.8, 3) if T < 45 else (2.1, 3); print(f"{len(r)} shots, {av:.1f} s on average (good: {lo:g} to {hi:g} s at this length), longest {max(d):.1f} s, camera moves {sum(s['speed'] * s['d'] for s in r) / T:.1f} pixels a picture")
        if av < lo: bad.append(f"too fast: {len(r)} shots in {T:.0f} s, at most {int(T / lo)}. Join two that tell the same thing")
        if av > hi + .05: bad.append(f"too slow: {len(r)} shots in {T:.0f} s, at least {int(T / hi) + 1}")
        for s in r:
            n = f"shot {s['i']} ({s['say'][:30]})"
            if s["d"] > 5.5: bad.append(f"{n}: {s['d']:.1f} s is long, change the camera or cut")
            if s["d"] < .6: bad.append(f"{n}: only {s['d']:.2f} s")
            if s["still"] > .35: bad.append(f"{n}: the camera stands still {s['still']:.0%} of the time")
            if s["underCaption"] > .3: bad.append(f"{n}: a face is under the caption {s['underCaption']:.0%} of the time")
            if s["behind"] > (.45 if s["by"] and all("own hand" in b for b in s["by"]) else .25): bad.append(f"{n}: a face that matters is hidden {s['behind']:.0%} of the time: {', '.join(s['by'])}" + (". A gag? Then the thing sinks before the word that belongs to the face" if "own hand" in "".join(s["by"]) else ""))
            if s["crowd"] > 3 and s["crowdHidden"] > .55: print(f"  look  {n}: {s['crowdHidden']:.0%} of the faces in the crowd are hidden. Meant? If not: pull the rows apart or lift the camera")
            if s["smeared"] >= .4: bad.append(f"{n}: the face of {' and '.join(s['who'])} is smeared for {s['smeared']:.1f} s, the camera flies past it. Let the camera stand or go slower there")
            for q in s["lips"]: (bad.append if q["sec"] >= .8 else lambda m: print("  look  " + m))(f"{n}: {q['k']} for {q['sec']:.1f} s. The mouth carries the face: hold the thing lower or further out")
            for q in s["unseen"] if s["crowd"] < 4 else []: print(f"  look  {n}: {q}, nearly all the time. Give this one a free place or leave it out")
            for q in s["jumps"]:
                if q["share"] > .05 and q["speed"] < 60 or q["share"] > .08 and q["speed"] < 120: bad.append(f"{n}: at {q['T']:.2f}, {q['where']} of the flight, {q['share']:.0%} of the picture change at once and the camera is slow enough to see it" + (": " + ", ".join(q["who"][:3]) if q["who"] else " (a thing of the place, or somebody's pose)") + ". Let it come or go by a movement of its own, or stand still through the flight")
            for q in s["onWriting"]: (bad.append if q["last"] else lambda m: print("  look  " + m))(f"{n}: the caption lies on the writing \"{q['text'][:30]}\" for {q['sec']:.1f} s" + (", and those are the last words of the film" if q["last"] else "") + ". Move the camera or the paper until a plain stripe is there")
            for q in {x: 1 for x in s["short"] if s["short"].count(x) < 3}:
                if not any(q in r[j]["texts"] for j in (s["i"] - 1, s["i"] + 1) if 0 <= j < len(r)): print(f"  look  {n}: \"{q[:40]}\" is in the picture for less than half a second. Nobody reads that")
            for w in s["words"]: bad.append(f"{n}: \"{w['text'][:40]}\" can never be read whole for 0.4 s: " + {"cap": "it lies under the caption, keep it above 0.64 of the height", "hid": "something stands before it", "out": "the edge of the picture cuts it"}[w["why"]])
            for c in s["cuts"]: print(f"  look  {n}: something goes through {c['id']} {c['y']} m above the feet. Meant (bath, grave, window sill)? If not: a person is a flat card, move it 0.15 m before or behind the table")
            if s.get("samePlace"): print(f"  hint  {n}: dissolve inside the same place, the model flies there (come: 'fly')")
            if s["outside"] > .5: bad.append(f"{n}: a face is outside the picture {s['outside']:.0%} of the time (put minor: true on figures that may be cut)")
        two = [str(s["i"]) for s in r if s["pair"]]; rest, need = r[-1]["rest"], 1.2 if T > 25 else .6
        if len(two) > 2 and len(two) > len(r) / 4: bad.append(f"{len(two)} of {len(r)} shots have the same build, two people side by side at eye height (shots {' '.join(two)}): show some over the shoulder, from below, from above, or one face alone")
        if rest < need: bad.append(f"the last view stands still for only {rest:.1f} s, it needs {need:g}: let the camera land before the last word, or write rest: {max(0, dur - W[-1]['e']) + need - rest:.2f} behind title in film({{ ... }}) (seconds after the last word), then sound again")
        if sum(len(c["text"].split()) for c in ch) != len(W): bad.append("not every word has a caption")
        print(f"life: {L['faces']:.1f} changes of face a second (our examples: 1.4 and 2.6), {L['sfx']:.1f} sounds a shot (4.6 and 3.6), special pictures: {', '.join(L['special']) or 'none'}"); dull = [str(s["i"]) for s in L["shots"] if s["people"] and s["faces"] < .5 and s["d"] > 1]
        if L["faces"] < 1.2: bad.append("the people hardly act: a face that matters changes about every half second" + (f", nothing happens in the faces of shots {' '.join(dull)}" if dull else ""))
        if L["sfx"] < 3: bad.append("too few sounds: every movement that one sees is heard, three to five in a shot")
        if len(L["special"]) < (1 if sum(d) < 25 else 3): bad.append("too few of the ten special pictures (docs/SHOTS.md): a clip under 25 s needs one or two, a longer one at least three")
        fast = len(W) / max(.1, dur); print(f"{len(W)} words, {fast:.1f} a second (the model: 3.4 to 4.2)")
        print("\n".join(bad) if bad else "nothing found"); return bad

    def sound(self, a):
        i = self.info(); self.out.mkdir(exist_ok=True); ev = self.out / "events.json"; ev.write_text(json.dumps(i["events"], indent=0), "utf8"); m = i["music"]; mood = self.opt(a, "--music", m.get("mood", "sly")); mu = self.out / "music.wav"
        run(PY, HERE / "sound.py", "music", f"{i['dur']:.3f}", mu, "--mood", mood, *(["--marks", ",".join(str(x) for x in m["marks"])] if m.get("marks") else [])); run(PY, HERE / "sound.py", "mix", self.voice(), mu, ev, self.out / "mix.wav"); print(f"{len(i['events'])} sounds, music: {mood}"); run(PY, HERE / "sound.py", "check", self.out / "mix.wav", self.voice(), ev)

    def keys(self, S):  # what every shot depends on: its own text, its places, and everything that several share (what stands above film({ ... }), people and things in sets.js, the engine)
        import hashlib
        t = lambda f: f.read_text("utf8") if f.exists() else ""; own, rest, now = {}, [t(self.dir / "film.js").split("film({")[0]], None
        for x in t(self.dir / "sets.js").split("\n"):  # SETS.name = { ... } from the first column to the line that closes it belongs to that place alone, everything else to all
            m = re.match(r"SETS(?:\.(\w+)|\[['\"](\w+)['\"]\])\s*=", x)
            if m: now = m[1] or m[2]
            elif x[:1] not in ("", " ", "\t", "}"): now = None
            if now: own[now] = own.get(now, "") + x + "\n"
            else: rest.append(x)
            if x[:1] == "}" or now and x.rstrip().endswith("};") and m: now = None
        named = lambda q: {a or b for a, b in re.findall(r"SETS(?:\.(\w+)|\[['\"](\w+)['\"]\])", q)}; rest = "\n".join(rest); base = rest + "".join(t(f) for f in sorted(HERE.glob("*.js"))); out = {}
        for s in S:
            todo, seen = {*s.get("uses", own), *named(rest)}, set()
            while todo: n = todo.pop(); seen.add(n); todo |= named(own.get(n, "")) - seen
            out[s["i"]] = s.get("key", "") + hashlib.md5((base + "".join(own.get(n, "") for n in sorted(seen))).encode()).hexdigest()[:10]
        return out

    def render(self, a):
        S = self.times(); half = "--half" in a; what = next((x for x in a if not x.startswith("--")), "all"); todo = [s for s in S if what == "all" or any(int(x.split("-")[0]) <= s["i"] <= int(x.split("-")[-1]) for x in what.split(","))]; box = self.out / ("shots-half" if half else "shots"); box.mkdir(parents=True, exist_ok=True); K = self.keys(S); kf = lambda s: box / f"{s['i']:02d}.key"
        if "--again" not in a: todo = [s for s in todo if not (box / f"{s['i']:02d}.mp4").exists() or not kf(s).exists() or kf(s).read_text() != K[s["i"]]]  # only new and changed shots
        if not todo: return print("every shot is finished")
        n = sum(round(s["end"] * FPS) - round(s["t"] * FPS) for s in todo); sp = speed(); k = "half" if half else "full"; print(f"{len(todo)} shots, {n} pictures" + (f", about {sp[k] * n / 60 + 1:.0f} minutes on this computer" if k in sp else "")); done, D, fails, p = 0, [], 0, None  # D: seconds for each picture. The middle one counts, so that a computer that slept in between does not spoil the forecast
        try:
            while todo:
                s = todo[0]; f0, f1 = round(s["t"] * FPS), round(s["end"] * FPS); tmp = box / f"{s['i']:02d}.part.mp4"; ff = None
                try:
                    if not p: p = Page(self, .5 if half else 1)
                    ff = subprocess.Popen([ffmpeg(), "-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", str(FPS), "-i", "-", *ENC, "-video_track_timescale", "15360", "-threads", "2", str(tmp)], stdin=subprocess.PIPE)
                    for f in range(f0, f1): t0 = time.time(); ff.stdin.write(p.picture(f / FPS)); D.append(time.time() - t0)
                    ff.stdin.close(); ff.wait(); tmp.replace(box / f"{s['i']:02d}.mp4"); kf(s).write_text(K[s["i"]]); done += f1 - f0; todo.pop(0); e = sorted(D)[len(D) // 2]; print(f"shot {s['i']:2} done, {e:.2f}s a picture, {len(todo)} shots left, about {e * (n - done) / 60:.0f} min")
                except (RuntimeError, OSError, Exception) as e:
                    if ff: ff.kill()
                    if isinstance(e, KeyboardInterrupt): raise
                    fails += 1; print(f"shot {s['i']}: {str(e)[:500]}"); p and p.close(); p = None
                    if fails > 3 or "GL" not in str(e) and "closed" not in str(e) and "crash" not in str(e).lower(): sys.exit("render stopped")
                    time.sleep(3)
        finally: p and p.close()
        if done > 60: speed({k: round(sorted(D)[len(D) // 2] * 1.05, 3)})

    def join(self, a):
        S = self.times(); half = "--half" in a; box = self.out / ("shots-half" if half else "shots"); L = [box / f"{s['i']:02d}.mp4" for s in S]; gone = [f.name for f in L if not f.exists()]
        if gone: sys.exit("shots are missing: " + " ".join(gone))
        K = self.keys(S); old = [str(s["i"]) for s in S if not (box / f"{s['i']:02d}.key").exists() or (box / f"{s['i']:02d}.key").read_text() != K[s["i"]]]
        if old: print("CAREFUL: the film file was changed after these shots were rendered: " + " ".join(old) + "   (render makes only them again)")
        lst = self.out / "list.txt"; lst.write_text("".join("file '" + f.as_posix().replace("'", "'\\''") + "'\n" for f in L), "utf8"); mix = self.out / "mix.wav"; out = self.out / "preview.mp4" if half else self.film
        run("ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", lst, *(["-i", mix, "-c:a", "aac", "-b:a", "256k", "-af", "apad", "-t", f"{sum(round(s['end'] * FPS) - round(s['t'] * FPS) for s in S) / FPS:.4f}"] if mix.exists() else []), "-c:v", "copy", "-movflags", "+faststart", out); print(f"{out}: {out.stat().st_size / 1e6:.1f} MB" + ("" if mix.exists() else ", WITHOUT sound: the step sound is missing"))

    def final(self, a):
        half = "--half" in a; f = self.out / "preview.mp4" if half else self.film; S = self.times()
        if not f.exists(): sys.exit(f"{f.name} is not there yet: first render{' --half' if half else ''}, then join{' --half' if half else ''}" + ("" if half or not (self.out / 'preview.mp4').exists() else "   (for the small preview: final --half)"))
        i = probe(f); au, sec, bad = i["audio"], i["sec"], []; print(f"{f.name}: {i['w']}x{i['h']}, {i['fps']:g} pictures a second, {sec:.2f} s, {f.stat().st_size / 1e6:.1f} MB")
        if (i["w"], i["h"]) != ((540, 960) if half else (1080, 1920)): bad.append("wrong size")
        want = sum(round(s["end"] * FPS) - round(s["t"] * FPS) for s in S); n = count(f)
        if n and abs(n - want) > 1: bad.append(f"{n} pictures instead of {want}")
        if not au: bad.append("no sound")
        if abs(sec - S[-1]["end"]) > .15: bad.append(f"length {sec:.2f} instead of {S[-1]['end']:.2f}")
        t = run("ffmpeg", "-nostdin", "-i", f, "-vf", "scale=270:-2,freezedetect=n=0.0015:d=0.5,blackdetect=d=0.05:pix_th=0.04", "-af", "loudnorm=print_format=json", "-f", "null", "-", quiet=True) if au else ""
        for k, w in (("freeze_start", "the picture stands still from"), ("black_start", "black picture from")): bad += [f"{w} {x}s" for x in re.findall(k + r": ?([\d.]+)", t)]
        q = re.findall(r'"(input_i|input_tp)" : "([-\d.inf]+)"', t); print("loudness", ", ".join(f"{k[6:]} {v}" for k, v in q), "(wanted: about -14, peak under -1)")
        self.out.mkdir(exist_ok=True); run("ffmpeg", "-nostdin", "-v", "error", "-y", "-i", f, "-vf", f"fps=32/{sec:.2f},scale=200:-2:flags=area,tile=8x4", "-frames:v", "1", "-q:v", "3", self.out / "final.jpg"); print("-> look at", self.out / "final.jpg"); print("\n".join(bad) if bad else "everything in order"); sys.exit(1 if bad else 0)

    def all(self, a): self.sound(a); self.render(["all"]); self.join([]); self.final([])


def speed(new=None):  # seconds for one picture on this computer, measured by every render: { half, full }
    f = HOME / "speed.json"
    try: d = json.loads(f.read_text())
    except (OSError, ValueError): d = {}
    if new and HOME.exists(): f.write_text(json.dumps({**d, **new}))
    return {**d, **(new or {})}


def align(audio, script, out):  # the spelling comes from the script, the time from the voice
    import difflib, vosk
    num = {str(i): w for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve".split())}; key = lambda w: (lambda k: num.get(k, k))(re.sub(r"[^a-z0-9']", "", w.lower().replace("’", "'")))
    pcm = subprocess.run([ffmpeg(), "-v", "error", "-i", str(audio), "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], stdout=subprocess.PIPE, check=True).stdout; dur = len(pcm) / 32000; rec = vosk.KaldiRecognizer(listener(), 16000); rec.SetWords(True); heard = []
    for i in range(0, len(pcm), 8000):
        if rec.AcceptWaveform(pcm[i:i + 8000]): heard += json.loads(rec.Result()).get("result", [])
    heard += json.loads(rec.FinalResult()).get("result", []); said = [w for w in re.split(r"[\s—–]+", pathlib.Path(script).read_text("utf8")) if re.search(r"\w", w)]; A, B = [key(w) for w in said], [key(h["word"]) for h in heard]; T = [None] * len(said); M = difflib.SequenceMatcher(None, A, B, autojunk=False)
    for op, i0, i1, j0, j1 in M.get_opcodes():
        if op == "equal" or op == "replace" and i1 - i0 == j1 - j0:
            for k in range(i1 - i0): T[i0 + k] = (heard[j0 + k]["start"], heard[j0 + k]["end"])
        elif op == "replace":
            s, e, n, c = heard[j0]["start"], heard[j1 - 1]["end"], [len(A[k]) + 1 for k in range(i0, i1)], 0
            for k in range(i0, i1): x = (e - s) * n[k - i0] / sum(n); T[k] = (s + c, s + c + x); c += x
    lost = [i for i, x in enumerate(T) if x is None]; i = 0
    while i < len(T):
        if T[i] is None:
            j = i
            while j < len(T) and T[j] is None: j += 1
            s, e = T[i - 1][1] if i else 0.0, T[j][0] if j < len(T) else dur
            for k in range(i, j): T[k] = (s + (e - s) * (k - i) / (j - i), s + (e - s) * (k - i + 1) / (j - i))
            i = j
        else: i += 1
    W = [{"w": w, "s": round(s, 3), "e": round(e, 3)} for w, (s, e) in zip(said, T)]; hit = sum(m.size for m in M.get_matching_blocks())
    if any(W[k]["s"] < W[k - 1]["s"] for k in range(1, len(W))): sys.exit("the times run backwards: script and voice do not belong together")
    pathlib.Path(out).write_text(json.dumps({"duration": round(dur, 3), "words": W}, ensure_ascii=False, indent=0), "utf8"); print(f"{len(said)} words, {100 * hit / len(said):.0f}% heard exactly, {len(lost)} placed by guess, {dur:.2f} s, {len(said) / dur:.1f} words a second")


if __name__ == "__main__":
    if sys.argv[1:2] == ["names"]: n = node(); sys.exit(subprocess.call([n, *(["--permission", "--allow-fs-read=*"] if "driver" in n else []), str(HERE / "names.js"), *sys.argv[2:]]))  # may read, but not write or start anything: the places of a clip are a program
    if len(sys.argv) < 3: sys.exit(__doc__)
    c, step = Clip(sys.argv[1]), sys.argv[2]; go = getattr(c, {"words": "words_", "voice": "voice_"}.get(step, step), None)
    if step not in "new pc tags voice take draft words plan where look sheets joins check strip sound render join final all".split(): sys.exit(__doc__)
    try: go(sys.argv[3:])
    except RuntimeError as e: sys.exit("ERROR " + str(e))
