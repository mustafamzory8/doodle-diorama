"""Everything that is different from computer to computer: where the programs are, where finished things are kept, which graphics path works, one render at a time.
Needs no package to be loaded. install.py sets everything up, make.py and snap.py use it."""
import importlib.util, json, os, pathlib, re, shutil, subprocess, sys, time
HERE = pathlib.Path(__file__).resolve().parent; WIN, MAC = os.name == "nt", sys.platform == "darwin"
HOME = pathlib.Path(os.environ.get("DOODLE_HOME") or pathlib.Path.home() / ".cache" / "doodle-diorama"); HOME = HOME if HOME.name.startswith("doodle-diorama") else HOME / "doodle-diorama"  # own Python, speech model, painted materials. Stays when the plugin is updated
VENV = HOME / "python"; OWN = VENV / ("Scripts/python.exe" if WIN else "bin/python"); MODEL = "vosk-model-small-en-us-0.15"
os.environ.setdefault("PYTHONUTF8", "1")  # every Python that is started from here speaks utf8 too
for _s in (sys.stdout, sys.stderr):  # Windows consoles with an old code page: folders and texts may hold any letter
    try: _s.reconfigure(encoding="utf8", errors="replace", line_buffering=True)
    except (AttributeError, ValueError): pass
NEED = {"playwright": "playwright", "PIL": "Pillow", "numpy": "numpy", "vosk": "vosk"}


def certificates():  # the Python of python.org on a Mac knows none until "Install Certificates.command" was clicked: take those of certifi, it comes with the packages
    if MAC and "SSL_CERT_FILE" not in os.environ:
        for f in VENV.glob("lib/python*/site-packages/certifi/cacert.pem"): os.environ["SSL_CERT_FILE"] = str(f); break


certificates()


def missing(): return [n for m, n in NEED.items() if importlib.util.find_spec(m) is None] + ([] if shutil.which("ffmpeg") or importlib.util.find_spec("imageio_ffmpeg") else ["ffmpeg"])


def own_python():  # hands over to the Python that install.py has filled, so that any Python can start the tools
    if OWN.exists() and pathlib.Path(sys.prefix).resolve() != VENV.resolve():
        if not WIN: os.execv(str(OWN), [str(OWN), *sys.argv])  # the same process goes on, so that stopping it stops the work
        sys.exit(subprocess.call([str(OWN), *sys.argv]))
    if missing(): sys.exit(f"NOT SET UP YET ({', '.join(missing())} missing). One command does everything, about ten minutes the first time:\n  {'python' if WIN else 'python3'} \"{HERE / 'install.py'}\"")


def ffmpeg(memo=[]):
    if not memo:
        try: import imageio_ffmpeg; memo.append(imageio_ffmpeg.get_ffmpeg_exe())
        except Exception: memo.append(shutil.which("ffmpeg"))
    return memo[0] or sys.exit("ffmpeg is missing: run install.py")


def node():  # comes with playwright, nobody has to install it
    try: import playwright; f = pathlib.Path(playwright.__file__).parent / "driver" / ("node.exe" if WIN else "node")
    except ImportError: f = pathlib.Path("no")
    return str(f) if f.exists() else shutil.which("node") or sys.exit("node is missing: run install.py")


def model(): return next((p for p in (HOME / "model" / MODEL, HERE / "model" / MODEL, *sorted((pathlib.Path.home() / ".cache").glob("*/" + MODEL))) if (p / "am").exists()), None)  # one that another program has loaded will do as well


def listener():  # the speech model, ready to use. Its library cannot open a path with letters outside of ASCII (a user name in Arabic, Russian ...), so it is opened from inside its folder
    if not model(): sys.exit("the small English speech model is missing: run install.py")
    import vosk; vosk.SetLogLevel(-1); old = os.getcwd(); os.chdir(model())
    try: return vosk.Model(".")
    finally: os.chdir(old)


