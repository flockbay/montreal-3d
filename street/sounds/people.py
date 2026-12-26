"""RAW=/some/folder python3 people.py: packs what people and bicycles sound like when something runs into them.

The recordings come from grab.py, by the numbers below. Needs numpy and ffmpeg.
"""
import hashlib
import json
import os
import subprocess
from pathlib import Path

import numpy as np

raw, out = Path(os.environ["RAW"]), Path(__file__).resolve().parent.parent
rate, gap, mark = 48000, 0.12, 0.1
# The recording, and the seconds between which it is heard.
shots = {
    "man-1": ("362335", 0, 0.5),
    "man-2": ("342230", 0.1, 0.5),
    "man-3": ("790832", 0.1, 0.56),
    "woman-1": ("874431", 0, 0.66),
    "woman-2": ("547344", 0.03, 0.46),
    "woman-3": ("796094", 0.02, 0.32),
    "gasp": ("242606", 0.03, 0.6),
    "hey-1": ("345431", 0.06, 0.68),
    "hey-2": ("345083", 0.1, 0.4),
    "body-1": ("395331", 0.04, 0.7),
    "body-2": ("504617", 0.28, 1.05),
    "bicycle-1": ("534161", 0, 1.25),
    "bicycle-2": ("707010", 0.38, 1.3),
}


def heard(number, begin, end):
    pick = ["ffmpeg", "-v", "error", "-i", raw / f"{number}.ogg", "-f", "f32le", "-ac", "1", "-ar", str(rate), "-"]
    x = np.frombuffer(subprocess.run(pick, capture_output=True, check=True).stdout, np.float32)
    x = x[int(begin * rate) : int(end * rate)].astype(float)
    x -= x.mean()
    # All about as loud, without a click at either end.
    steps = [np.sqrt(np.mean(x[i : i + 2400] ** 2)) for i in range(0, max(1, len(x) - 2400), 1200)]
    x *= min(0.24 / max(steps), 0.95 / np.abs(x).max())
    fade = int(0.012 * rate)
    x[:96] *= np.linspace(0, 1, 96)
    x[-fade:] *= np.linspace(1, 0, fade)
    return x


sheet, places = [np.zeros(int(mark * rate)), np.hanning(33) * 0.9], {}
at = sum(map(len, sheet))
for name, shot in shots.items():
    x = heard(*shot)
    places[name] = [round(at / rate + gap, 6), round(len(x) / rate, 6)]
    sheet += [np.zeros(int(gap * rate)), x]
    at += int(gap * rate) + len(x)
sheet.append(np.zeros(int(0.2 * rate)))
data = np.concatenate(sheet).astype("<f4").tobytes()
for kind, *how in [
    ("webm", "-c:a", "libopus", "-b:a", "40k", "-vbr", "on"),
    ("m4a", "-c:a", "aac_at", "-b:a", "56k", "-movflags", "+faststart"),
]:
    file = out / f"public/sounds/people.{kind}"
    feed = ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "-"]
    subprocess.run([*feed, "-map_metadata", "-1", "-fflags", "+bitexact", *how, file], input=data, check=True)
    print(kind, file.stat().st_size)
rows = "".join(f'    "{name}": {json.dumps(place)},\n' for name, place in places.items())
(out / "app/villeray/bustle/voiceSheet.ts").write_text(
    f"""/** Where each sound lies on the sheet /sounds/people: its second, and how long it lasts. */
export const voiceSheet = {{
  edition: "{hashlib.sha1(data).hexdigest()[:8]}",
  mark: {mark + 16 / rate:.6f},
  places: {{
{rows}  }},
}} as const;
"""
)
