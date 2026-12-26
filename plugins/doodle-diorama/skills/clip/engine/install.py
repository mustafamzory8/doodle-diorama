"""Sets the kit up on this computer (Windows, Mac, Linux). One command, can be repeated at any time, does only what is missing:

  python install.py            everything: own Python packages, hidden browser, speech model, painted materials, and a proof picture
  python install.py check      only says what is there and what is missing
  python install.py remove     deletes what this file has put on the computer      remove --browser   the hidden browser too (other programs may use it)

Nothing is installed into the system: all of it lives in one folder (~/.cache/doodle-diorama; with DOODLE_HOME a folder doodle-diorama in another place), only the hidden browser lies where playwright keeps it.
Needs Python 3.10 or newer (64 bit). Downloads about 400 MB, uses about 1.2 GB."""
import hashlib, json, os, pathlib, platform, shutil, subprocess, sys, sysconfig, time, urllib.request, zipfile
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from computer import HERE, HOME, MODEL, OWN, VENV, WIN, certificates, model
try: sys.stdout.reconfigure(line_buffering=True, encoding="utf8", errors="replace")
except AttributeError: pass
URL = f"https://alphacephei.com/vosk/models/{MODEL}.zip"; SHA = "30f26242c4eb449f948e42cb302dd7a686cb29a3423a8367f99ff41780942498"; STAMP = HOME / "installed.json"; REQ = HERE / "requirements.txt"


def say(n, t): print(f"[{n}/5] {t}")
def want(): return hashlib.sha256(REQ.read_bytes()).hexdigest()[:16]
def stamp():
    try: return json.loads(STAMP.read_text())
    except Exception: return {}
def note(**k): d = {**stamp(), **k}; STAMP.write_text(json.dumps(d, indent=1))


def call(*a, quiet=True):
    r = subprocess.run([str(x) for x in a], stdout=subprocess.PIPE if quiet else None, stderr=subprocess.STDOUT if quiet else None); return r.returncode, (r.stdout or b"").decode("utf8", "replace") if quiet else ""


LIBS = f"\nOn Linux the hidden browser needs some libraries of the system. Debian and Ubuntu, once, in an own terminal because it asks for the password:  sudo \"{OWN}\" -m playwright install-deps chromium   On Fedora and others install the libraries that are named above. Then this set-up again."
def fail(t): sys.exit("STOPPED: " + t)


def right_python():  # this Python, or another one that is new enough
    ok = lambda v, bits: (3, 10) <= v <= (3, 14) and bits
    if sysconfig.get_platform() == "win-arm64": fail("this Python is made for ARM chips, the speech library is not. Get the other one:  winget install -e --id Python.Python.3.12 --architecture x64   and start install.py again with it.")
    if ok(sys.version_info[:2], sys.maxsize > 2 ** 32): return [sys.executable]
    for c in [x for v in ("3.13", "3.12", "3.14", "3.11", "3.10") for x in (["py", "-" + v], ["python" + v], ["/opt/homebrew/bin/python" + v], ["/usr/local/bin/python" + v], [f"/Library/Frameworks/Python.framework/Versions/{v}/bin/python3"])]:
        if shutil.which(c[0]):
            r, t = call(*c, "-c", "import sys; print(sys.version_info[0], sys.version_info[1], int(sys.maxsize > 2**32))")
            if r == 0 and len(t.split()) == 3 and ok(tuple(map(int, t.split()[:2])), t.split()[2] == "1"): return c
    if shutil.which("uv"):
        call("uv", "python", "install", "3.12", quiet=False); r, t = call("uv", "python", "find", "3.12")
        if r == 0: return [t.strip().splitlines()[-1]]
    if sys.version_info[:2] == (3, 15) and sys.maxsize > 2 ** 32: print("      this Python is newer than the tested ones, trying it"); return [sys.executable]
    fail(f"this is Python {platform.python_version()} ({'64' if sys.maxsize > 2 ** 32 else '32'} bit), the kit needs 3.10 to 3.14, 64 bit. " + ("Get it with:  winget install -e --id Python.Python.3.12" if WIN else "Get it with:  brew install python@3.12   (or from python.org)" if sys.platform == "darwin" else "Get it with your package manager, for example:  sudo apt install python3.12 python3.12-venv") + "   and start install.py again with it.")


def packages():
    if VENV.exists() and (not OWN.exists() or call(OWN, "-c", "import pip")[0]): shutil.rmtree(VENV, ignore_errors=True)  # stopped half way, or the Python it was made with is gone
    if OWN.exists() and stamp().get("packages") == want() and call(OWN, "-c", "import playwright, numpy, PIL, vosk, imageio_ffmpeg")[0] == 0: return say(1, "Python packages: there")
    say(1, "Python packages, about 150 MB ..."); HOME.mkdir(parents=True, exist_ok=True); py = right_python()
    if not OWN.exists():
        r, t = call(*py, "-m", "venv", VENV)
        if r or not OWN.exists():
            shutil.rmtree(VENV, ignore_errors=True)
            if shutil.which("uv"): r, t = call("uv", "venv", "--seed", "--python", py[-1], VENV)
            if r or not OWN.exists(): fail("could not make an own Python folder: " + t[-400:] + ("\nOn Debian and Ubuntu:  sudo apt install python3-venv" if sys.platform.startswith("linux") else ""))
    r, t = call(OWN, "-m", "pip", "install", "--disable-pip-version-check", "--no-input", "--only-binary", ":all:", "--no-binary", "srt", "-r", REQ)  # srt (a small part of vosk) exists only as source
    if r: fail("pip could not install the packages:\n" + t[-900:])
    r, t = call(OWN, "-c", "import playwright, numpy, PIL, vosk, imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())")
    if r: fail("the packages are there but do not start:\n" + t[-900:] + ("\nOften the runtime of Visual C++ is missing:  winget install -e --id Microsoft.VCRedist.2015+.x64" if WIN else ""))
    note(packages=want()); print("      done")


