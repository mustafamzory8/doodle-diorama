"""The narrator: tags, the real voice from ElevenLabs, choosing the better take, the pace. make.py calls it (steps tags, voice, take, draft).

  tags   script.txt -> voice.txt: the same words with audio tags, one feeling for each part of the story (auto-tag)
  voice  voice.txt -> two takes of the narrator
  take   measures finished takes (every word understood? how lively? how fast?), picks the better one, takes out the pauses, brings it to the pace of the style"""
import base64, json, math, os, pathlib, re, shutil, subprocess, sys, urllib.error, urllib.request
import numpy as np
from computer import HOME, MAC, WIN, ffmpeg
SR = 48000; VOICE, NAME, SPEAKER = "c6SfcYrb2t09NHXiT80T", "Jarnathan", "eleven_v4"; KEYFILE = HOME / "elevenlabs-key.txt"

# ---------- tags ----------
CUES = [("amused", r"laugh|joke|funny|ridicul|pardon|proud|applau|cheer|party|prank|silly|absurd|famous|loved|happy|won\b"),
        ("mischievously", r"stole|steal|\btook\b|\bsold\b|\bsell|trick|fake|\blie[ds]?\b|\bhid|secret|sneak|pretend|forge|cheat|\bbet\b|swap|disguis|invent"),
        ("serious", r"\bdie[ds]?\b|dead|death|kill|poison|\bwar\b|prison|jail|burn|drown|storm|bomb|blood|curse|danger|alone|vanish|disappear|starv|sick|plague|buried"),
        ("excited", r"sudden|explod|\bran\b|\brun|scream|crash|chase|rush|flew|jump|million|thousand")]
TURN = r"^(you see|turns out|it turns out|as it turned out|the truth|the reason|the secret|because|here'?s (the|why|how)|what (they|he|she|nobody|no one)|that'?s because|see,)"
SMALL = set("a an the and or but so of to in on at by for from with without into onto over under up down out off it its he she they them him her his their this that these those is are was were be been had has have did do does not no as if then than there here who whom whose which what when where why how you your we our i me my again too also just only even still ever never all any some one own once about".split())


def tag(script):  # the auto-tag: a tag stays until the next one, so a new one comes only where the telling changes
    S = [m[0].strip() for m in re.finditer(r"\S.*?(?:[.!?\u2026]+[\"\u201d\u2019')]*(?=\s)|$)", script.strip(), re.S)]; out = []; now, since, last, back = "excited", 0, len(S) - 1, ""
    def loud(x):  # the last word that carries meaning
        W = x.split(); C = [j for j, w in enumerate(W) if w.endswith(",") and j >= 3]; W, rest = (W[:C[0] + 1], W[C[0] + 1:]) if C and x is S[0] else (W, []); k = next((k for k in range(len(W) - 1, -1, -1) if re.sub(r"[^a-z']", "", W[k].lower()) not in SMALL and re.search("[a-z]{3}", W[k].lower())), None)
        if k is not None: W[k] = re.sub(r"[A-Za-z]+", lambda m: m[0].upper(), W[k], count=1)
        return " ".join(W + rest)
    for i, x in enumerate(S):
        low = x.lower().replace("\u2019", "'"); n = len(x.split()); want = None
        once = "whispers" if re.search(r"whisper|in a low voice", low) else "curious" if re.match("[\"\u201c]", x) and "?" in x else ""  # only for this sentence, then back
        if i == 0: want = "excited"
        elif once and i != last: want = once
        elif i == last: want = "dramatically" if now in ("serious", "conspiratorially", "excited", "mischievously") else "deadpan"
        elif re.search(TURN, low): want = "conspiratorially"
        elif re.search(r"^(but|and|then) (nothing|nobody|no one|it worked|it did not|it didn't)", low) and n < 9: want = "deadpan"
        elif since >= 12: want = next((k for k, r in CUES if re.search(r, low)), None)
        if not want and since >= 26: want = "excited" if now != "excited" else "amused"  # nobody tells for so long in one mood
        said = " ".join(S[:i]); inside = said.count('"') % 2 or said.count("\u201c") > said.count("\u201d")  # still the same person who speaks
        if back and not want and not inside: want, back = back, ""
        t = "[excited] [speaking quickly] " if i == 0 else f"[{want}] " if want and want != now else ""
        if once and want == once: back = back or now
        elif want: back = ""
        if t: now, since = want, 0
        since += n; out.append(t + (loud(x) if i in (0, last) else x))
    return "\n".join(out)


