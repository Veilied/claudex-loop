"""Narration: Chatterbox (Michael-style voice) per shot, verified + word-timed with Whisper.

Writes build/voice.wav (24 kHz), build/timeline.json and timeline.js (window.TL).
Usage: python3 prep_audio.py REF_NARRATOR.wav REF_MOM.wav
"""
import difflib, hashlib, json, os, re, sys
import numpy as np, soundfile as sf, librosa, torch

REF, REF_MOM = sys.argv[1], sys.argv[2]
SR = 24000
os.makedirs("build/audio", exist_ok=True)

# (shot id, narration, seconds of silence BEFORE the line, extra seconds AFTER)
SHOTS = [
    ("hook",   "At 3:07 AM, your phone buzzes.", 0.25, 0.15),
    ("own",    "A text... from your own number.", 0.1, 0.2),
    ("says",   "It says: \"Don't open the door.\"", 0.1, 0.45),
    ("laugh",  "You laugh. Some kind of glitch. Then...", 0.1, 0.1),
    ("knock",  "Three knocks. On your front door.", 1.7, 0.3),
    ("text2",  "Another text. \"Whatever it says, don't answer.\"", 0.2, 0.3),
    ("mom",    "Then, a voice through the door.", 0.1, 0.0),
    ("momsay", "", 0.25, 0.25),   # the mother's voice line (separate voice)
    ("momvo",  "It sounds exactly like your mom.", 0.0, 0.2),
    ("hall",   "But your mom is asleep. Right down the hall.", 0.1, 0.6),
    ("window", "Another text. \"Lock your window.\"", 0.1, 0.25),
    ("open",   "The window you swore you closed... is wide open.", 0.1, 0.3),
    ("slam",   "You slam it shut. Then... something taps on the glass.", 0.1, 1.9),
    ("reply",  "Hands shaking, you text back. \"Who is this?\"", 0.1, 0.35),
    ("answer", "The reply comes instantly. \"You. Sixty seconds from now.\"", 0.1, 0.8),
    ("knob",   "The knocking stops. Then, slowly... the doorknob starts to turn.", 0.2, 0.5),
    ("lock",   "But the lock holds.", 0.0, 0.7),
    ("last",   "One last message. \"Now it's your turn.\"", 0.1, 0.6),
    ("clock",  "The clock flips to 3:08. And suddenly... you understand.", 0.1, 0.5),
    ("past",   "Sixty seconds ago, you were laughing at a glitch.", 0.1, 0.3),
    ("type",   "And you know exactly what to type.", 0.0, 0.3),
    ("send",   "", 0.0, 3.4),
]
MOM_LINE = "Honey, it's me. I forgot my keys."

from chatterbox.tts import ChatterboxTTS
from faster_whisper import WhisperModel
tts = ChatterboxTTS.from_pretrained(device="cpu")
asr = WhisperModel("small.en", device="cpu", compute_type="int8")

def norm(s):
    s = re.sub(r"[^a-z0-9]", "", s.lower().replace("sixty", "60"))
    return s.replace("0", "") if s.isdigit() else s


def transcribe(a):
    a16 = librosa.resample(a, orig_sr=SR, target_sr=16000)
    segs, _ = asr.transcribe(a16, beam_size=5, word_timestamps=True)
    return [(w.word.strip(), w.start, w.end) for s in segs for w in s.words]


def trim(a):
    nz = np.where(np.abs(a) > 0.012)[0]
    return a[max(0, nz[0] - 240): nz[-1] + 1200] if len(nz) else a


def synth(text, ref, ex=0.45, cfg=0.4):
    """Generate until whisper agrees with the script; cache by content."""
    key = hashlib.md5(f"{text}|{ref}|{ex}|{cfg}".encode()).hexdigest()[:10]
    path = f"build/audio/{key}.wav"
    if os.path.exists(path):
        a, _ = sf.read(path, dtype="float32")
        return a, transcribe(a)
    script = [norm(w) for w in text.split() if norm(w)]
    best = None
    for seed in range(6):
        torch.manual_seed(100 + seed)
        a = trim(tts.generate(text, audio_prompt_path=ref, exaggeration=ex, cfg_weight=cfg)[0].numpy())
        ws = transcribe(a)
        heard = [norm(w) for w, _, _ in ws if norm(w)]
        r = difflib.SequenceMatcher(None, script, heard).ratio()
        print(f"   seed {seed}: {r:.2f} | {' '.join(w for w, _, _ in ws)}", flush=True)
        if best is None or r > best[0]:
            best = (r, a, ws)
        if r >= 0.97:
            break
    sf.write(path, best[1], SR)
    return best[1], best[2]


def align(text, ws, offset):
    """Give every script word a start/end time from whisper word timings."""
    script = text.split()
    sn = [norm(w) for w in script]
    hn = [norm(w) for w, _, _ in ws]
    times = [None] * len(script)
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, sn, hn, autojunk=False).get_opcodes():
        if op == "equal":
            for k in range(i2 - i1):
                times[i1 + k] = (ws[j1 + k][1], ws[j1 + k][2])
        elif op == "replace":  # e.g. "AM," heard as "a" ".m.": spread script words over the heard span
            ni, nj = i2 - i1, j2 - j1
            for k in range(ni):
                ja, jb = j1 + (k * nj) // ni, j1 + max((k * nj) // ni, ((k + 1) * nj) // ni - 1)
                times[i1 + k] = (ws[ja][1], ws[jb][2])
    for i in range(len(times)):
        if times[i] is None:
            prev = next((times[j][1] for j in range(i - 1, -1, -1) if times[j]), 0.0)
            nxt = next((times[j][0] for j in range(i + 1, len(times)) if times[j]), prev + 0.4)
            times[i] = (prev, max(prev + 0.15, nxt))
    out = []
    for w, (a, b) in zip(script, times):
        q = w.startswith('"') or (out and out[-1]["q"] and not out[-1]["w"].endswith('"'))
        out.append({"w": w.replace('"', ''), "a": round(offset + a, 3), "b": round(offset + b, 3), "q": bool(q)})
    return out


timeline, track, t_global = [], [], 0.0
for sid, text, pre, extra in SHOTS:
    print(sid, flush=True)
    parts, words = [np.zeros(int(pre * SR), np.float32)], []
    if sid == "momsay":
        a, ws = synth(MOM_LINE, REF_MOM, ex=0.55, cfg=0.45)
        words = [dict(w, mom=True) for w in align(MOM_LINE, ws, pre)]
        parts.append(a)
    elif text:
        a, ws = synth(text, REF)
        words = align(text, ws, pre)
        parts.append(a)
    seg = np.concatenate(parts)
    dur = len(seg) / SR + extra
    seg = np.pad(seg, (0, int(dur * SR) - len(seg)))
    track.append(seg)
    timeline.append({"id": sid, "start": round(t_global, 3), "dur": round(dur, 3), "words": words})
    print(f"  {dur:5.2f}s  {' '.join(w['w'] for w in words)}", flush=True)
    t_global += dur

sf.write("build/voice.wav", np.concatenate(track), SR)
json.dump(timeline, open("build/timeline.json", "w"), indent=1)
open("timeline.js", "w").write("window.TL = " + json.dumps(timeline) + ";\n")
print("TOTAL", round(t_global, 2), "s")
