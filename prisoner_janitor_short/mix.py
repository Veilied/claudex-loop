"""Comedic score + cartoon SFX synced to timeline.json, voice polish, final mux.

Usage: python3 mix.py video_without_audio.mp4 output.mp4
"""
import json, re, subprocess, sys
import numpy as np, soundfile as sf, librosa

SR = 44100
TL = json.load(open("build/timeline.json"))
TOTAL = TL[-1]["start"] + TL[-1]["dur"]
N = int(TOTAL * SR) + SR
rng = np.random.default_rng(11)
S = {s["id"]: s for s in TL}
st = lambda s: S[s]["start"]
du = lambda s: S[s]["dur"]
lerp = lambda a, b, t: a + (b - a) * t
m2f = lambda m: 440 * 2 ** ((m - 69) / 12)


def cue(shot, word, n=0, fb=0.0):          # same normalisation as core.js cue()
    k = 0
    for w in S[shot]["words"]:
        if re.sub(r"[^a-z0-9']", "", w["w"].lower()) == word:
            if k == n:
                return w["a"]
            k += 1
    return fb


G = lambda s, local: st(s) + local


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


def env(t, a, d):  # attack, total
    return np.minimum(1, t / max(a, 1e-4)) * np.minimum(1, np.maximum(0, d - t) / .02)


def saw(f, t): return 2 * ((f * t) % 1) - 1


# ------------------------------------------------------------------ instruments
def pluck(n, d=.45, v=.3, bright=1.0):           # marimba-ish
    t = tt(d); f = m2f(n)
    s = np.sin(2 * np.pi * f * t) * np.exp(-t * 7) + np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 30) * .25 * bright + np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 14) * .2
    return s * env(t, .003, d) * v


def pizz(n, d=.3, v=.4):                        # pizzicato double bass / cello
    t = tt(d); f = m2f(n)
    s = sum(np.sin(2 * np.pi * f * h * t) * a for h, a in [(1, 1), (2, .5), (3, .25), (4, .12)]) * np.exp(-t * 11)
    return lp(s, 2500) * env(t, .004, d) * v


def glock(n, d=1.0, v=.18):
    t = tt(d); f = m2f(n)
    return (np.sin(2 * np.pi * f * t) + .35 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 4)) * np.exp(-t * 3.5) * env(t, .002, d) * v


def bass(n, d=.4, v=.35):
    t = tt(d); f = m2f(n)
    return lp(np.sin(2 * np.pi * f * t) + .3 * saw(f, t), 600) * np.exp(-t * 4) * env(t, .005, d) * v


def pad(n_list, d, v=.12, cut=1600):
    t = tt(d)
    s = sum(saw(m2f(n) * dt, t) for n in n_list for dt in (1, 1.004, .996))
    a = min(.8, d / 3)
    return lp(s, cut) * np.minimum(1, t / a) * np.minimum(1, (d - t) / a) * v / len(n_list)


def brass(n, d, v=.3, bend=0.0, vib=0.0):
    t = tt(d); f = m2f(n) * (1 + bend * t / d) * (1 + vib * np.sin(2 * np.pi * 5.5 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = sum(np.sin(ph * h) / h ** .8 for h in range(1, 9))
    lo, hi = lp(s, 700), lp(s, 2800)
    wah = np.sin(np.pi * np.minimum(1, t / d)) ** .7
    return (lo * (1 - wah) + hi * wah) * env(t, .04, d) * np.minimum(1, (d - t) / .12) * v


def kick(v=.5):
    t = tt(.25); return np.sin(2 * np.pi * 60 * t * (1 - .5 * t)) * np.exp(-t * 18) * v


def snap(v=.25):
    t = tt(.15); return bp(noise(.15), 1500, 7000) * np.exp(-t * 40) * v


def hat(v=.08):
    t = tt(.05); return hp(noise(.05), 7000) * np.exp(-t * 90) * v


# ------------------------------------------------------------------ SFX
def ding(v=.35, f=1568):
    t = tt(1.2)
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 4) + .4 * np.sin(2 * np.pi * f * 2.01 * t) * np.exp(-t * 6) + .2 * np.sin(2 * np.pi * f * 3 * t) * np.exp(-t * 9)) * v


