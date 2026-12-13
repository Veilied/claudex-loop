"""Generate one narration WAV per line with Piper, and write durations.json."""
import json, os, subprocess, sys
from script import LINES

VOICE = sys.argv[1]  # path to en_US-ryan-high.onnx
OUT = "build/audio"
os.makedirs(OUT, exist_ok=True)
durs = []
for i, (_, spoken) in enumerate(LINES):
    wav = f"{OUT}/line{i:02d}.wav"
    subprocess.run([sys.executable, "-m", "piper", "-m", VOICE, "-f", wav,
                    "--length-scale", "0.92"], input=spoken.encode(), check=True,
                   stderr=subprocess.DEVNULL)
    d = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries",
        "format=duration", "-of", "csv=p=0", wav]).decode())
    durs.append(d)
    print(i, round(d, 2))
json.dump(durs, open("build/durations.json", "w"))
print("total speech", round(sum(durs), 1))