def cache():  # finished materials, 86 MB
    if os.environ.get("DOODLE_CACHE"): return pathlib.Path(os.environ["DOODLE_CACHE"])
    return HERE.parent / "cache" if (HERE.parent / "cache").exists() else HOME / "materials"


def probe(f):  # length, size and pictures a second of a film or a sound, without ffprobe
    t = subprocess.run([ffmpeg(), "-hide_banner", "-nostdin", "-i", str(f)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT).stdout.decode("utf8", "replace"); d = re.search(r"Duration: (\d+):(\d+):([\d.]+)", t); v = re.search(r"Video: (\w+).*?, (\d{2,5})x(\d{2,5})", t); r = re.search(r"([\d.]+) fps", t); a = re.search(r"Audio: (\w+)", t)
    if not d: sys.exit(f"cannot read {f}: {t[-300:]}")
    return {"sec": int(d[1]) * 3600 + int(d[2]) * 60 + float(d[3]), "video": v and v[1], "w": v and int(v[2]), "h": v and int(v[3]), "fps": r and float(r[1]), "audio": a and a[1]}


def pictures(f): t = subprocess.run([ffmpeg(), "-hide_banner", "-nostdin", "-i", str(f), "-map", "0:v:0", "-c", "copy", "-f", "null", "-"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT).stdout.decode("utf8", "replace"); return int((re.findall(r"frame=\s*(\d+)", t) or [0])[-1])


def memory():  # free and all, in MB, or None
    try:
        if WIN:
            import ctypes
            class M(ctypes.Structure): _fields_ = [("n", ctypes.c_ulong), ("load", ctypes.c_ulong)] + [(k, ctypes.c_ulonglong) for k in "all free page pfree virt vfree ext".split()]
            m = M(); m.n = ctypes.sizeof(m); ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)); return m.free / 1048576, m.all / 1048576
        if MAC: total = int(subprocess.check_output(["sysctl", "-n", "hw.memsize"])); s = subprocess.check_output(["vm_stat"]).decode(); size = int(re.search(r"page size of (\d+)", s)[1]); return sum(int(re.search(k + r":\s+(\d+)", s)[1]) for k in ("Pages free", "Pages inactive", "Pages speculative")) * size / 1048576, total / 1048576
        s = pathlib.Path("/proc/meminfo").read_text(); g = lambda k: int(re.search(k + r":\s+(\d+)", s)[1]) / 1024; return g("MemAvailable"), g("MemTotal")
    except Exception: return None


class Turn:  # one hidden browser at a time, for every clip and every copy of this kit on this computer
    def __enter__(self):
        f = pathlib.Path.home() / ".cache" / "doodle-diorama" / "turn.lock"; f.parent.mkdir(parents=True, exist_ok=True); self.f = open(f, "a+"); t0 = time.time(); said = False
        while True:
            try:
                if WIN: import msvcrt; self.f.seek(0); msvcrt.locking(self.f.fileno(), msvcrt.LK_NBLCK, 1)
                else: import fcntl; fcntl.flock(self.f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                return self
            except OSError:
                if time.time() - t0 > 540: sys.exit("another picture or render of this kit has had the browser for nine minutes. Nothing is broken: start this step again, best in the background. The steps plan and where need no browser")
                if not said: print("waiting for the browser of another render ...", flush=True); said = True
                time.sleep(1.5)

    def __exit__(self, *a):
        try:
            if WIN: import msvcrt; self.f.seek(0); msvcrt.locking(self.f.fileno(), msvcrt.LK_UNLCK, 1)
            else: import fcntl; fcntl.flock(self.f, fcntl.LOCK_UN)
        except OSError: pass
        self.f.close()


BASE = ["--ignore-gpu-blocklist", "--enable-gpu", "--disable-gpu-watchdog", "--disable-extensions", "--renderer-process-limit=1"]
WAYS = {"d3d11": ["--use-angle=d3d11"], "metal": ["--use-angle=metal"], "gl": ["--use-angle=gl"], "egl": ["--use-angle=gl-egl"], "vulkan": ["--use-angle=vulkan", "--enable-features=Vulkan", "--disable-vulkan-surface"], "own": [], "slow": ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]}  # slow = without a graphics chip
TEST = """() => { const g = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }); if (!g) return null; if (!g.getExtension('EXT_color_buffer_float')) return null; g.getExtension('OES_texture_float_linear'); const t = g.createTexture(), f = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA16F, 64, 64); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) return null; const x = g.getExtension('WEBGL_debug_renderer_info'); return { chip: x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '?', size: g.getParameter(g.MAX_TEXTURE_SIZE), layers: g.getParameter(g.MAX_ARRAY_TEXTURE_LAYERS) }; }"""


