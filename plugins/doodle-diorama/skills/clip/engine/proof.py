"""Draws one picture of the example clip and compares it with the picture the makers drew (proof.jpg): the same letters, light, shadows, faces? Also measures how long a film takes here.
python proof.py          python proof.py --new  saves the picture as proof.jpg (only after a wanted change of the look)"""
import io, json, pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent)); from computer import HERE, HOME, Turn, browser, own_python
if __name__ == "__main__": own_python()
import numpy as np
from PIL import Image
import make
T, F = 11.5, HERE / "proof.jpg"


def main():
    from playwright.sync_api import sync_playwright
    with Turn(), sync_playwright() as p: browser(p, say=True).close()
    try: slow = json.loads((HOME / "graphics.json").read_text())["way"] == "slow"
    except Exception: slow = False
    with make.Page(make.Clip(HERE.parent / "example" / "comet-pills"), .5 if slow else 1) as p:
        t0 = time.time(); a = Image.open(io.BytesIO(p.picture(T))).convert("RGB"); sec = (time.time() - t0) * 4
        if not slow: t0 = time.time(); p.picture(T); p.picture(T + .1); sec = (time.time() - t0) / 2
        err = list(dict.fromkeys(p.err))
    small = a.resize((540, 960), Image.LANCZOS); mine = (HOME if HOME.exists() else pathlib.Path(".")) / "proof-here.jpg"; small.save(mine, quality=92)
    if "--new" in sys.argv: small.save(F, quality=92); print("saved", F)
    X, Y = (np.asarray(i.convert("RGB").resize((180, 320), Image.LANCZOS), float) for i in (small, Image.open(F))); d = np.abs(X - Y).mean(2); same = (d < 14).mean() * 100
    print(f"{same:.1f} % of the picture is the same as in the original" + ("" if same > 97 else f"  (compare {mine} with {F})")); print(f"about {sec:.0f} s for a finished picture: without a graphics chip only single pictures are realistic, not a whole clip" if slow else f"{sec:.1f} s for a finished picture: a clip of 30 s needs about {sec * 900 * 1.5 / 60:.0f} minutes, one of 60 s about {sec * 1800 * 1.5 / 60:.0f}")
    if not slow: make.speed({"full": round(sec * 1.5, 3), "half": round(sec * .6, 3)})
    if err: print("browser says:", *err[:5], sep="\n  ")
    sys.exit(0 if same > 80 else 1)


if __name__ == "__main__": main()
