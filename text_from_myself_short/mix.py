"""Score + SFX synced to timeline.json, voice polish (muffled voice at the door), final mux.

Usage: python3 mix.py video_without_audio.mp4 output.mp4
"""
import json, subprocess, sys
import numpy as np, soundfile as sf, librosa

SR = 44100
TL = json.load(open("build/timeline.json"))
TOTAL = TL[-1]["start"] + TL[-1]["dur"]
N = int(TOTAL * SR) + SR
rng = np.random.default_rng(7)
S = {s["id"]: s for s in TL}
st = lambda s: S[s]["start"]
du = lambda s: S[s]["dur"]
lerp = lambda a, b, t: a + (b - a) * t


def cue(shot, word, n=0, fb=0.0):
    k = 0
    for w in S[shot]["words"]:
        if "".join(c for c in w["w"].lower() if c.isalnum() or c in "':") == word:
            if k == n:
                return w["a"]
            k += 1
    return fb


def add(buf, sig, at, gain=1.0):
    i = int(at * SR)
    if i < 0:
        sig, i = sig[-i:], 0
    j = min(len(buf), i + len(sig))
    if j > i:
        buf[i:j] += sig[: j - i] * gain


def tt(d): return np.arange(int(d * SR)) / SR
def noise(d, v=1.0): return rng.standard_normal(int(d * SR)) * v


def lp(x, c):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 / np.sqrt(1 + (f / c) ** 4)
    return np.fft.irfft(X, len(x))


def hp(x, c):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= 1 / np.sqrt(1 + (c / np.maximum(f, 1)) ** 4)
    return np.fft.irfft(X, len(x))


def bp(x, lo, hi): return lp(hp(x, lo), hi)


def reverb(x, secs=1.8, wet=.25, damp=3000):
    n = int(secs * SR)
    ir = lp(rng.standard_normal(n) * np.exp(-np.arange(n) / SR * (6.9 / secs)), damp)
    ir /= np.sqrt((ir ** 2).sum())
    nfft = 1 << (len(x) + n - 1).bit_length()
    y = np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(ir, nfft), nfft)[: len(x)]
    return x * (1 - wet) + y * wet * 3


m2f = lambda m: 440 * 2 ** ((m - 69) / 12)

# ------------------------------------------------------------------ SFX
sfx = np.zeros(N)


def buzz(d=.42, v=.5):
    t = tt(d); s = np.sign(np.sin(2 * np.pi * 150 * t)) * .5 + np.sin(2 * np.pi * 300 * t) * .5
    s = lp(s, 900) * np.minimum(1, t / .01) * np.minimum(1, (d - t) / .03)
    return (s + bp(noise(d), 1500, 4000) * .15 * (np.sin(2 * np.pi * 75 * t) > 0)) * v


def ping(v=.35, f=1318.5, dark=False):
    t = tt(.9); fs = [f, f * 1.5] if not dark else [f * .5, f * .5 * 1.189]
    s = sum(np.sin(2 * np.pi * ff * t + i) * np.exp(-t * 7) * (1 if i == 0 else .7) for i, ff in enumerate(fs))
    s[: int(.12 * SR)] *= 1  # two-note chime: second note delayed
    sec = np.zeros_like(s); k = int(.09 * SR); sec[k:] = np.sin(2 * np.pi * fs[1] * t[: len(t) - k]) * np.exp(-t[: len(t) - k] * 6)
    return (np.sin(2 * np.pi * fs[0] * t) * np.exp(-t * 9) + sec * .8) * v


def knock(v=.9):
    t = tt(.35)
    body = np.sin(2 * np.pi * 95 * t * (1 - .3 * t)) * np.exp(-t * 26) + np.sin(2 * np.pi * 180 * t) * np.exp(-t * 40) * .5
    return (body + lp(noise(.35), 2500) * np.exp(-t * 60) * .9) * v


def tap(v=.5):
    t = tt(.45)
    return (hp(noise(.45), 3000) * np.exp(-t * 120) * 1.2 + sum(np.sin(2 * np.pi * f * t) * np.exp(-t * 18) for f in [2350, 3720, 5010]) * .25) * v


def click(v=.25, f=3000):
    t = tt(.04); return bp(noise(.04), f * .6, f * 1.6) * np.exp(-t * 180) * v


def whoosh(d=.5, v=.4, f0=400, f1=3000, rev=False):
    x = noise(d); n = len(x); o = np.zeros(n)
    for k in range(10):
        a, b = k * n // 10, (k + 1) * n // 10; f = lerp(f0, f1, k / 9); o[a:b] = bp(x[a:b], f * .5, f * 1.5)
    e = np.sin(np.linspace(0, np.pi, n)) ** 2
    o *= e
    return (o[::-1] if rev else o) * v