def browser(pw, say=False):  # a hidden Chromium whose WebGL2 really works; the way that worked is remembered
    note = HOME / "graphics.json"; old = {}
    try: old = json.loads(note.read_text())
    except Exception: pass
    if old.get("way") == "slow": old = {}  # look for the graphics chip every time: a driver may have come back
    order = [os.environ["DOODLE_GRAPHICS"]] if os.environ.get("DOODLE_GRAPHICS") in WAYS else ([old["way"]] if old.get("way") in WAYS else []) + [w for w in (["d3d11", "own"] if WIN else ["metal", "own", "gl"] if MAC else ["egl", "gl", "vulkan", "own"]) + ["slow"] if w != old.get("way")]; why = []
    for channel in ("chromium", "chrome", "msedge"):
        for way in order:
            try: b = pw.chromium.launch(channel=channel, headless=True, args=[*WAYS[way], *BASE])
            except Exception as e:
                text = " ".join(re.sub("[\u2550-\u256c]", " ", str(e)).split())[:600]; why.append(f"{channel}: {text}")  # playwright draws a box around its text
                if "xecutable" in str(e) or "not found" in str(e).lower() or "is not installed" in str(e).lower(): break
                continue
            try: pg = b.new_page(); r = pg.evaluate(TEST); pg.close()
            except Exception as e: r = None; why.append(f"{channel} {way}: {str(e)[:120]}")
            if r and (way == "slow" or os.environ.get("DOODLE_GRAPHICS") or not re.search("swiftshader|llvmpipe|basic render", r["chip"], re.I)):
                if old.get("way") != way or old.get("chip") != r["chip"]:
                    try: HOME.mkdir(parents=True, exist_ok=True); note.write_text(json.dumps({"way": way, "channel": channel, **r}))
                    except OSError: pass
                if say: print(f"graphics: {way}, {r['chip'][:110]}" + ("  (no graphics chip: correct pictures, but about a hundred times slower: enough for single pictures, not for a whole clip)" if way == "slow" else ""))
                return b
            b.close()
    sys.exit("no browser with working graphics (WebGL2). Run install.py again. What was tried:\n  " + "\n  ".join(dict.fromkeys(why)) + (f"\nMissing libraries on Debian and Ubuntu:  sudo \"{OWN}\" -m playwright install-deps chromium   (on Fedora and others install those that are named above)" if sys.platform.startswith("linux") else ""))


def bake():  # paints the materials once; later only those whose recipe in mats.js has changed (a second of checking)
    c = cache()
    if not (c / "names.json").exists(): print("painting the materials once, about a minute ...", flush=True)
    c.mkdir(parents=True, exist_ok=True); r = subprocess.run([node(), str(HERE / "bake.js"), str(c)], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf8", errors="replace")
    if r.returncode: sys.exit("the materials could not be painted: " + (r.stderr or r.stdout)[-600:])


def label(size=15):  # letters for contact sheets
    from PIL import ImageFont
    f = ImageFont.truetype(str(HERE / "fonts" / "Arimo.ttf"), size)
    try: f.set_variation_by_axes([700])
    except (OSError, NotImplementedError): pass  # an old FreeType: thin letters
    return f