def sparkle(v=.18, d=1.0):
    out = np.zeros(int(d * SR))
    for k in range(9):
        g = glock(84 + [0, 4, 7, 12, 16, 19, 24, 19, 24][k], .6, 1.0)
        add(out, g, k * d / 12)
    return out * v


def boing(v=.3, f0=220, d=.5):
    t = tt(d); f = f0 * (1 + .6 * np.exp(-t * 6) * np.sin(2 * np.pi * 12 * t)) * (1 + t)
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t * 5) * env(t, .005, d) * v


def pop(v=.4):
    t = tt(.12); f = 900 * np.exp(-t * 25) + 300
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 35) * v


def whoosh(d=.5, v=.4, f0=400, f1=3000):
    x = noise(d); n = len(x); o = np.zeros(n)
    for k in range(10):
        a, b = k * n // 10, (k + 1) * n // 10; f = lerp(f0, f1, k / 9); o[a:b] = bp(x[a:b], f * .5, f * 1.5)
    return o * np.sin(np.linspace(0, np.pi, n)) ** 2 * v


def siren(d, v=.3):
    t = tt(d)
    f = 650 + 350 * (0.5 + 0.5 * np.sin(2 * np.pi * .55 * t - np.pi / 2))   # wail
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph) + .3 * np.sin(2 * ph) + .15 * np.sign(np.sin(ph))
    return bp(s, 400, 3500) * np.minimum(1, t / 1.2) * np.minimum(1, (d - t) / .8) * v


def screech(d=.7, v=.25):
    t = tt(d); f = 1800 + 300 * np.sin(2 * np.pi * 9 * t)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * .5 + bp(noise(d), 1500, 4000)
    return s * env(t, .03, d) * np.exp(-t * 1.5) * v


def thud(v=.7, f=70, d=.5):
    t = tt(d); return (np.sin(2 * np.pi * f * t * (1 - .3 * t)) * np.exp(-t * 14) + lp(noise(d), 1500) * np.exp(-t * 40) * .5) * v


def clang(v=.8):
    t = tt(1.6)
    metal = sum(np.sin(2 * np.pi * f * t) * np.exp(-t * dcy) * a for f, dcy, a in [(212, 3, .5), (531, 4, .4), (1187, 6, .3), (2290, 9, .2)])
    return (metal + thud(1, 65, 1.6) * .8 + bp(noise(1.6), 2000, 7000) * np.exp(-t * 30) * .4) * v


def slide(d=.45, v=.3):
    t = tt(d); return bp(noise(d), 600, 3000) * (0.6 + .4 * np.sin(2 * np.pi * 37 * t)) * env(t, .05, d) * v


def scratch(v=.5):
    d = .55; t = tt(d); f = 300 + 1400 * np.abs(np.sin(2 * np.pi * 2.6 * t))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return (np.sign(np.sin(ph)) * .3 + bp(noise(d), 800, 5000) * .7) * env(t, .005, d) * np.exp(-t * 1.5) * v


def tick(v=.35, hi=True):
    t = tt(.06); return bp(noise(.06), 2500 if hi else 1500, 6000) * np.exp(-t * 160) * v + np.sin(2 * np.pi * (2400 if hi else 1800) * t) * np.exp(-t * 120) * v * .5


def gulp(v=.35):
    t = tt(.25); f = 500 * np.exp(-t * 6) + 120
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / .25) * v


def step(v=.18):
    t = tt(.12); return (lp(noise(.12), 900) * np.exp(-t * 50) + np.sin(2 * np.pi * 110 * t) * np.exp(-t * 40) * .5) * v


def footsteps(t0, t1, rate, v=.16):
    t = t0
    while t < t1:
        add(sfx, step(v * (0.8 + .4 * rng.random())), t); t += 1 / rate


def cricket(d, v=.08):
    out = np.zeros(int(d * SR)); t = 0.1
    while t < d - .3:
        for k in range(3):
            x = tt(.035); add(out, np.sin(2 * np.pi * 4600 * x) * np.sin(np.pi * x / .035) * v, t + k * .05)
        t += .55 + rng.random() * .25
    return out


