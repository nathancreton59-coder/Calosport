# Bande-son fabriquée de zéro (aucun échantillon, aucune musique existante) : 120 battements/min, calée sur les images.
import numpy as np, sys, wave
SPORT = len(sys.argv) > 2 and sys.argv[2] == "sport"
SR = 48000; D = 22.0; N = int(SR * D); mix = np.zeros((N, 2)); rng = np.random.default_rng(4)
def put(x, t, g=1.0, pan=0.0):
    i = int(t * SR); x = x[: max(0, N - i)]; mix[i:i + len(x), 0] += x * g * (1 - max(0, pan)); mix[i:i + len(x), 1] += x * g * (1 + min(0, pan))
def T(d): return np.arange(int(SR * d)) / SR
def fin(x, a=.002, r=.02): n = int(SR * a); m = int(SR * r); x[:n] *= np.linspace(0, 1, n); x[-m:] *= np.linspace(1, 0, m); return x
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
def marimba(m, d=.5): t = T(d); f = hz(m); return fin(np.sin(2*np.pi*f*t)*np.exp(-t*7) + .35*np.sin(2*np.pi*f*4*t)*np.exp(-t*22) + .1*np.sin(2*np.pi*f*9.2*t)*np.exp(-t*50))
def basse(m, d=.42): t = T(d); f = hz(m); return fin((np.sin(2*np.pi*f*t) + .3*np.sin(4*np.pi*f*t) + .12*np.sin(6*np.pi*f*t)) * np.exp(-t*4), r=.05)
def kick(): t = T(.3); return fin(np.sin(2*np.pi*(48*t + 95*(1-np.exp(-t*32))/32)) * np.exp(-t*13))
def souffle(d, k): t = T(d); x = np.diff(rng.standard_normal(len(t) + 1)); return fin(x * np.exp(-t*k))
def clap(): return souffle(.16, 32) * .6
def clic(): t = T(.05); return fin(np.sin(2*np.pi*1500*t)*np.exp(-t*110) + .4*np.sin(2*np.pi*520*t)*np.exp(-t*70), r=.01)
def woosh(d=.3): t = T(d); x = np.convolve(rng.standard_normal(len(t)), np.ones(14)/14, "same"); return x * np.sin(np.pi*t/d)**2
f = lambda i: i / 30
# 0 – 2,5 s : la même note, chaque jour (question qui se répète)
put(kick(), 0, .9); put(marimba(60), 0, .5); put(marimba(67), 0, .35)
nb, pas = (5, 7.5) if SPORT else (7, 5.6)
for i in range(nb): put(marimba((60 + 2*i if i < 4 else 61) if SPORT else (67 if i < 6 else 73), .35), f(20 + i*pas), .5); put(clic(), f(20 + i*pas), .2)
mots = (75, 85, 99) if SPORT else (83, 92, 101)
for s, m in zip(mots, (60, 64, 67)): put(kick(), f(s), .8); put(marimba(m), f(s), .55)
# 4 – 17,5 s : rythme ; accords do, la m, fa, sol
ACC = [(48, [60,64,67,72]), (45, [57,60,64,69]), (41, [57,60,65,69]), (43, [59,62,67,71])]
for b in range(8, 35):
    t = b * .5; k = (b - 8) // 4 % 4; ba, ac = ACC[k]
    put(kick(), t, .85)
    if b % 2: put(clap(), t, .33)
    put(souffle(.05, 90), t + .25, .16, .3); put(basse(ba), t, .42); put(basse(ba + 12, .2), t + .25, .22)
    for j in range(2): put(marimba(ac[(b*2 + j) % 4] + 12, .35), t + j*.25, .2, -.35 if j else .35)
for s in ((119, 193, 268, 523) if SPORT else (119, 176, 403, 523)): put(woosh(), f(s) - .02, .3)
for s in ((143, 212, 285, 345) if SPORT else (135, 150, 165, 255, 345, 420)): put(clic(), f(s), .55)
for i, m in enumerate((79, 83, 86, 91)): put(marimba(m, .7), f(346 if SPORT else 421) + i*.09, .42)      # record battu
for i, m in enumerate(() if SPORT else (72, 76)): put(marimba(m, .5), f(347) + i*.1, .4)                 # repas noté
# 17,5 – 22 s : fin, puis la note de départ (boucle)
put(kick(), 17.5, .9)
for m in (48, 60, 64, 67): put(marimba(m, 1.4), 17.95, .34)
put(kick(), 17.95, .9)
for b in range(37, 43):
    put(kick(), b*.5, .6); put(basse((48, 48, 45, 45, 43, 43)[b-37]), b*.5, .36)
    for j in range(2): put(marimba((72,76,79,76,69,72,76,72,71,74,79,74)[(b-37)*2+j], .4), b*.5 + j*.25, .22)
mix = np.tanh(mix * 1.1); mix *= .8 / np.abs(mix).max()
w = wave.open(sys.argv[1], "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32767).astype("<i2").tobytes()); w.close()