def chromium():
    say(2, "hidden browser (Chromium of playwright), about 170 MB if it is not there yet ..."); r, t = call(OWN, "-m", "playwright", "install", "--no-shell", "chromium")  # loads nothing when it is complete
    if r: fail("the browser could not be loaded:\n" + t[-700:])
    if "missing dependencies" in t: fail("the browser is there, but this computer lacks libraries that it needs:\n" + t[-1500:] + ("" if WIN else LIBS))
    print("      done")


def speech():
    if model(): return say(3, "speech model: there")
    certificates()
    say(3, "speech model (finds when each word is spoken), 41 MB ..."); box = HOME / "model"; box.mkdir(parents=True, exist_ok=True); z = box / "part.zip"; h = hashlib.sha256()
    for go in range(3):  # a weak line may break off: three attempts
        h = hashlib.sha256()
        try:
            with urllib.request.urlopen(urllib.request.Request(URL, headers={"User-Agent": "python"}), timeout=60) as r, open(z, "wb") as o:
                while True:
                    b = r.read(1 << 18)
                    if not b: break
                    o.write(b); h.update(b)
            if h.hexdigest() == SHA: break
            raise OSError("it arrived incomplete or changed")
        except OSError as e:
            z.unlink(missing_ok=True)
            if go == 2: fail(f"the speech model could not be loaded from {URL}: {e}. Nothing was unpacked.")
            time.sleep(3)
    part = box / "part"; shutil.rmtree(part, ignore_errors=True)
    with zipfile.ZipFile(z) as f:
        for n in f.namelist():
            if not (part / n).resolve().is_relative_to(part.resolve()): fail("strange path in the speech model")
        f.extractall(part)
    shutil.rmtree(box / MODEL, ignore_errors=True); (part / MODEL).rename(box / MODEL); shutil.rmtree(part, ignore_errors=True); z.unlink(); print("      done")  # renamed at the end: a stop in the middle leaves nothing half


def materials():
    r, t = call(OWN, "-c", f"import sys; sys.path.insert(0, {str(HERE)!r}); import computer; computer.bake(); print('OK', computer.cache())"); say(4, "materials: painted" if r == 0 else "materials")
    if r: fail(t[-700:])


def proof():
    say(5, "proof picture: does this computer draw what the makers drew?"); r, t = call(OWN, HERE / "proof.py"); print("      " + t.strip().replace("\n", "\n      "))
    if r: fail("the picture is not right, see the text above." + (LIBS if sys.platform.startswith("linux") else ""))


def check():
    ok = {"Python packages": OWN.exists() and stamp().get("packages") == want(), "speech model": bool(model())}
    if ok["Python packages"]: r, t = call(OWN, "-c", "from playwright.sync_api import sync_playwright as s\nimport os\nwith s() as p: f = p.chromium.executable_path\nprint('BROWSER THERE' if os.path.exists(f) else 'NO')"); ok["hidden browser"] = "BROWSER THERE" in t
    ok["materials"] = (HOME / "materials" / "names.json").exists() or (HERE.parent / "cache" / "names.json").exists(); [print("ok     " if v else "MISSING", k) for k, v in ok.items()]; print(f"folder  {HOME}" + (f", {sum(f.stat().st_size for f in HOME.rglob('*') if f.is_file()) / 1e6:.0f} MB" if HOME.exists() else "")); sys.exit(0 if all(ok.values()) else 1)


BROWSERS = r"%LOCALAPPDATA%\ms-playwright" if WIN else "~/Library/Caches/ms-playwright" if sys.platform == "darwin" else "~/.cache/ms-playwright"


def remove(browser):
    if browser and OWN.exists(): r, t = call(OWN, "-m", "playwright", "uninstall"); print("hidden browser: " + ("removed" if r == 0 else t[-300:]))
    for d in ("python", "model", "materials"): shutil.rmtree(HOME / d, ignore_errors=True)
    for f in ("installed.json", "graphics.json", "speed.json", "turn.lock", "proof-here.jpg"): (HOME / f).unlink(missing_ok=True)
    left = [f.name for f in HOME.iterdir()] if HOME.exists() else []
    if HOME.exists() and not left: HOME.rmdir()
    print(f"removed from {HOME}." + (f" Still there: {', '.join(left)}" + (" (elevenlabs-key.txt is your key, delete it yourself)" if "elevenlabs-key.txt" in left else "") if left else "") + ("" if browser else f" The hidden browser stays (about 430 MB), other programs may use it. To delete it too, delete its folder: {BROWSERS}"))


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[:1] == ["check"]: check()
    elif a[:1] == ["remove"]: remove("--browser" in a)
    elif a: sys.exit(__doc__)
    else:
        t0 = time.time(); free = shutil.disk_usage(pathlib.Path.home()).free / 1e9; print(__doc__.splitlines()[0]); print(f"folder: {HOME}, free: {free:.1f} GB")
        if free < 2 and not OWN.exists(): fail("less than 2 GB free, make room first")
        packages(); chromium(); speech(); materials(); proof(); print(f"READY after {(time.time() - t0) / 60:.1f} minutes")