def birds(d, v=.07):
    out = np.zeros(int(d * SR)); t = .2
    while t < d - .4:
        for k in range(2 + int(rng.random() * 3)):
            x = tt(.09); f = 2600 + 1200 * np.sin(np.pi * x / .09) + rng.random() * 500
            add(out, np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * x / .09) * v, t + k * .11)
        t += .5 + rng.random() * .6
    return out


def creak(d=.8, v=.25):
    t = tt(d); f = 140 + 60 * np.sin(2 * np.pi * 1.3 * t)
    pulses = (np.sin(2 * np.pi * np.cumsum(f) / SR) > .97).astype(float)
    return bp(pulses, 300, 2500) * env(t, .05, d) * v * 3


def rustle(d=.5, v=.2):
    t = tt(d); return bp(noise(d), 2000, 8000) * (0.4 + .6 * np.abs(np.sin(2 * np.pi * 9 * t))) * env(t, .03, d) * np.minimum(1, (d - t) / .2) * v


def stinger(v=.35):                           # "dun dun DUN"
    out = np.zeros(int(2.2 * SR))
    for at, n, d in [(0, 43, .22), (.26, 43, .22), (.55, 42, 1.5)]:
        add(out, brass(n, d, 1, vib=.004 if d > 1 else 0) + brass(n + 12, d, .5), at)
    return lp(out, 2400) * v


def sad_trombone(v=.38):
    out = np.zeros(int(3.0 * SR))
    for k, (n, d) in enumerate([(58, .45), (57, .45), (56, .45), (55, 1.4)]):
        add(out, brass(n - 12, d, 1, vib=.012 if k == 3 else .004), k * .5)
    return out * v


def choir(d, v=.22):
    t = tt(d); s = np.zeros(len(t))
    for n in [60, 64, 67, 72, 76]:
        for dt in (1, 1.003, .997, 1.006):
            f = m2f(n) * dt * (1 + .004 * np.sin(2 * np.pi * 5 * t + n))
            s += saw(f, t)
    s = bp(s, 500, 1300) * .6 + bp(s, 2200, 3200) * .25   # "aah" formants
    return s * np.minimum(1, t / .6) * np.minimum(1, (d - t) / 1.0) * v / 20


sfx = np.zeros(N)
music = np.zeros(N)

# ---- scene 1: backyard
n1c1, n1c2, n1c3 = cue("n1", "in", 0, 3.7), cue("n1", "47", 0, 5.6), cue("n1", "just", 0, 7.4)
add(sfx, pop(.4), G("n1", n1c1 + 1.1))                       # cone placed
add(sfx, sparkle(.14, .8), G("n1", .2))
add(sfx, ding(.3, 1760), G("n1", n1c2 + .05)); add(sfx, pop(.35), G("n1", n1c2 + .05))
footsteps(G("n1", n1c3), G("n1", du("n1")), 6.5, .14)
for k in range(3):
    add(sfx, whoosh(.3, .15, 500, 1800), G("n1", n1c3 + .2 + k * .75))
n2c = cue("n2", "the", 0, 2.4)
T_siren = G("n2", n2c - .5)
sir = siren(st("car") - T_siren + .4, .2)
sir *= np.interp(np.arange(len(sir)), [0, len(sir) * .5, len(sir)], [1, .9, .35])
add(sfx, sir, T_siren)
add(sfx, screech(.8, .22), G("n2", n2c + 1.0))
footsteps(G("n2", n2c + 1.25), G("n2", n2c + 2.6), 4, .12)
# ---- car ride & cell
add(sfx, sad_trombone(.4), st("car") + .15)
car_hum = lp(noise(du("car") + .3), 180) * .18
add(sfx, car_hum * np.minimum(1, tt(du("car") + .3) / .3), st("car") - .1)
add(sfx, slide(.4, .3), G("n3", .15)); add(sfx, clang(.75), G("n3", .55))
add(sfx, thud(.8, 55, .6), G("n3", cue("n3", "sentenced", 0, .7)))
for k in range(4):
    add(sfx, tick(.12, False), G("think", .15 + k * .32))
