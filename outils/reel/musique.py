# Musiques des Reels courts : python3 musique.py sortie.wav NOM (tempo et durées : montage.json)
# Airs originaux, joués avec les timbres d'earshot (libres de droits) : https://github.com/Leonxlnx/earshot. Un seul morceau continu par Reel, sans coupe.
import json, os, sys, tempfile, hashlib, numpy as np, soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt, resample_poly
from fractions import Fraction
from earshot.make import make
SR = 48000; SORTIE, NOM = sys.argv[1:3]; ICI = os.path.dirname(os.path.abspath(__file__))
M = json.load(open(os.path.join(ICI, "montage.json")))[NOM]; F = M["temps"]; B = F / 30; P = M["plans"]; TOT = sum(p[3] for p in P); D = TOT * B
rng = np.random.default_rng(int(hashlib.md5(NOM.encode()).hexdigest()[:6], 16)); CACHE = os.path.join(tempfile.gettempdir(), "reel-notes"); os.makedirs(CACHE, exist_ok=True)
N = int(D * SR); PISTES = {k: np.zeros((N + 4 * SR, 2)) for k in ("sec", "salle")}
NOTES = "C C# D D# E F F# G G# A A# B".split()
def son(ident, midi=None):
    """Un son d'earshot, crête à 1 ; notes échantillonnées toutes les 3 demi-tons puis transposées d'un demi-ton au plus."""
    base = None if midi is None else 3 * round(midi / 3); f = os.path.join(CACHE, f"{ident.replace('/', '-')}-{base}.wav")
    if not os.path.exists(f):
        t = f"{f[:-4]}-{os.getpid()}.wav"; make(ident.replace("/", " "), out=t, sound=ident, **({} if base is None else {"pitch": f"{NOTES[base % 12]}{base // 12 - 1}"})); os.replace(t, f)
    x = sf.read(f, always_2d=True)[0]; x = np.repeat(x, 2, 1) if x.shape[1] == 1 else x
    if base is not None and midi != base:
        r = Fraction(2 ** ((base - midi) / 12)).limit_denominator(200); x = resample_poly(x, r.numerator, r.denominator, axis=0)
    return x / np.abs(x).max()
_c = {}
# Réglages par timbre (dB), pour un haut-parleur de téléphone : moins de grave, plus de médium et d'aigu
NIVEAU = {"note/round_bass": -8, "note/upright_bass": -2, "kick/punch": -4, "kick/soft": -3, "cajon/bass": -3, "hat/closed": 5, "ride/ping": 4, "shaker/tick": 5, "tambourine/hit": 4, "rim/click": 2,
 "snare/brush": 1, "note/reed_piano": 2, "note/muted_guitar": 4, "note/electric_piano": 2, "note/grand_piano": 2, "note/steel_guitar": 2, "note/marimba": 1}
def pose(ident, t, db, midi=None, dur=None, pan=0., salle=.0, humain=True):
    """Pose un son à t secondes. dur : longueur tenue, puis relâchement doux."""
    x = _c.setdefault((ident, midi), None)
    if x is None: x = _c[(ident, midi)] = son(ident, midi)
    db += NIVEAU.get(ident, 0)
    if humain: db += rng.normal(0, .8); t += rng.normal(0, .004)
    if dur:
        n = min(len(x), int(dur * SR)); r = int(.09 * SR); x = x[:n + r].copy(); k = min(r, len(x)); x[-k:] *= np.cos(np.linspace(0, np.pi / 2, k))[:, None]
    i = max(0, int(t * SR)); x = x[:N + 4 * SR - i] * 10 ** (db / 20) * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.414
    PISTES["sec"][i:i + len(x)] += x; PISTES["salle"][i:i + len(x)] += x * salle
def instant(img):
    """Image du montage long → seconde dans le Reel (même calcul que stage.html) ; None si l'image est coupée."""
    t = 0
    for a, b, _, n in P:
        n *= F; v = min(1, max(.7, (b - a) / n))
        if a <= img < min(b, a + n * v): return (t + (img - a) / v) / 30
        t += n
debut = lambda i: sum(p[3] for p in P[:i])                       # temps où commence le plan i