def plain(t): return re.sub(r"\s+", " ", re.sub(r"\[[^\]]*\]", " ", t)).strip()


def differs(tagged, script):  # "" when both say the same words
    k = lambda t: re.sub(r"[^\w' *]", " ", re.sub(r"/[^/\n]+/", " * ", t.lower().replace("\u2019", "'"))).split(); A, B = k(plain(tagged)), k(script)  # * = a word written in sounds, /ˈkøːpənɪk/
    if len(A) == len(B) and all(a in (b, "*") for a, b in zip(A, B)): return ""
    j = next((j for j, (a, b) in enumerate(zip(A, B)) if a not in (b, "*")), min(len(A), len(B))); return f"voice.txt: ... {' '.join(A[max(0, j - 3):j + 4])} ...   script.txt: ... {' '.join(B[max(0, j - 3):j + 4])} ..."


def price(text, n=2):  # measured: half a credit for every letter, sign and tag of voice.txt and for every take
    c = len(text); return f"voice.txt has {c} characters: {n} takes cost about {round(c * n / 2, -1):.0f} credits through the ElevenLabs connector, up to twice as many with an API key"


# ---------- the real voice ----------
def key():
    k = os.environ.get("ELEVENLABS_API_KEY") or os.environ.get("XI_API_KEY") or ""
    if not k and KEYFILE.exists(): b = KEYFILE.read_bytes(); k = b.decode("utf-16" if b[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig", "replace")
    m = re.search(r"[A-Za-z0-9_-]{20,}", k); return m[0] if m else ""  # only the key itself: other lines of the file can never land in a message


def speak(text, box, n=2, voice=VOICE):  # n takes of the tagged text; [] when there is no key
    if not key():
        print(f"""No ElevenLabs key on this computer. Get the voice through the ElevenLabs connector of Claude (plugin or connector "ElevenLabs"), these are the exact values:
  tool       creative_generate_speech
  voice_id   {voice}{f'   ({NAME} - Confident and Versatile, from the voice library)' if voice == VOICE else ''}
  model_id   {SPEAKER}
  prompt     the text of voice.txt, tags included
  generations_count {n}
1. The price first: the same call with estimate_only true costs nothing. Tell the user, wait for the yes.
2. Call it once: every further call is charged again. It returns flow_id and session_ids.
3. creative_get_flow_run_status (flow_id, session_ids) until all_completed; it gives the generation ids.
4. creative_get_generations (flow_id, generation_ids) gives a full_res_url for each take, valid for about two hours. Put them in quotes, they contain &:
     make.py FOLDER take "ADDRESS1" "ADDRESS2"
The tool is not there? The user signs in once: /mcp, elevenlabs, Authenticate, or in a terminal:  claude mcp login plugin:doodle-diorama:elevenlabs   and then a new session.
{NAME} is a voice of the library and needs a paid ElevenLabs plan, Starter is enough.""")
        return []
    box.mkdir(exist_ok=True); out = []
    for i in range(1, n + 1):
        body = json.dumps({"text": text, "model_id": SPEAKER, "language_code": "en", "voice_settings": {"stability": .5, "similarity_boost": .75, "clone_strength": 0}, "seed": 1000 + 7 * i}).encode(); q = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128", body, {"xi-api-key": key(), "Content-Type": "application/json", "Accept": "audio/mpeg"})
        try: data = urllib.request.urlopen(q, timeout=180).read()
        except urllib.error.HTTPError as e:
            t = e.read().decode("utf8", "replace")
            try: d = json.loads(t)["detail"]; d = d[0] if isinstance(d, list) else d; code = str(d.get("code") or d.get("status") or d.get("type") or ""); t = str(d.get("message") or d.get("msg") or t)
            except Exception: code = ""
            why = "no credits left, or the limit of this key is reached" if re.search("credit|quota", code) else {401: "the key is wrong, or it has no right for text to speech", 402: f"{NAME} is a voice of the library: through the API it needs a paid plan (Starter is enough)", 403: "this account may not use the voice or the model", 404: f"the voice is not there any more: search {NAME} in the voice library", 429: "too many requests at once, try again in a minute"}.get(e.code, "")
            sys.exit(f"ElevenLabs says {e.code} {code}. {why}\n{t[:300]}")
        except urllib.error.URLError as e: sys.exit(f"no connection to ElevenLabs: {e.reason}")
        f = free(box); f.write_bytes(data); out.append(f); print(f"{f.name}: {len(data) / 1000:.0f} KB")
    return out


def free(box): return next(f for i in range(1, 999) if not (f := box / f"take-{i}.mp3").exists())  # a take cost credits: never write over one


def fetch(url, box, i):  # a finished take from the connector
    if not url.lower().startswith("https://"): sys.exit("only addresses with https are loaded")
    box.mkdir(exist_ok=True); f = free(box); part = f.with_suffix(".part")
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=120) as r, open(part, "wb") as o: shutil.copyfileobj(r, o)
        part.replace(f)
    except urllib.error.HTTPError as e: sys.exit(f"the address of take {i} is not valid any more ({e.code}): ask the connector for the finished takes again (creative_get_generations), nothing has to be generated again")
    except OSError as e: sys.exit(f"take {i} could not be loaded ({e}). An address is valid for about two hours and must stand in quotes, it contains &.")
    return f


# ---------- without a real voice ----------
def computer(text, out):  # the free voice of this computer, False when there is none
    t = re.sub("[\u2018\u2019\u201a\u201b]", "'", text)
    try:
        if WIN: q = t.replace("'", "''"); o = re.sub("(['\u2018\u2019\u201a\u201b])", r"\1\1", str(out)); r = subprocess.run(["powershell", "-NoProfile", "-Command", f"Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $v = $s.GetInstalledVoices() | Where-Object {{ $_.VoiceInfo.Culture.Name -like 'en*' }} | Select-Object -First 1; if (-not $v) {{ exit 3 }}; $s.SelectVoice($v.VoiceInfo.Name); $s.Rate = 1; $s.SetOutputToWaveFile('{o}'); $s.Speak('{q}'); $s.Dispose()"])
        elif MAC: r = subprocess.run(["say", "-v", "Samantha", "-r", "200", "--data-format=LEI16@44100", "-o", str(out), t]); r = r if not r.returncode else subprocess.run(["say", "-r", "200", "--data-format=LEI16@44100", "-o", str(out), t])
        else:
            e = shutil.which("espeak-ng") or shutil.which("espeak")
            if not e: return False
            r = subprocess.run([e, "-v", "en-us", "-s", "180", "-w", str(out), t])
        return r.returncode == 0 and pathlib.Path(out).exists() and pathlib.Path(out).stat().st_size > 9999
    except OSError: return False


def tones(text, out, speed=3.75):  # a quiet hum for every word, as long as the word would be
    W = text.split(); L = np.array([.09 + .042 * len(re.sub(r"\W", "", w)) + (.1 if re.search(r"[.!?,]$", w) else 0) for w in W]); L *= len(W) / speed / L.sum(); y = []
    for i, d in enumerate(L): n = int(d * SR); t = np.arange(n) / SR; y.append(.16 * np.sin(2 * np.pi * (150 + 45 * math.sin(i * 1.7)) * t) * np.minimum(1, np.minimum(t / .02, np.maximum(0, (d * .82 - t) / .03))))
    write(out, np.concatenate([*y, np.zeros(int(.3 * SR))]).astype(np.float32)); e = np.cumsum(L); return [{"w": w, "s": round(float(b - d), 3), "e": round(float(b - d * .18), 3)} for w, b, d in zip(W, e, L)]


# ---------- pace and choice ----------
def read(f, sr=SR):
    p = subprocess.run([ffmpeg(), "-nostdin", "-v", "error", "-i", str(f), "-vn", "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"], stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if p.returncode or not p.stdout: sys.exit(f"cannot read {f}: {p.stderr.decode(errors='replace')[-300:]}")
    return np.frombuffer(p.stdout, np.float32).copy()


def loud(x, sr=SR, hop=.01):  # loudness of every hundredth of a second in dB
    n = int(sr * hop); k = len(x) // n; return 20 * np.log10(np.sqrt((x[:k * n].reshape(k, n) ** 2).mean(1)) + 1e-6)


def tighten(x, keep=.1, sr=SR):  # no silence longer than keep seconds; the start is cut to the first sound
    L = loud(x, sr); top = np.percentile(L, 95); quiet = L < max(top - 34, -52); n = int(sr * .01); on = np.flatnonzero(~quiet)
    if not len(on): sys.exit("the voice is silent")
    a, b = max(0, on[0] - 2), min(len(L), on[-1] + 6); edge = np.flatnonzero(np.diff(np.concatenate([[0], quiet[a:b].astype(np.int8), [0]]))) + a; out, at, f = [], a * n, int(sr * .006); cut = 0.
    for s, e in zip(edge[::2], edge[1::2]):
        if (e - s) * .01 <= keep + .02: continue
        h = int(keep * sr / 2); out.append(x[at:s * n + h]); at = e * n - h; cut += (e - s) * .01 - keep
    out.append(x[at:b * n]); y = out[0]; ramp = np.linspace(0, 1, f, dtype=np.float32)
    for p in out[1:]: p = p.copy(); y[-f:] = y[-f:] * (1 - ramp) + p[:f] * ramp; y = np.concatenate([y, p[f:]])
    return y, cut


def stretch(src, out, k):  # faster without a higher voice
    has = "rubberband" in subprocess.run([ffmpeg(), "-hide_banner", "-filters"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL).stdout.decode(errors="replace")
    subprocess.run([ffmpeg(), "-nostdin", "-v", "error", "-y", "-i", str(src), "-af", (f"rubberband=tempo={k:.4f}:formant=preserved:pitchq=quality" if has else f"atempo={k:.4f}") + ",apad=pad_dur=0.32", "-ar", str(SR), "-c:a", "pcm_s16le", str(out)], check=True)


def write(f, y):
    import wave
    with wave.open(str(f), "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(y, -1, 1) * 32767).astype("<i2").tobytes())


def pace(src, out, words, want=3.75, most=1.16, least=.94, keep=.1):
    y, cut = tighten(read(src), keep); sec = len(y) / SR; k = min(most, max(least, want * sec / words)); tmp = pathlib.Path(out).with_name("voice-cut.wav"); write(tmp, y); stretch(tmp, out, k); tmp.unlink()
    print(f"{pathlib.Path(src).name}: {cut:.1f} s of pauses taken out, {k:.2f} times as fast, now {sec / k:.1f} s = {words * k / sec:.1f} words a second")


def pitch(x, sr=16000):  # height of the voice, 50 times a second, 0 where nothing is sung
    n, h = 800, 320; K = max(0, (len(x) - n) // h); out = np.zeros(K); i = np.arange(n) + h * np.arange(K)[:, None]; w = x[i] * np.hanning(n); a = np.fft.irfft(np.abs(np.fft.rfft(w, 2048)) ** 2)[:, :sr // 65]; lo = sr // 330
    k = lo + a[:, lo:].argmax(1); good = (a[np.arange(K), k] > .42 * a[:, 0]) & (np.sqrt((x[i] ** 2).mean(1)) > .012); return np.where(good, sr / k, out)


def measure(f, script, model):  # what can be known about a take without ears
    import difflib, vosk
    x = read(f, 16000); vosk.SetLogLevel(-1); r = vosk.KaldiRecognizer(model, 16000); r.SetWords(True); b = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes(); got = []
    for i in range(0, len(b), 16000):
        if r.AcceptWaveform(b[i:i + 16000]): got += json.loads(r.Result()).get("result", [])
    got += json.loads(r.FinalResult()).get("result", []); key = lambda t: [q for q in (re.sub(r"[^a-z0-9']", "", w.lower().replace("\u2019", "'")) for w in re.split(r"[\s\u2014\u2013-]+", t)) if q]; A, B = key(script), [g["word"] for g in got]; M = difflib.SequenceMatcher(None, A, B, autojunk=False)
    miss = [" ".join(A[i0:i1]) + (" -> " + " ".join(B[j0:j1]) if j1 > j0 else "") for op, i0, i1, j0, j1 in M.get_opcodes() if op != "equal"]; p = pitch(x); p = p[p > 0]; st = 12 * np.log2(p / np.median(p)) if len(p) else np.zeros(1); L = loud(x, 16000); L = L[L > np.percentile(L, 95) - 34]
    return {"file": str(f), "sec": len(x) / 16000, "words": len(A), "heard": sum(m.size for m in M.get_matching_blocks()) / max(1, len(A)), "miss": miss, "life": float(np.percentile(st, 90) - np.percentile(st, 10)), "range": float(np.percentile(L, 95) - np.percentile(L, 20))}


def takes(files, script, model):  # table, best one first
    R = [measure(f, script, model) for f in files]
    for r in R: r["points"] = 100 * r["heard"] + min(r["life"], 14) * .7 - 3 * max(0, abs(r["words"] / r["sec"] - 3.4) - .5)
    for r in R: print(f"{pathlib.Path(r['file']).name}: {r['sec']:.1f} s, {r['words'] / r['sec']:.1f} words a second, {100 * r['heard']:.0f}% understood, voice moves {r['life']:.0f} half tones, {r['points']:.0f} points" + (f"\n    not understood: {'; '.join(r['miss'][:8])}" if r["miss"] else ""))
    return sorted(R, key=lambda r: -r["points"])
