# Coupe la musique aux mêmes endroits que les images : python3 montage.py entree.wav sortie.wav NOM (coupes : montage.json, en images à 30 i/s)
import json, os, sys, wave, numpy as np
E, S, NOM = sys.argv[1:4]; w = wave.open(E); SR = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), "<i2").reshape(-1, 2).astype(float)
C = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "montage.json"))).get(NOM)
if C:
    q = int(.012 * SR); P = np.zeros((sum(b - a for a, b, *_ in C) * SR // 30 + q, 2)); i = 0; av = None
    for a, b, *_ in C:                                    # fondu de 12 ms à chaque raccord, aucun si les plans se suivent
        s = x[a * SR // 30: b * SR // 30 + q].copy(); r = np.linspace(0, 1, q)[:, None]
        if a != av and i: s[:q] *= r
        if a == av: s = s[q:]; i += q
        s[-q:] *= 1 if (suite := next((c for c in C if c[0] == b), None)) and C.index(suite) == [c[0] for c in C].index(a) + 1 else r[::-1][:len(s[-q:])]
        P[i:i + len(s)] += s[:len(P) - i]; i = i + len(s) - q; av = b
    P = P[:-q]; n = int(.4 * SR); P[-n:] *= np.linspace(1, 0, n)[:, None]; x = P
o = wave.open(S, "wb"); o.setnchannels(2); o.setsampwidth(2); o.setframerate(SR); o.writeframes(np.clip(x, -32767, 32767).astype("<i2").tobytes()); o.close()
