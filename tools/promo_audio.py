"""Soundtrack for the Action Cube promo: smooth electric pulses, one per event in the scene.

Run from the project root:  python tools/promo_audio.py
Reads the cue list below (time in seconds, kind) as logged by projects/cube-promo.html (window.__cues),
writes promo/soundtrack.wav. Everything is synthesised here with numpy; no samples are used.
"""
import json
import os
import sys
import wave
import numpy as np

SR = 44100
LEAD = 0.3          # silence before the scene's t = 0
LENGTH = 33.5       # seconds
CUES = [[0.565, "caption"], [1.512, "summon"], [3.474, "caption"], [4.232, "hover"], [5.534, "hover"], [6.728, "hover"],
        [7.669, "caption"], [8.307, "select"], [9.862, "caption"], [10.504, "switch"], [11.912, "switch"], [13.864, "caption"],
        [14.206, "hover"], [14.908, "switch"], [16.302, "switch"], [18.463, "caption"], [19.007, "switch"], [20.201, "switch"],
        [21.401, "switch"], [23.168, "caption"], [23.802, "morph"], [24.803, "morph"], [26.011, "morph"], [27.202, "morph"],
        [28.606, "select"], [29.404, "end"]]

rng = np.random.default_rng(7)


def t_(dur):
    return np.arange(int(dur * SR)) / SR


def decay(dur, tau, attack=0.004):
    t = t_(dur)
    return np.minimum(t / attack, 1.0) * np.exp(-t / tau)


def sweep(f0, f1, dur):
    """phase of an exponential sweep from f0 to f1"""
    t = t_(dur)
    k = np.log(f1 / f0) / dur
    return 2 * np.pi * f0 * (np.exp(k * t) - 1) / k if abs(k) > 1e-9 else 2 * np.pi * f0 * t


def smooth(x, n):
    """cheap low-pass: moving average"""
    return np.convolve(x, np.ones(n) / n, mode="same")


def noise(dur, lo=1, hi=1):
    x = rng.standard_normal(int(dur * SR))
    x = smooth(x, lo)                      # low-pass
    return x - smooth(x, hi) if hi > 1 else x  # optional high-pass


def fm(f0, f1, dur, mod_hz, index):
    return np.sin(sweep(f0, f1, dur) + index * np.sin(2 * np.pi * mod_hz * t_(dur)))


def hover():
    d = 0.07
    return np.sin(sweep(2500, 1500, d)) * decay(d, .016) * .5 + noise(d, 2, 40) * decay(d, .004) * .25


def caption():
    d = 0.35
    air = noise(d, 6, 200) * np.sin(np.pi * t_(d) / d) ** 2
    return air * .22 + np.sin(sweep(700, 980, d)) * decay(d, .09, .05) * .06


def switch():
    d = 0.6
    out = np.zeros(int(d * SR))
    body = fm(165, 340, .26, 48, 2.4) * decay(.26, .09, .012)
    out[:len(body)] += body * .55
    for at in (0.0, 0.13):                 # the two detents
        c = np.sin(sweep(900, 520, .05)) * decay(.05, .012) * .5 + noise(.05, 2, 30) * decay(.05, .005) * .3
        i = int(at * SR); out[i:i + len(c)] += c
    whoosh = noise(d, 14, 500) * np.sin(np.pi * t_(d) / d) ** 2
    return out + whoosh * .5


def select():
    d = 0.6
    out = np.zeros(int(d * SR))
    thump = np.sin(sweep(150, 52, .26)) * decay(.26, .08, .003)
    zap = fm(1200, 400, .05, 310, 5) * decay(.05, .012)
    ping = (np.sin(2 * np.pi * 1320 * t_(.5)) + .5 * np.sin(2 * np.pi * 1980 * t_(.5))) * decay(.5, .13, .006)
    out[:len(thump)] += thump * .9; out[:len(zap)] += zap * .22; out[:len(ping)] += ping * .2
    return out


def summon():
    d = 0.9
    out = np.zeros(int(d * SR))
    rise = fm(110, 520, .5, 37, 3) * np.sin(np.pi * t_(.5) / .5) ** 1.5
    out[:len(rise)] += rise * .45
    s = select(); i = int(.34 * SR); n = min(len(s), len(out) - i); out[i:i + n] += s[:n] * .9
    return out


