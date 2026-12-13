"""Synthesize narration phrase-by-phrase (exact caption timing) and write timeline.js.

Usage: python3 prep_audio.py /path/to/en_US-ryan-high.onnx
"""
import json, os, re, subprocess, sys, wave
import numpy as np

VOICE = sys.argv[1]
SR = 22050  # piper ryan-high native rate
os.makedirs("build/audio", exist_ok=True)

# (shot id, narration, extra seconds of action after the narration)
SHOTS = [
    ("bedroom_play", "It's 2 AM. You've been playing Minecraft for nine hours straight.", 0.5),
    ("bedroom_sleep", "You finally crawl into bed. And the moment your eyes close...", 0.6),
    ("mc_wake", "You wake up in a bed made of blocks.", 0.6),
    ("mc_square", "Your hands are square. The sun is square. Everything is square.", 0.6),
    ("mc_punch", "So you do what anyone would do. You punch a tree.", 1.0),
    ("mc_explore", "You explore for hours. Rolling hills. A quiet village. And then, half buried in the sand, a desert temple.", 0.7),
    ("mc_loot", "Inside, a chest. An iron sword. A shield. Full iron armor. You've never felt so ready.", 0.6),
    ("mc_sunset", "But then, the sun goes down.", 1.2),
    ("mc_mobs", "The ground starts groaning. Zombies. Skeletons. And a spider, crawling down the cliff.", 0.6),
    ("mc_fight", "But you fight like a legend. Slash! Block! Slash!", 1.4),
    ("mc_victory", "The last zombie falls. You lower your sword. You actually did it.", 0.5),
    ("mc_creeper", "Then, right behind you, a quiet little sound.", 2.3),
    ("mc_boom", "Boom.", 2.2),
    ("bedroom_wake", "You jolt awake in your real bed. Sweating. Breathing. It was all just a dream.", 0.6),
    ("bedroom_end", "You shut off your computer, turn on the lamp, and decide that tonight, you're sleeping with the lights on.", 2.6),
]
SPOKEN = {"2 AM.": "two A M.", "Boom.": "Boom!"}
PRE = 0.35
GAP = {",": 0.10, ".": 0.28, "!": 0.22, "?": 0.28}


def tts(text, path):
    subprocess.run([sys.executable, "-m", "piper", "-m", VOICE, "-f", path, "--length-scale", "1.04",
                    "--sentence-silence", "0"], input=text.encode(), check=True, stderr=subprocess.DEVNULL)
    with wave.open(path) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
    # trim leading/trailing silence
    nz = np.where(np.abs(a) > 0.01)[0]
    a = a[max(0, nz[0] - 200): nz[-1] + 600] if len(nz) else a
    return a


def syl(w):
    w = re.sub(r"[^a-z0-9]", "", w.lower())
    if w.isdigit():
        return 1
    return max(1, len(re.findall(r"[aeiouy]+", w)) - (1 if w.endswith("e") and len(w) > 3 else 0))


timeline, t_global, track = [], 0.0, []
for si, (sid, text, extra) in enumerate(SHOTS):
    phrases = [p.strip() for p in re.findall(r"[^,.!?]+[,.!?]*(?:\.\.)?", text) if p.strip()]
    words, audio, t = [], [np.zeros(int(PRE * SR))], PRE
    for pi, ph in enumerate(phrases):
        spoken = ph
        for k, v in SPOKEN.items():
            spoken = spoken.replace(k, v)
        a = tts(spoken, f"build/audio/tmp.wav")
        d = len(a) / SR
        ws = ph.split()
        wts = [syl(w) + 0.6 for w in ws]
        tt = t
        for w, k in zip(ws, wts):
            dw = d * k / sum(wts)
            words.append({"w": w, "a": round(tt, 3), "b": round(tt + dw, 3)})
            tt += dw
        audio.append(a)
        t += d
        g = GAP.get(ph[-1], 0.1) if pi < len(phrases) - 1 else 0
        audio.append(np.zeros(int(g * SR)))
        t += g
    dur = t + extra
    shot_audio = np.concatenate(audio)
    shot_audio = np.pad(shot_audio, (0, max(0, int(dur * SR) - len(shot_audio))))
    track.append(shot_audio[: int(dur * SR)])
    timeline.append({"id": sid, "start": round(t_global, 3), "dur": round(dur, 3), "words": words})
    print(f"{si:2d} {sid:14s} {dur:5.2f}s")
    t_global += dur

voice = np.concatenate(track)
with wave.open("build/voice.wav", "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((np.clip(voice, -1, 1) * 32767).astype(np.int16).tobytes())
json.dump(timeline, open("build/timeline.json", "w"), indent=1)
open("timeline.js", "w").write("window.TL = " + json.dumps(timeline) + ";\n")
print("TOTAL", round(t_global, 2), "s")