p3c = cue("p3", "minute", 0, 1.0) - .25
add(sfx, whoosh(.35, .25, 300, 2500), G("p3", p3c - .1)); add(sfx, ding(.3, 2093), G("p3", p3c + .05))
add(sfx, ding(.32, 1568), G("p4", .2)); add(sfx, ding(.25, 2349), G("p4", .32))
add(sfx, sparkle(.22, 1.1), G("vest", .05))
add(sfx, whoosh(.4, .28, 1500, 300), G("n4", .1)); add(sfx, rustle(.35, .18), G("n4", .55))
add(sfx, sparkle(.14, .7), G("n4", .7))
footsteps(G("n4", cue("n4", "and", 0, 2.7)), G("n4", cue("n4", "and", 0, 2.7) + .8), 5, .12)
add(sfx, slide(.4, .22), st("exit") - .2)
footsteps(st("exit"), st("exit") + du("exit") * .8, 4.8, .15)
# ---- hallway: guard 1
for k in range(5):
    add(sfx, rustle(.25, .08), st("walk") + k * .34)                        # mop swishes
add(sfx, creak(.5, .2), st("g1a") - .05)
footsteps(st("g1a"), st("g1a") + .7, 5, .14)
add(sfx, boing(.2, 330, .35), G("g1a", .05))
m7 = cue("p7", "mop", 0, 1.2)
add(sfx, boing(.22, 440, .3), G("p7", m7 - .3))
add(sfx, boing(.25, 196, .6), G("g1c", .15))
for k in range(int(du("stare") / .5)):
    add(sfx, tick(.3, k % 2 == 0), st("stare") + .1 + k * .5)
add(sfx, gulp(.4), G("stare", 1.45))
for k in range(3):
    add(sfx, thud(.25, 120, .15), G("g1d", .45 + k * .16))
# ---- hallway: guard 2 / cell 204
add(sfx, scratch(.5), st("g2a") - .05)
add(sfx, ding(.35, 1046), st("freeze")); add(sfx, boing(.15, 660, .3), st("freeze") + .05)
footsteps(st("g2b"), st("g2b") + 1.0, 4.5, .16)
add(sfx, sparkle(.14, .7), G("p10", cue("p10", "love", 0, 1.5)))
add(sfx, slide(.5, .22), st("in204") - .1)
footsteps(st("in204"), st("in204") + 1.0, 5, .14)
add(sfx, thud(.3, 90, .3), G("op1", .2))
add(sfx, stinger(.32), G("op2", cue("op2", "own", 0, 1.5) - .05))
# ---- lobby
for k in range(4):
    add(sfx, step(.07), st("reach") + .1 + k * .37)
p12c = cue("p12", "finally", 0, 2.0) - .25
add(sfx, thud(.3, 140, .2), G("p12", p12c)); add(sfx, creak(.7, .22), G("p12", p12c + .05))
add(sfx, choir(du("p12") - p12c + du("step") + .2, .25), G("p12", p12c + .1))
add(sfx, birds(du("p12") - p12c + du("step"), .06), G("p12", p12c + .3))
add(sfx, scratch(.55), st("g1e") - .03)
add(sfx, rustle(.5, .22), st("p13") + .05)
footsteps(st("g2c"), st("g2c") + 1.1, 4.5, .14)
add(sfx, rustle(.35, .2), G("g2c", 1.05))
add(sfx, cricket(du("beat") + .4, .07), st("beat") - .1)
n5c = cue("n5", "they", 0, 3.6) - .1
add(sfx, sparkle(.2, 1.0), G("n5", n5c + .2)); add(sfx, ding(.25, 2093), G("n5", n5c + .1))
add(sfx, pop(.45), st("end") + .15); add(sfx, whoosh(.35, .2, 400, 2500), st("end"))


