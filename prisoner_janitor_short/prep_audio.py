"""Builds the dialogue track + timeline from the ElevenLabs takes in voice/.

Each line is trimmed, word-timed with Whisper, and laid out with the gaps below.
Writes build/voice.wav (44.1 kHz mono), build/timeline.json and timeline.js (window.TL).
"""
import difflib, json, os, re
import numpy as np, soundfile as sf, librosa
from faster_whisper import WhisperModel

SR = 44100
os.makedirs("build", exist_ok=True)

# caption text per line (what is shown), speaker
LINES = {
    "n1": ("NARR", "This guy wasn't exactly the smartest criminal. In fact, he got arrested for stealing 47 traffic cones... just because he wanted to build a giant obstacle course in his backyard."),
    "n2": ("NARR", "But unfortunately for him... the police weren't as impressed with his project."),
    "pol1": ("POL", "Sir, you're under arrest."),
    "p1": ("PRIS", "WAIT! I HAVEN'T EVEN FINISHED THE COURSE!"),
    "n3": ("NARR", "After getting sentenced to prison, he quickly realized that prison life... wasn't for him."),
    "p2": ("PRIS", "I can't spend the rest of my life in here. I need a plan."),
    "p3": ("PRIS", "Wait a minute..."),
    "p4": ("PRIS", "Nobody questions the janitor."),
    "n4": ("NARR", "He decided to disguise himself as a janitor... and simply walk out of the prison."),
    "p5": ("PRIS", "Nobody's gonna recognize me."),
    "g1a": ("G1", "Hey! New janitor?"),
    "p6": ("PRIS", "Yep. Yep. First day."),
    "g1b": ("G1", "What's your name?"),
    "p7": ("PRIS", "Uhhh... Mop."),
    "g1c": ("G1", "...Mop?"),
    "p8": ("PRIS", "Yes. Mr. Mop."),
    "g1d": ("G1", "Welcome aboard, Mr. Mop."),
    "p9": ("PRIS", "This is working perfectly..."),
    "g2a": ("G2", "HEY! JANITOR!"),
    "g2b": ("G2", "There's a mess in cell 204. Go clean it."),
    "p10": ("PRIS", "Absolutely. I love cleaning."),
    "op1": ("OP", "WAIT... BRO? WHAT ARE YOU DOING?"),
    "p11": ("PRIS", "SHHH! I'M A JANITOR!"),
    "op2": ("OP", "YOU'RE LITERALLY WEARING YOUR OWN PRISON SHOES!"),
    "p12": ("PRIS", "Freedom... I'm finally free."),
    "g1e": ("G1", "HEY! WHERE DO YOU THINK YOU'RE GOING?"),
    "p13": ("PRIS", "Taking out the trash?"),
    "g1f": ("G1", "Perfect. Take yourself with you."),
    "g2c": ("G2", "Wait... isn't that the prisoner we've been looking for?"),
    "g1g": ("G1", "No clue. He's the janitor."),
    "n5": ("NARR", "He was so good at pretending to be a janitor... they actually gave him a job."),
}

# (id, seconds before, seconds after). Ids not in LINES are silent beats: (id, dur, 0)
SEQ = [
    ("n1", .35, .25), ("n2", .1, .5), ("pol1", .15, .15), ("p1", .05, .3), ("car", 2.6, 0),
    ("n3", .2, .35), ("p2", .15, .2), ("think", 1.3, 0), ("p3", .05, .35), ("p4", .1, .45),
    ("vest", 1.6, 0), ("n4", .1, .3), ("p5", .2, .35), ("exit", 1.9, 0),
    ("walk", 1.6, 0), ("g1a", .0, .25), ("p6", .1, .2), ("g1b", .1, .2), ("p7", .1, .3), ("g1c", .2, .3),
    ("p8", .1, .2), ("stare", 2.9, 0), ("g1d", .0, .45),
    ("p9", .3, .1), ("g2a", .0, .1), ("freeze", .9, 0), ("g2b", .05, .2), ("p10", .1, .3),
    ("in204", 1.2, 0), ("op1", .05, .2), ("p11", .05, .15), ("op2", .1, .6),
    ("reach", 1.5, 0), ("p12", .15, .2), ("step", 1.3, 0), ("g1e", .0, .2), ("turn", 1.2, 0),
    ("p13", .0, .3), ("g1f", .1, .4), ("g2c", .3, .2), ("g1g", .15, .3), ("beat", 1.2, 0),
    ("n5", .1, .6), ("end", 3.4, 0),
]
SILENT_DUR = {k: pre for k, pre, _ in SEQ}