m7, M7, d7, mi, ma = (0, 3, 7, 10), (0, 4, 7, 11), (0, 4, 7, 10), (0, 3, 7, 12), (0, 4, 7, 12)
do_sol = [(48, ma), (43, ma), (45, mi), (41, ma)]
# grille (une mesure de 4 temps chacune), accompagnement, chant, basse, batterie, plan où tout le groupe entre, motif du chant (croches, degrés de l'accord)
S = {
 "resolution": (do_sol, "note/steel_guitar", "note/grand_piano", "note/round_bass", "stade", 5, (3, None, 2, 1, None, 2, 3, None, 4, None, 3, None, 2, None, 1, None)),
 "sms": ([(41, M7), (40, m7), (38, m7), (43, d7)], "note/steel_guitar", "note/reed_piano", "note/round_bass", "funk", 1, (None, 3, None, 2, None, None, 1, None, None, 2, None, 4, None, 3, None, None)),
 "roulette": ([(45, m7), (38, m7), (43, d7), (40, m7)], "note/muted_guitar", "note/grand_piano", "note/round_bass", "funk", 1, (3, None, None, 3, None, 2, None, None, 4, None, 3, None, None, 2, 1, None)),
 "match": ([(38, ma), (45, ma), (47, mi), (43, ma)], "note/steel_guitar", "note/grand_piano", "note/round_bass", "stade", 3, (3, None, 3, 2, None, 3, None, None, 4, None, 3, 2, None, 1, None, None)),
 "courgette": ([(45, mi), (41, ma), (48, ma), (43, ma)], "note/felt_piano", "note/nylon_guitar", "note/upright_bass", "doux", 2, (3, None, None, 2, None, 3, None, None, 2, None, 1, None, 2, None, None, None)),
 "docu": ([(38, m7), (46, M7), (41, M7), (48, d7)], "note/marimba", "note/kalimba", "note/upright_bass", "savane", 4, (3, None, 2, 3, None, None, 4, None, 3, None, 2, None, 1, None, None, None)),
 "bananes": ([(43, ma), (48, ma), (45, m7), (38, d7)], "note/pizzicato", "note/xylophone", "note/upright_bass", "malin", 0, (3, 2, 3, None, 4, None, 3, None, 2, 1, 2, None, 3, None, None, None)),
 "vol": ([(41, M7), (38, m7), (43, m7), (48, d7)], "note/nylon_guitar", "note/grand_piano", "note/upright_bass", "bossa", 3, (3, None, None, 4, None, None, 3, None, None, 2, None, None, 3, None, None, None)),
 "disques": ([(45, mi), (41, ma), (43, ma), (45, mi)], "note/electric_piano", "note/muted_guitar", "note/round_bass", "lourd", 1, (3, None, 3, None, 2, None, 3, 4, 3, None, 3, None, 2, None, 1, None)),
 "crime": ([(48, m7), (41, m7), (43, d7), (48, m7)], "note/grand_piano", "note/vibraphone", "note/upright_bass", "jazz", 4, (3, None, None, 2, None, 3, None, None, 4, None, None, 3, None, None, None, None)),
 "dico": ([(41, d7), (46, d7), (41, d7), (48, d7)], "note/reed_piano", "note/muted_guitar", "note/round_bass", "funk", 2, (None, 3, None, 3, 2, None, 3, None, None, 4, None, 3, None, 2, None, None)),
 "meteo": ([(48, ma), (45, mi), (41, ma), (43, ma)], "note/nylon_guitar", "note/reed_piano", "note/round_bass", "funk", 3, (3, None, 4, None, 3, None, 2, None, 3, None, None, 2, None, 1, None, None)),
 "mois": ([(45, mi), (41, M7), (48, ma), (43, ma)], "note/harp", "note/grand_piano", "note/upright_bass", "pop", 1, (3, None, 2, None, 3, None, 4, None, None, 3, None, 2, None, None, 1, None)),
 "pixel": ([(45, mi), (41, ma), (48, ma), (43, ma)], "note/muted_guitar", "note/reed_piano", "note/round_bass", "stade", 2, (3, None, 4, 3, 2, None, 3, None, 4, None, 3, 2, 3, None, None, None)),
 "journee": ([(41, M7), (43, d7), (45, m7), (48, ma)], "note/steel_guitar", "note/grand_piano", "note/round_bass", "stade", 1, (3, None, 2, None, 4, None, 3, None, 2, None, 3, None, 1, None, None, None)),
 "karaoke": (do_sol, "note/grand_piano", "note/electric_piano", "note/upright_bass", "ballade", 1, (3, None, 2, 3, 4, None, 3, None, 2, None, 3, None, 1, None, 2, None)),
}
GRILLE, ACC, CHANT, BASSE, KIT, ENTREE, MOTIF = S[NOM]
SWING = {"jazz": .16, "lofi": .13, "funk": .05}.get(KIT, 0)
K, C, H = "kick/soft", "snare/brush", "hat/closed"
# (son, croches de la mesure où il joue, niveau)
KITS = {"pop": [(K, (0, 4, 5), -7), ("snare/tight", (2, 6), -14), (H, range(8), -25)], "lofi": [(K, (0, 5), -8), (C, (2, 6), -13), ("shaker/tick", range(1, 8, 2), -25)],
 "funk": [("kick/punch", (0, 3, 5), -8), ("snare/tight", (2, 6), -13), (H, range(8), -24)], "stade": [("kick/punch", (0, 1, 4, 5), -8), ("clap/group", (2, 6), -10), ("tambourine/hit", (2, 6), -22)],
 "doux": [(K, (0, 4), -9), ("rim/click", (2, 6), -19), ("shaker/tick", range(8), -26)], "savane": [("cajon/bass", (0, 3, 4), -9), ("rim/click", (2, 5, 7), -20), ("shaker/tick", range(8), -24)],
 "malin": [(K, (0, 4), -9), ("clap/hands", (2, 6), -15), ("shaker/tick", range(8), -26)], "bossa": [(K, (0, 3, 4, 7), -12), ("rim/click", (0, 3, 6), -19), ("shaker/tick", range(8), -25)],
 "lourd": [("kick/punch", (0, 3, 4), -6), ("snare/fat", (2, 6), -11), (H, range(8), -24)], "jazz": [(C, (2, 6), -16), ("ride/ping", (0, 2, 3, 4, 6, 7), -25), (K, (0, 4), -16)],
 "ballade": [(K, (0, 4), -9), (C, (2, 6), -13), (H, range(0, 8, 2), -26)]}