# ------------------------------------------------------------------ score
def groove(t0, t1, bpm, chords, v=1.0, style="bouncy"):
    """bouncy: marimba + bass (major), sneaky: pizzicato staccato walk."""
    beat = 60 / bpm; t = t0; k = 0
    while t < t1 - .05:
        ch = chords[(k // 4) % len(chords)]
        root = ch[0]
        if style == "bouncy":
            add(music, bass(root - 12, beat * .9, .32 * v), t) if k % 2 == 0 else add(music, bass(root - 5, beat * .6, .22 * v), t)
            pat = [ch[1], ch[2], ch[1] + 12, ch[2]]
            add(music, pluck(pat[k % 4] + 12, .4, .16 * v), t + beat * .5)
            if k % 2 == 0: add(music, pluck(ch[2] + 12, .3, .12 * v), t)
            add(music, hat(.05 * v), t + beat * .5)
            if k % 4 == 3: add(music, snap(.12 * v), t)
        elif style == "sneaky":
            walk = [root, root + 3, root + 5, root + 6, root + 7, root + 6, root + 5, root + 3]
            add(music, pizz(walk[k % 8] - 12, .22, .42 * v), t)
            if k % 2 == 1: add(music, pizz(walk[(k + 2) % 8] + 12, .15, .16 * v), t + beat * .5)
            add(music, hat(.035 * v), t + beat * .5)
        elif style == "happy":
            add(music, kick(.35 * v), t) if k % 2 == 0 else add(music, snap(.14 * v), t)
            add(music, bass(root - 12, beat * .8, .3 * v), t)
            mel = [ch[2] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24]
            add(music, glock(mel[k % 4], .8, .15 * v), t)
            add(music, pluck(ch[1] + 12, .3, .1 * v), t + beat * .5)
            add(music, hat(.05 * v), t + beat * .5)
        t += beat; k += 1


C, Am, F, Gc = [60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]
groove(0.0, T_siren + .2, 104, [C, Am, F, Gc], 1.0, "bouncy")               # proud backyard
add(music, pad([48, 55, 63], st("p2") - st("car") + du("p2") + 2.0, .10, 1200), st("car"))   # sad car / cell
add(music, pad([44, 51, 60], du("p2") + 1.5, .09, 1000), st("n3") + 1.0)
groove(st("p4"), st("stare"), 112, [[57], [57], [53], [52]], 1.0, "sneaky")     # the plan + first guard
groove(st("g1d") + .2, st("g2a") - .05, 112, [[57], [53]], .9, "sneaky")
groove(st("g2b") + .3, st("op2") + cue("op2", "own", 0, 1.5) - .1, 112, [[57], [52]], .85, "sneaky")
groove(st("reach") - .1, st("p12") + p12c, 92, [[57]], .9, "sneaky")              # tiptoe to the door
groove(st("n5") + .1, TOTAL - .4, 118, [C, F, Gc, C], .9, "happy")             # cheesy employee-of-the-month outro

music = reverb(lp(music, 9000), 1.6, .22)
sfx = reverb(sfx, .7, .1)

# ------------------------------------------------------------------ voice
v, vsr = sf.read("build/voice.wav", dtype="float32")
if v.ndim > 1: v = v.mean(1)
v = librosa.resample(v, orig_sr=vsr, target_sr=SR).astype(np.float64) if vsr != SR else v.astype(np.float64)
# Guard 1 shouts from off-screen in the lobby: a little room echo
a, b = int(st("g1e") * SR), int((st("g1e") + du("g1e")) * SR)
v[a:b] = reverb(v[a:b], .9, .22, 4000)
v = np.pad(v, (0, max(0, N - len(v))))[:N]
sf.write("build/voice_pre.wav", np.clip(v, -1, 1), SR)
sf.write("build/music.wav", music / (np.abs(music).max() + 1e-9) * .8, SR)
sf.write("build/sfx.wav", sfx / (np.abs(sfx).max() + 1e-9) * .9, SR)

subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "build/voice_pre.wav", "-af",
                "highpass=f=70,equalizer=f=220:t=q:w=1:g=1.2,equalizer=f=3200:t=q:w=1.4:g=1.8,deesser=i=0.4,"
                "acompressor=threshold=0.1:ratio=2.5:attack=8:release=140:makeup=1.5",
                "build/voice44.wav"], check=True)
vid, out = sys.argv[1], sys.argv[2]
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", vid, "-i", "build/voice44.wav", "-i", "build/music.wav", "-i", "build/sfx.wav",
                "-filter_complex",
                "[1:a]volume=1.5,asplit=2[v][vk];"
                "[2:a]volume=0.30[m];[3:a]volume=0.55[s];"
                "[m][vk]sidechaincompress=threshold=0.04:ratio=5:attack=25:release=350[md];"
                "[v][md][s]amix=inputs=3:normalize=0,alimiter=limit=0.93,loudnorm=I=-14:TP=-1.2:LRA=11[a]",
                "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", str(SR),
                "-movflags", "+faststart", "-shortest", out], check=True)
print("done", out, round(TOTAL, 2))