asr = WhisperModel("small.en", device="cpu", compute_type="int8")


def norm(s):
    s = s.lower().replace("forty-seven", "47").replace("two-oh-four", "204")
    s = re.sub(r"[^a-z0-9]", "", s)
    return {"uhhh": "uh", "uhh": "uh", "shhh": "shh", "sh": "shh", "oh": "uh", "mister": "mr"}.get(s, s)


def trim(a):
    env = np.convolve(np.abs(a), np.ones(441) / 441, mode="same")
    nz = np.where(env > 0.006)[0]
    if not len(nz):
        return a
    return a[max(0, nz[0] - 1500): min(len(a), nz[-1] + 3000)]


def transcribe(a):
    a16 = librosa.resample(a, orig_sr=SR, target_sr=16000)
    segs, _ = asr.transcribe(a16, beam_size=5, word_timestamps=True)
    return [(w.word.strip(), w.start, w.end) for s in segs for w in s.words]


def align(text, ws, offset):
    script = text.split()
    sn = [norm(w) for w in script]
    hn = [norm(w) for w, _, _ in ws]
    times = [None] * len(script)
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, sn, hn, autojunk=False).get_opcodes():
        if op == "equal":
            for k in range(i2 - i1):
                times[i1 + k] = (ws[j1 + k][1], ws[j1 + k][2])
        elif op == "replace":
            ni, nj = i2 - i1, j2 - j1
            for k in range(ni):
                ja, jb = j1 + (k * nj) // ni, j1 + max((k * nj) // ni, ((k + 1) * nj) // ni - 1)
                times[i1 + k] = (ws[ja][1], ws[jb][2])
    for i in range(len(times)):
        if times[i] is None:
            prev = next((times[j][1] for j in range(i - 1, -1, -1) if times[j]), 0.0)
            nxt = next((times[j][0] for j in range(i + 1, len(times)) if times[j]), prev + 0.4)
            times[i] = (prev, max(prev + 0.15, nxt))
    return [{"w": w, "a": round(offset + a, 3), "b": round(offset + b, 3)} for w, (a, b) in zip(script, times)]


def envelope(a, offset, dur):
    """mouth-open amount at 30 fps over the whole entry"""
    hop = SR // 30
    n = int(round(dur * 30))
    out = np.zeros(n)
    rms = np.sqrt(np.convolve(a ** 2, np.ones(hop) / hop, mode="same"))[::hop]
    o = int(round(offset * 30))
    out[o:o + len(rms)] = rms[: max(0, n - o)]
    pk = np.percentile(rms, 95) + 1e-6
    return [round(float(min(1, x / pk)), 2) for x in out]


timeline, track, tg = [], [], 0.0
for sid, pre, post in SEQ:
    if sid not in LINES:
        dur = pre
        track.append(np.zeros(int(round(dur * SR)), np.float32))
        timeline.append({"id": sid, "start": round(tg, 3), "dur": round(dur, 3), "spk": None, "words": [], "env": []})
        tg += dur
        continue
    spk, text = LINES[sid]
    a, _ = librosa.load(f"voice/{sid}.mp3", sr=SR, mono=True)
    a = trim(a.astype(np.float32))
    ws = transcribe(a)
    words = align(text, ws, pre)
    seg = np.concatenate([np.zeros(int(pre * SR), np.float32), a, np.zeros(int(post * SR), np.float32)])
    dur = len(seg) / SR
    track.append(seg)
    timeline.append({"id": sid, "start": round(tg, 3), "dur": round(dur, 3), "spk": spk, "words": words,
                     "env": envelope(a, pre, dur)})
    print(f"{sid:6s} {dur:5.2f}s | {' '.join(w for w, _, _ in ws)}", flush=True)
    tg += dur

sf.write("build/voice.wav", np.concatenate(track), SR)
json.dump(timeline, open("build/timeline.json", "w"), indent=1)
open("timeline.js", "w").write("window.TL = " + json.dumps(timeline) + ";\n")
print("TOTAL", round(tg, 2), "s")
