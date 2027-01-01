# python jeu-voix.py <entree.wav> <sortie.wav> : pousse le jeu (hauteur et durée) des phrases criées, comme dans la référence. [début, fin, hauteur ×, durée ×]
import sys,numpy as np,soundfile as sf,parselmouth as pm
from parselmouth.praat import call
P=[[7.80,8.32,1.10,1.15],[11.18,12.10,1.12,1.06],[13.56,14.56,1.16,1.1],[15.62,16.62,1.5,1.12],[19.70,21.1,1.14,1],[21.6,22.66,1.18,1],[24.04,24.82,1.42,1.3],[25.68,26.44,1.28,1.3],[27.62,28.44,1.42,1.36],[32.05,32.45,1.12,1.1],[32.55,33.95,1.16,.95],[34.15,35.28,1.22,.95],[35.3,36.9,1.38,1.16]]
x,sr=sf.read(sys.argv[1]);s=pm.Sound(x,sr);m=call(s,"To Manipulation",.01,75,420);pt=call(m,"Extract pitch tier");D=call("Create DurationTier","d",0,s.duration)
n=call(pt,"Get number of points");pts=[(call(pt,"Get time from index",i+1),call(pt,"Get value at index",i+1)) for i in range(n)];Q=call("Create PitchTier","p",0,s.duration)
f=lambda t,k:next((p[k] for p in P if p[0]<=t<=p[1]),1.)
for t,v in pts:call(Q,"Add point",t,min(v*f(t,2),400))
for a,b,_,d in P:
    for t,v in((a-.005,1),(a,d),(b,d),(b+.005,1)):call(D,"Add point",t,v)
call([Q,m],"Replace pitch tier");call([D,m],"Replace duration tier");y=call(m,"Get resynthesis (overlap-add)").values[0]
sf.write(sys.argv[2],y/abs(y).max()*.9,sr)