def boom(v=.9, f=48, d=2.4):
    t = tt(d); return (np.sin(2 * np.pi * f * t * (1 - .15 * t / d)) * np.exp(-t * 1.6) + lp(noise(d), 300) * np.exp(-t * 3) * .5) * v


def rattle(d=1.0, v=.3):
    t = tt(d); r = np.zeros(len(t))
    for k in np.arange(0, d, .055):
        add_i = int(k * SR); seg = bp(noise(.05), 1500, 6000) * np.exp(-tt(.05) * 90) * (0.6 + .4 * rng.random())
        r[add_i: add_i + len(seg)] += seg[: len(r) - add_i]
    return (r + sum(np.sin(2 * np.pi * f * t) * .05 for f in [1760, 2630])) * v * np.minimum(1, (d - t) / .1)


def slam(v=1.0):
    t = tt(1.2)
    return (np.sin(2 * np.pi * 70 * t) * np.exp(-t * 14) + lp(noise(1.2), 1800) * np.exp(-t * 22) * .8 + rattle(1.2, .5) * np.exp(-t * 5)) * v


def beep(v=.25):
    t = tt(.12); return np.sign(np.sin(2 * np.pi * 2000 * t)) * .5 * v * np.minimum(1, (0.12 - t) / .01)


def wind(d, v=.25):
    x = noise(d); m = np.interp(np.arange(len(x)), np.linspace(0, len(x), 12), 0.4 + .6 * rng.random(12))
    return bp(x, 300, 1400) * m * v * np.minimum(1, np.minimum(tt(d), d - tt(d)) / .4)


# times mirroring app.js
G = lambda s, local: st(s) + local
T_door = G("says", cue("says", "don't", 0, .5) - .05)
T_ans = G("text2", cue("text2", "whatever", 0, .8) - .05)
T_win = G("window", cue("window", "lock", 0, .8) - .05)
T_who = G("reply", cue("reply", "who", 0, 1.5) - .05)
T_you = G("answer", cue("answer", "you", 0, 1.2) - .05)
T_turn = G("last", cue("last", "now", 0, 1) - .05)

add(sfx, buzz(), st("hook") + .45); add(sfx, buzz(), st("hook") + 1.25)
sw = cue("own", "from", 0, .9); add(sfx, whoosh(.45, .25, 300, 1500), G("own", sw - .4))
for T in [T_door, T_ans, T_win, T_you]:
    add(sfx, ping(.32), T)
add(sfx, ping(.4, dark=True), T_turn)
for kt in [.25, .7, 1.15]:
    add(sfx, knock(), G("knock", kt))
# laugh: soft exhale-y chuckle (filtered noise puffs)
for k in range(3):
    add(sfx, bp(noise(.12), 300, 1200) * np.hanning(int(.12 * SR)) * .12, G("laugh", .4 + k * .16))
# window
add(sfx, wind(du("open") + .4, .22), st("open"))
slamT = cue("slam", "shut", 0, .7)
add(sfx, wind(slamT + .1, .22) * np.linspace(1, .2, int((slamT + .1) * SR)), st("slam"))
add(sfx, slam(), G("slam", slamT))
gl_end = S["slam"]["words"][-1]["b"]
for i, off in enumerate([.3, .75, 1.2]):
    add(sfx, tap(.6), G("slam", gl_end + off))
# typing "who is this??"
sendAt = T_who - st("reply")
for k, x in enumerate(np.linspace(.2, sendAt - .25, len("who is this??"))):
    add(sfx, click(.18, 2600 + 400 * (k % 3)), G("reply", x))
add(sfx, whoosh(.35, .3, 800, 4000), T_who - .05)
# reply reveal: deep boom
add(sfx, boom(.8), T_you + .05)
# doorknob jiggles
ta = cue("knob", "doorknob", 0, 2.5)
add(sfx, rattle(du("knob") - ta + .4, .35), G("knob", ta - .2))
add(sfx, rattle(.9, .35) * np.linspace(1, 0, int(.9 * SR)), st("lock"))
add(sfx, knock(.4)[: int(.1 * SR)] * 2, G("lock", .95))  # final thunk of the latch holding
# clock flip
add(sfx, beep(.3), G("clock", cue("clock", "3:08", 0, 1.2)))
add(sfx, boom(.55, 40, 2.0), G("clock", cue("clock", "understand", 0, 3)))
# flashback rewind
add(sfx, whoosh(.7, .35, 3000, 300, rev=True), st("past") - .3)
for k in range(3):
    add(sfx, bp(noise(.12), 300, 1200) * np.hanning(int(.12 * SR)) * .1, G("past", .55 + k * .16))
# final typing + send + the buzz that starts it all again
for k, x in enumerate(np.linspace(.1, 1.5, len("don't open the door"))):
    add(sfx, click(.18, 2600 + 400 * (k % 3)), G("send", x))
