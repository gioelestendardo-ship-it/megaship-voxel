# Controllo scatti su tutti i fotogrammi: numero, doppioni e salti di movimento dentro ogni inquadratura.
#   uv run --with numpy --with imageio-ffmpeg python fluidita.py <video.mp4>
import json, subprocess, sys
from pathlib import Path
import numpy as np
import imageio_ffmpeg

here = Path(__file__).resolve().parent
shots = json.loads((here / "lavoro" / "beat_sheet.json").read_text(encoding="utf-8"))["shots"]
W, H = 480, 270
p = subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(), "-v", "error", "-i", sys.argv[1], "-vf", f"scale={W}:{H}", "-f", "rawvideo", "-pix_fmt", "gray", "-"], stdout=subprocess.PIPE)
prev, diffs, n = None, [], 0
while True:
    b = p.stdout.read(W * H)
    if len(b) < W * H: break
    f = np.frombuffer(b, np.uint8).astype(np.int16)
    diffs.append(0.0 if prev is None else float(np.abs(f - prev).mean()))
    prev, n = f, n + 1
print("fotogrammi:", n, "(attesi 3600)")
d = np.array(diffs)
tot_dup = tot_jump = 0
for s in shots:
    if s["id"].endswith(("card", "titolo")): continue
    a, b = round(s["da"] * 60) + 2, round(s["a"] * 60) - 1
    if s["id"].startswith("28"): b -= 22  # dissolvenza finale a nero
    x = d[a:b]
    dup = int((x < 0.05).sum())
    med = np.array([np.median(x[max(0, i - 4):i + 5]) for i in range(len(x))])
    jump = [round((a + i) / 60, 2) for i in range(len(x)) if x[i] > med[i] * 1.8 + 1.0 or (med[i] > 0.6 and x[i] < med[i] * 0.35)]
    tot_dup += dup; tot_jump += len(jump)
    print(f"{s['id']:20s} movimento medio {x.mean():6.2f}  doppioni {dup:3d}  salti {len(jump):2d} {jump[:5]}")
print("TOTALE doppioni", tot_dup, "salti", tot_jump)
