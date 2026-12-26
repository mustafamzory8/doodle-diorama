"""Test pictures. Only one hidden browser runs at a time on this computer: snap.py waits for its turn by itself.

python snap.py OUT.jpg FILE.js [FILE.js ...] [--only a,b] [--scale .5] [--n 4] [--cols 4] [--w 400]
  FILE.js fill SCENES (rendered) or SHEETS (flat drawings), see the end of stage.js. All parts of the kit, the ready places too, are loaded before them.
  --place throne,road   instead of files: every camera of these ready places (or of places in FILE.js) with people on the marks. --look night = its other light
  --only names of scenes, --scale 1 = 1080x1920, --n passes for each picture (1 = quick and rough), --cols and --w: how the pictures are laid out
Prints build time, time for each picture, corners of the place and every error of the browser."""
import base64, io, json, os, pathlib, re, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent)); from computer import HERE, Turn, bake, browser, cache, label, own_python
if __name__ == "__main__": own_python()
from PIL import Image, ImageDraw
# letters of Windows, and the free ones in fonts/ that take their place where a computer does not have them (Mac, Linux): name, file, weights
LETTERS = [["Arial Black", "ArchivoBlack-Regular.ttf", "100 900"], ["Arial", "Arimo.ttf", "400 700"], ["Impact", "Anton-Regular.ttf", "100 900"], ["Bahnschrift Condensed", "BarlowCondensed-Bold.ttf", "100 900"], ["Georgia", "Gelasio.ttf", "400 700"], ["Segoe Print", "Kalam-Regular.ttf", "100 900"], ["Courier New", "CourierPrime-Bold.ttf", "100 900"]]
ADD = """async list => { const c = document.createElement('canvas').getContext('2d'), wide = f => { c.font = f; return c.measureText('mmmMMWWwwiill@#&1234567890').width; }, has = n => ['monospace', 'serif'].every(b => Math.abs(wide(`40px "${n}", ${b}`) - wide(`40px ${b}`)) > .5), there = {}, got = []; for (const [n] of list) there[n] = there[n] ?? has(n);
  for (const [n, file, weight] of list) if (!there[n] || window.FREE_LETTERS) { const F = new FontFace(n, `url(http://doodle.local/fonts/${file})`, { weight }); await F.load(); document.fonts.add(F); got.push(n); } return got; }"""


def serve(page, files=()):  # the page lives at http://doodle.local and gets everything from the disk
    extra = {pathlib.Path(f).name: pathlib.Path(f) for f in files}
    def answer(route):
        p = route.request.url.split("doodle.local", 1)[1].split("?")[0]
        try:
            if p in ("/", "/index.html"): return route.fulfill(body="<!doctype html><meta charset=utf-8><title>stage</title><body></body>", content_type="text/html")
            if p == "/names.json": return route.fulfill(body=(cache() / "names.json").read_text("utf8"), content_type="application/json")
            if p.startswith("/mat/"): return route.fulfill(body=next(cache().glob(p[5:] + "-*.bin")).read_bytes(), content_type="application/octet-stream")
            if p.startswith("/fonts/") and (HERE / "fonts" / pathlib.Path(p).name).exists(): return route.fulfill(body=(HERE / "fonts" / pathlib.Path(p).name).read_bytes(), content_type="font/ttf")
            if p[1:] in extra: return route.fulfill(body=extra[p[1:]].read_bytes())
        except StopIteration: pass
        return route.fulfill(status=404, body="not here: " + p)
    page.route("**/*", answer); page.goto("http://doodle.local/"); page.evaluate("v => { window.FREE_LETTERS = v; }", bool(os.environ.get("DOODLE_FREE_LETTERS"))); got = page.evaluate(ADD, [q for q in LETTERS if (HERE / "fonts" / q[1]).exists()])
    if got and "--letters" in sys.argv: print("free letters instead of:", ", ".join(got))


def scripts(files): return [f for f in [HERE / x for x in ("mesh.js", "render.js", "mats.js", "stage.js", "doodle.js", "props.js", "nature.js", "special.js")] if f.exists()] + [pathlib.Path(f).resolve() for f in files]


def short(s): return re.sub(r"\(?(http://doodle\.local|file:///|[A-Z]:\\)[^\s)]*[\\/]", "(", s)