def morph(freq):
    d = 0.5
    pluck = (np.sin(2 * np.pi * freq * t_(d)) + .4 * np.sin(2 * np.pi * freq * 1.5 * t_(d))) * decay(d, .11, .004)
    zap = fm(freq * 2, freq, .06, 220, 4) * decay(.06, .015)
    out = pluck * .4
    out[:len(zap)] += zap * .16
    return out


def end():
    d = 3.6
    t = t_(d)
    env = np.minimum(t / .5, 1.0) * np.exp(-np.maximum(t - .8, 0) / 1.1)
    chord = sum(np.sin(2 * np.pi * f * t + p) * g for f, g, p in [(110, .5, 0), (220, .6, .3), (277.18, .35, .9), (329.63, .4, 1.7), (440, .3, .2), (659.25, .16, 2.1)])
    return chord * env * .26


def key():
    d = 0.04
    return noise(d, 2, 25) * decay(d, .006) * .35 + np.sin(sweep(3200, 2600, d)) * decay(d, .008) * .12


def main():
    global CUES, LENGTH
    out_path = "promo/soundtrack.wav"
    if len(sys.argv) > 1:                  # promo_audio.py cues.json out.wav length
        CUES = json.load(open(sys.argv[1]))
        out_path = sys.argv[2]
        LENGTH = float(sys.argv[3])
    n = int((LENGTH + 1.5) * SR)
    L = np.zeros(n); R = np.zeros(n)

    def put(sig, at, pan=0.0, gain=1.0):
        i = int((at + LEAD) * SR); m = min(len(sig), n - i)
        if m <= 0: return
        L[i:i + m] += sig[:m] * gain * (1 - max(pan, 0) * .6)
        R[i:i + m] += sig[:m] * gain * (1 + min(pan, 0) * .6)

    notes = [659.25, 739.99, 880.0, 987.77]; k = 0
    for at, kind in CUES:
        if kind == "hover": put(hover(), at, rng.uniform(-.5, .5), .8)
        elif kind == "caption": put(caption(), at - .12, 0, .7)
        elif kind == "switch": put(switch(), at, rng.uniform(-.25, .25), .85)
        elif kind == "select": put(select(), at, 0, .9)
        elif kind == "summon": put(summon(), at - .1, 0, 1.0)
        elif kind == "morph": put(morph(notes[k % 4]), at, (-.4, .4)[k % 2], .9); k += 1
        elif kind == "end": put(end(), at, 0, 1.0)
        elif kind == "key": put(key(), at, rng.uniform(-.3, .3), .7)

    # a quiet bed under everything: low sines with a slow pulse, like current in a wire
    t = np.arange(n) / SR
    pulse = .6 + .4 * np.sin(2 * np.pi * .5 * t) ** 2
    bed = (np.sin(2 * np.pi * 55 * t) * .5 + np.sin(2 * np.pi * 82.41 * t + .4) * .3 + np.sin(2 * np.pi * 110.3 * t) * .16) * pulse
    shimmer = smooth(rng.standard_normal(n), 3) - smooth(rng.standard_normal(n), 60)
    fade = np.minimum(t / 1.2, 1.0) * np.minimum(np.maximum(LENGTH + .3 - t, 0) / 2.5, 1.0)
    L += (bed * .075 + shimmer * .004) * fade; R += (bed * .075 - shimmer * .004) * fade

    # a small room: a few soft echoes, slightly different left and right
    def room(x, taps):
        y = x.copy()
        for delay, g in taps:
            i = int(delay * SR); y[i:] += x[:-i] * g
        return y
    L = room(L, [(.083, .24), (.151, .17), (.263, .1), (.397, .06)])
    R = room(R, [(.097, .24), (.173, .17), (.241, .1), (.431, .06)])

    out_len = int(LENGTH * SR)
    st = np.stack([L[:out_len], R[:out_len]], axis=1)
    st[-int(.4 * SR):] *= np.linspace(1, 0, int(.4 * SR))[:, None]
    st = np.tanh(st * 1.15)                      # gentle limiting
    st *= .89 / np.max(np.abs(st))
    os.makedirs("promo", exist_ok=True)
    with wave.open(out_path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((st * 32767).astype("<i2").tobytes())
    print(out_path, round(out_len / SR, 2), "s, peak", round(float(np.max(np.abs(st))), 3))


if __name__ == "__main__":
    main()