add(sfx, whoosh(.35, .3, 800, 4000), G("send", 1.72))
add(sfx, buzz(.5, .6), TOTAL - .62)

# ------------------------------------------------------------------ score: dark soft pads + heartbeat
music = np.zeros(N)


def pad(notes, t0, t1, v=.18):
    d = t1 - t0; t = tt(d)
    s = sum(np.sin(2 * np.pi * m2f(n) * dt * t + p) for n in notes for dt, p in [(1, 0), (1.003, 1.3), (.997, 2.1)])
    a = min(1.2, d / 3); e = np.minimum(1, t / a) * np.minimum(1, (d - t) / a)
    add(music, lp(s, 1800) * e * v / len(notes), t0)


def heartbeat(t0, t1, bpm0, bpm1, v=.55):
    t = t0
    while t < t1:
        u = (t - t0) / max(1e-6, t1 - t0); bpm = lerp(bpm0, bpm1, u)
        for off, g in [(0, 1), (.16, .65)]:
            x = tt(.25); add(music, np.sin(2 * np.pi * 55 * x * (1 - .5 * x)) * np.exp(-x * 22) * v * g, t + off)
        t += 60 / bpm


# Dm  - Bb - Gm - A  progression of slow pads
prog = [[50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 55, 58], [45, 52, 57, 61]]
cur = 0.0
k = 0
while cur < st("knob"):
    pad(prog[k % 4], cur, cur + 4.4, .2); cur += 4; k += 1
# soft music box motif at the start (curious, lonely)
for i, (n, at) in enumerate([(74, .6), (77, 1.0), (81, 1.4), (79, 2.2), (77, 2.6), (74, 3.0)]):
    x = tt(1.2); add(music, sum(np.sin(2 * np.pi * m2f(n) * h * x) * a for h, a in [(1, 1), (3, .2), (5, .08)]) * np.exp(-x * 4) * .12, at)
heartbeat(st("knock") + 1.6, st("knob"), 70, 118, .5)
# the knocking stops: music drops out, a single low drone holds
drone_t0 = st("knob"); drone_t1 = st("clock") + cue("clock", "understand", 0, 3)
x = tt(drone_t1 - drone_t0); add(music, lp(np.sin(2 * np.pi * 36.7 * x) + .4 * np.sin(2 * np.pi * 73.4 * x * 1.002), 400) * np.minimum(1, x / 1.5) * np.minimum(1, (drone_t1 - drone_t0 - x) / .5) * .3, drone_t0)
# resolution: realisation chord swells under the ending
pad([50, 57, 62, 65, 69], drone_t1 - .2, TOTAL - .8, .26)
pad([38, 45], drone_t1 - .2, TOTAL - .8, .22)

music = reverb(lp(music, 8000), 2.6, .35)
sfx = reverb(sfx, .8, .1)

# ------------------------------------------------------------------ voice: resample, muffle the voice behind the door
v, vsr = sf.read("build/voice.wav", dtype="float32")
v = librosa.resample(v, orig_sr=vsr, target_sr=SR).astype(np.float64)
a, b = int(st("momsay") * SR), int((st("momsay") + du("momsay")) * SR)
mseg = v[a:b]
mseg = bp(mseg, 350, 1700) * 1.8
mseg = reverb(mseg, .5, .35, 1500)
v[a:b] = mseg
v = np.pad(v, (0, max(0, N - len(v))))[:N]
sf.write("build/voice_pre.wav", np.clip(v, -1, 1), SR)
sf.write("build/music.wav", music / (np.abs(music).max() + 1e-9) * .8, SR)
sf.write("build/sfx.wav", sfx / (np.abs(sfx).max() + 1e-9) * .9, SR)

subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "build/voice_pre.wav", "-af",
                "highpass=f=70,equalizer=f=200:t=q:w=1:g=1.5,equalizer=f=3500:t=q:w=1.4:g=1.5,deesser=i=0.4,"
                "acompressor=threshold=0.1:ratio=2.5:attack=10:release=150:makeup=1.5",
                "build/voice44.wav"], check=True)
vid, out = sys.argv[1], sys.argv[2]
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", vid, "-i", "build/voice44.wav", "-i", "build/music.wav", "-i", "build/sfx.wav",
                "-filter_complex",
                "[1:a]volume=1.5,asplit=2[v][vk];"
                "[2:a]volume=0.42[m];[3:a]volume=0.62[s];"
                "[m][vk]sidechaincompress=threshold=0.05:ratio=4:attack=30:release=400[md];"
                "[v][md][s]amix=inputs=3:normalize=0,alimiter=limit=0.93,loudnorm=I=-14:TP=-1.2:LRA=11[a]",
                "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
                "-movflags", "+faststart", "-shortest", out], check=True)
print("done", out, round(TOTAL, 2))
