"""How near are my pictures to the model? Compares brightness, contrast, colour and detail with the range measured on the 36 animated shorts.
python style.py PICTURE_OR_SHEET.jpg ...      a single 9:16 picture, or a sheet from make.py (its pictures are cut out by themselves)
Every number stands beside the middle and the usual range (10 to 90 percent of all measured pictures). Outside the range = look at it, not always wrong."""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent)); from computer import own_python
if __name__ == "__main__": own_python()
import numpy as np
from PIL import Image
HERE = pathlib.Path(__file__).resolve().parent
NAMES = {"light": "average brightness 0-255", "contrast": "spread of brightness", "dark": "darkest 5 percent", "bright": "brightest 5 percent", "white": "share of near white, percent", "black": "share of near black, percent", "colour": "strength of colour 0-100", "vivid": "share of strong colour, percent", "warm": "red minus blue", "detail": "edges and texture", "twolights": "distance between the warmest and coolest part"}


def measure(im):  # always at the same small size, so that sheets and single pictures are comparable
    a = np.asarray(im.convert("RGB").resize((86, 150), Image.LANCZOS), float)[10:]; r, g, b = a[..., 0], a[..., 1], a[..., 2]; y = .2126 * r + .7152 * g + .0722 * b; mx, mn = a.max(2), a.min(2); s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0) * (mx / 255) ** .5
    gx, gy = np.abs(np.diff(y, axis=1)), np.abs(np.diff(y, axis=0)); w = (r - b); k = 14; h, v = y.shape[0] // k, y.shape[1] // k; blocks = [w[j * k:(j + 1) * k, i * k:(i + 1) * k].mean() for j in range(h) for i in range(v)]
    return {"light": y.mean(), "contrast": y.std(), "dark": np.percentile(y, 5), "bright": np.percentile(y, 95), "white": (mn > 222).mean() * 100, "black": (mx < 26).mean() * 100, "colour": s.mean() * 100, "vivid": (s > .55).mean() * 100, "warm": w.mean(), "detail": (gx.mean() + gy.mean()) / 2, "twolights": np.percentile(blocks, 90) - np.percentile(blocks, 10)}


def cells(im):  # cuts a sheet of make.py / snap.py into its pictures; a single 9:16 picture stays whole
    if abs(im.width / im.height - 9 / 16) < .03: return [im]
    a = np.asarray(im.convert("L"), int); out = []; best = None
    for c in range(2, 13):
        w = im.width / c; h = w * 16 / 9
        for head in (22, 20):
            n = im.height / (h + head)
            if abs(n - round(n)) < .06 and round(n) >= 1 and (best is None or abs(n - round(n)) < best[0]): best = (abs(n - round(n)), c, w, h, head, round(n))
    if not best: return [im]
    _, c, w, h, head, n = best
    for j in range(n):
        for i in range(c):
            p = im.crop((round(i * w) + 2, round(j * (h + head)) + head, round((i + 1) * w) - 2, round((j + 1) * (h + head)) - 1)); q = np.asarray(p.convert("L"), float)
            if q.std() > 6: out.append(p)
    return out


if __name__ == "__main__":
    if len(sys.argv) < 2: sys.exit(__doc__)
    R = json.loads((HERE / "style.json").read_text("utf8")); M = [measure(c) for f in sys.argv[1:] for c in cells(Image.open(f))]; print(f"{len(M)} pictures against {R['n']} of the model"); bad = 0
    for k, t in NAMES.items():
        v = float(np.median([m[k] for m in M])); lo, mid, hi = R[k][0], R[k][2], R[k][4]; flag = "" if lo <= v <= hi else ("   <-- too low" if v < lo else "   <-- too high"); bad += bool(flag); print(f"{t:52} mine {v:6.1f}   model {mid:6.1f}  ({lo:.1f} to {hi:.1f}){flag}")
    print("inside the usual range" if not bad else f"{bad} of {len(NAMES)} outside the usual range")