def placer(m, bas):                                               # met la note dans l'octave voulue
    while m < bas: m += 12
    while m >= bas + 12: m -= 12
    return m
ENTRE = debut(ENTREE); FINALE = TOT - 2                           # accord final sur les deux derniers temps
for b in range(TOT):
    r, q = GRILLE[b // 4 % 4]; plein = b >= ENTRE; t = b * B; c = b % 4 * 2
    if b == FINALE:
        r, q = GRILLE[0] if GRILLE[0][1] in (ma, M7) else GRILLE[0]; notes = sorted(placer(r + x, 55) for x in q[:3])
        for i, x in enumerate(notes + [notes[0] + 12]): pose(ACC, t + i * .022, -13, x, 1.6, (-.3, .3, -.1, .1)[i], .5)
        pose(BASSE, t, -8, placer(r, 36), 1.4); pose(K, t, -9); break
    for son_, ou, db in KITS[KIT]:
        for j in (0, 1):
            if c + j in ou and (plein or (son_ in ("shaker/tick", H, "ride/ping", "rim/click") or (son_ in (K, "kick/punch", "cajon/bass") and c + j == 0))):
                pose(son_, t + j * (.5 + (SWING if j else 0)) * B, db + (0 if (c + j) % 2 == 0 else -3) - (0 if plein else 2), pan=.25 if db < -18 else 0, salle=.12)
    # basse
    if KIT == "jazz": pose(BASSE, t, -9, placer(r + (0, q[1], q[2], q[3] - 0)[b % 4], 36), B * .85)
    elif b % 4 in (0, 2): pose(BASSE, t, -9 if plein else -11, placer(r if b % 4 == 0 else r + 7, 36), B * (1.4 if b % 4 == 0 else .8))
    elif plein and b % 4 == 3: pose(BASSE, t + B / 2, -13, placer(r + 7, 36), B * .4)
    # accompagnement
    v = sorted(placer(r + x, 55) for x in q[1:]) if len(set(x % 12 for x in q)) > 3 else sorted(placer(r + x, 55) for x in q[:3])
    if KIT in ("bossa", "savane", "doux", "malin") or ACC == "note/harp":   # arpège en croches
        for j in (0, 1): k = (c + j) % 8; pose(ACC, t + j * B / 2, -15 + (1.5 if k == 0 else 0), (v + [v[1] + 12 if v[1] < 66 else v[1]])[(0, 2, 1, 3, 0, 2, 1, 2)[k]], B * .9, -.25, .3)
    elif KIT in ("funk", "stade", "lourd"):
        for j in (0, 1):
            if c + j in ((1, 3, 4, 7) if KIT == "funk" else (0, 3, 6)):
                for i, x in enumerate(v): pose(ACC, t + j * (.5 + SWING) * B + i * .006, -18, x, B * .4, (-.3, 0, .3)[i], .2)
    elif b % 2 == 0 or (KIT == "jazz" and b % 4 == 1):
        dec = B * (.5 + SWING) if KIT == "jazz" and b % 4 == 1 else 0
        for i, x in enumerate(v): pose(ACC, t + dec + i * .008, -17, x, B * (.5 if KIT == "jazz" else 1.7), (-.35, 0, .35)[i], .35)
    # chant : une phrase sur deux avant l'entrée du groupe
    if not (NOM == "karaoke" and b < 16) and (plein or b // 4 % 2 == 0):
        for j in (0, 1):
            d = MOTIF[(b % 8) * 2 + j]
            if d is not None: x = sorted(placer(r + y, 60) for y in q[:3]); x = [x[0] - 12] + x + [x[0] + 12]; pose(CHANT, t + j * (.5 + SWING) * B, (-13 if plein else -16) - (3 if CHANT in ("note/square_lead", "note/xylophone") else 0), x[d], B * .9, .15, .4)
if NOM == "karaoke":                                              # l'air à chanter : une syllabe par croche
    for l, notes in enumerate(((65, 65, 67, 69, 71, 69, 67, 67), (64, 64, 67, 69, 72, 71, 69, 69), (69, 69, 67, 65, 67, 69, 71, 72))):
        for j, m in enumerate(notes): pose(CHANT, (4 + 4 * l + j / 2) * B, -12, m, B * .5, 0, .35, False); pose("note/grand_piano", (4 + 4 * l + j / 2) * B, -17, m + 12, B * .5, .1, .35, False)
    for i in range(3): pose("rim/click", (1 + i) * B, -12)
# Bruitages : peu nombreux, posés sur l'image qui les montre (image du montage long)
E = {"resolution": [("tick/key", (284, 304, 364), -16)], "sms": [("pop/soft", (0, 18, 34, 62, 86, 112), -13)], "roulette": [("coin/bright", (391,), -14), ("tick/key", (450,), -15)],
 "match": [("crowd/boo", (75, 150), -22), ("crowd/cheer", (270, 319, 409), -19)], "courgette": [("pop/bubble", (201,), -13), ("tick/key", (248,), -16)], "docu": [("tick/key", (420,), -15)],
 "bananes": [("coin/bright", (406,), -15)], "vol": [("bell/desk", (1,), -20), ("tick/key", (344,), -15)], "disques": [("metal/drop", (200, 227, 254, 281), -13)],
 "crime": [("camera/shutter", (121, 171, 221), -15), ("tick/key", (345,), -15), ("thump/door", (415,), -8)], "dico": [("pop/soft", (0, 78, 234, 312), -16)], "meteo": [("thunder/distant", (237,), -11)],
 "mois": [("tick/key", (456, 476, 496), -16)], "pixel": [("coin/chip", (104,), -18), ("thump/soft", (333, 351, 369, 387), -10)], "journee": [("pop/soft", (89, 179, 269, 359), -13)], "karaoke": [("crowd/cheer", (450,), -22)]}
for ident, ims, db in E[NOM]:
    for i in ims:
        t = instant(i)
        if t is None: print("bruitage hors montage :", NOM, ident, i)
        else: pose(ident, t, db, dur=2.2 if ident.startswith(("crowd", "thunder")) else None, salle=.1, humain=False)
# Pièce : réverbération courte et douce, puis coupe des infra-basses
n = int(1.1 * SR); q = np.random.default_rng(3).standard_normal((n, 2)) * np.exp(-np.arange(n) / SR * 5.5)[:, None]; q = sosfilt(butter(2, (250, 5500), "band", fs=SR, output="sos"), q, axis=0); q /= np.sqrt((q ** 2).sum(0))
salle = np.stack([fftconvolve(PISTES["salle"][:, k], q[:, k])[:len(PISTES["salle"])] for k in (0, 1)], 1)
x = sosfilt(butter(2, 32, "high", fs=SR, output="sos"), PISTES["sec"] + salle * .55, axis=0)[:N]
X = np.fft.rfft(x, axis=0); fq = np.fft.rfftfreq(N, 1 / SR); pente = lambda c: 1 / (1 + (c / np.maximum(fq, 1)) ** 2)     # aigus +7 dB au-dessus de 2,5 kHz, graves -4 dB sous 110 Hz
x = np.fft.irfft(X * (1 + (10 ** (7 / 20) - 1) * pente(2500) - (1 - 10 ** (-4 / 20)) * (1 - pente(110)))[:, None], N, axis=0)
niv = np.sqrt((x ** 2).mean()); x = niv * 3.2 * np.tanh(x / (niv * 3.2))      # arrondit doucement les pointes de batterie
g = int(.35 * SR); x[-g:] *= np.cos(np.linspace(0, np.pi / 2, g))[:, None]
sf.write(SORTIE, x / np.abs(x).max() * .7, SR, subtype="PCM_24")
print(NOM, "durée", round(D, 2), "s, tempo", round(60 / B))
