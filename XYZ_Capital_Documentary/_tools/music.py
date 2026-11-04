"""A soft ambient pad for the film's music bed, synthesised from scratch
(no third-party audio). Usage: python3 -I music.py <seconds> <out.wav>"""
import math, struct, sys, wave

SECONDS, OUT = float(sys.argv[1]), sys.argv[2]
RATE = 24000
# Am9 -> Fmaj7 -> Cadd9 -> G6, a calm, unresolved loop.
CHORDS = [[220.0, 261.63, 329.63, 493.88], [174.61, 220.0, 261.63, 329.63],
          [130.81, 196.0, 261.63, 293.66], [196.0, 246.94, 293.66, 329.63]]
CHORD_LEN, FADE = 8.0, 2.5
n = int(SECONDS * RATE)
left, right = [0.0] * n, [0.0] * n
nchords = int(SECONDS // CHORD_LEN) + 2
for c in range(nchords):
    notes = CHORDS[c % len(CHORDS)]
    start = c * CHORD_LEN - FADE / 2
    end = start + CHORD_LEN + FADE
    for f in notes + [notes[0] / 2]:
        amp = 0.05 if f != notes[0] / 2 else 0.07
        s0, s1 = max(0, int(start * RATE)), min(n, int(end * RATE))
        for i in range(s0, s1):
            t = i / RATE
            local = t - start
            env = min(1.0, local / FADE, (end - t) / FADE)
            env = 0.5 - 0.5 * math.cos(math.pi * max(0.0, env))
            trem = 0.85 + 0.15 * math.sin(2 * math.pi * 0.13 * t + f)
            a = amp * env * trem
            left[i] += a * math.sin(2 * math.pi * f * t)
            right[i] += a * math.sin(2 * math.pi * f * 1.0025 * t + 0.6)
peak = max(max(abs(x) for x in left), max(abs(x) for x in right)) or 1
g = 0.5 / peak
with wave.open(OUT, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE)
    w.writeframes(b''.join(struct.pack('<hh', int(l * g * 32767), int(r * g * 32767)) for l, r in zip(left, right)))
print(f'music: {SECONDS:.1f}s -> {OUT}')