def main():
    a = sys.argv[1:]; opt = lambda k, d: type(d)(a.pop(a.index(k) + 1)) if k in a and (a.index(k) + 1) < len(a) else d
    places, look = opt("--place", ""), opt("--look", ""); only, scale, n, cols, w = opt("--only", ""), opt("--scale", .5), opt("--n", 4), opt("--cols", 4), opt("--w", 400); a = [x for x in a if not x.startswith("--")]
    if len(a) < (1 if places else 2): sys.exit(__doc__)
    a[1:1] = [str(f) for f in sorted(HERE.glob("sets-*.js")) if not any(pathlib.Path(x).name == f.name for x in a[1:])]
    from playwright.sync_api import sync_playwright
    out, files = pathlib.Path(a[0]), scripts(a[1:])
    pics, bad = [], []
    with Turn(), sync_playwright() as p:
        bake(); t0 = time.time(); b = browser(p)
        try:
            pg = b.new_page(viewport={"width": 320, "height": 240}); err = []; pg.on("pageerror", lambda e: err.append(short(str(e) + " " + (e.stack or ""))[:700])); pg.on("console", lambda m: err.append(m.text[:500]) if m.type == "error" else print("  log:", m.text[:300]) if m.type == "log" else None)
            serve(pg)
            for f in files:
                pg.add_script_tag(path=str(f))
                if err: print(f"error in {f.name}: " + " | ".join(err)); sys.exit(1)
            if places: only = ",".join(pg.evaluate("""([L, look]) => { const o = []; for (const n of L) { const S = SETS[n]; if (!S) throw new Error("no place " + n + ", there are: " + Object.keys(SETS).join(" ")); const who = ["hero", "woman", "boss", "farmer", "boy"]; let i = 0; const figs = Object.entries(S.marks || {}).filter(([k, p]) => p.length === 3 && k !== "throne").slice(0, 5).map(([k, at]) => ({ who: CAST[k] ? k : who[i++ % 5], at, pose: { face: ["happy", "surprised", "sly", "calm", "worried"][i % 5] } })); for (const c in S.cams) if (!only0.length || only0.includes(c)) { SCENES[n + "_" + c] = { set: n, cam: c, figs, look: look || undefined }; o.push(n + "_" + c); } } return o; }""".replace("only0", json.dumps([x for x in only.split(",") if x])), [places.split(","), look]))
            have = pg.evaluate("[Object.keys(SCENES), Object.keys(SHEETS)]"); todo = [x for x in only.split(",") if x] or [*have[0], *have[1]]
            if any(x in have[0] for x in todo): pg.evaluate("c => openStage(c).then(() => 1)", {"scale": scale, "figs": 16, "arts": 16})
            print(f"browser ready after {time.time() - t0:.0f}s", flush=True)
            for x in todo:
                r = pg.evaluate("([x, n]) => testShot(x, n).catch(e => ({ err: e.message + ' ' + (e.stack || '').split('\\n').slice(1, 6).join(' ') }))", [x, n])
                if "err" in r: print(f"{x}: ERROR {short(r['err'])[:900]}", flush=True); bad.append(x); continue
                im = Image.open(io.BytesIO(base64.b64decode(r.pop("img")))).convert("RGB"); pics.append((x, im)); print(f"{x}: " + ", ".join(f"{k} {v}" for k, v in r.items()), flush=True)
            if err: print("browser says:", *dict.fromkeys(err), sep="\n  ")
        finally: b.close()
    if pics:
        if len(pics) == 1: pics[0][1].save(out, quality=93)
        else:
            font = label(16); cols = min(cols, len(pics)); hs = [round(i.height * w / i.width) for _, i in pics]; rows = [max(hs[r:r + cols]) + 22 for r in range(0, len(pics), cols)]; sh = Image.new("RGB", (cols * w, sum(rows)), "#15181f"); d = ImageDraw.Draw(sh); y = 0
            for r, hh in enumerate(rows):
                for c, (x, im) in enumerate(pics[r * cols:r * cols + cols]): sh.paste(im.resize((w - 4, hs[r * cols + c]), Image.LANCZOS), (c * w + 2, y + 20)); d.text((c * w + 6, y + 1), x, fill="#ffd92e", font=font)
                y += hh
            sh.save(out, quality=90)
        print(f"-> {out}  {len(pics)} pictures, {time.time() - t0:.0f}s in all")
    if bad: sys.exit(1)


if __name__ == "__main__": main()
