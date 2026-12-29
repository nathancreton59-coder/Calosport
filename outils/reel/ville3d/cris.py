# python cris.py <dossier des prises> : nettoie les cris choisis (voix/c-*.wav) ; python cris.py reperes <reperes.json> : écrit temps.json pour son.py
import sys,json,os,numpy as np,soundfile as sf
D=os.path.dirname(os.path.abspath(__file__)); C=json.load(open(D+"/cris.json"))
if sys.argv[1]!="reperes":
    from scipy.signal import butter,sosfilt
    for n,(prise,plan,*eff) in C.items():
        x,sr=sf.read(f"{sys.argv[1]}/{prise}.wav"); e=np.sqrt(np.convolve(x**2,np.ones(960)/960,"same")); on=np.where(e>.07*e.max())[0]; y=x[max(0,on[0]-600):on[-1]+2400].copy(); y=np.tanh(sosfilt(butter(3,(420,3600),'band',fs=sr,output='sos'),y/np.abs(y).max())*2.6)*.5+.25*y/np.abs(y).max() if 'porte-voix' in eff else y
        if 'vite' in eff:
            import subprocess; A,B=D+'/voix/_a.wav',D+'/voix/_b.wav'; sf.write(A,y,sr); subprocess.run(['ffmpeg','-v','error','-y','-i',A,'-af','atempo=1.26',B],check=True); y=sf.read(B)[0]; os.remove(A); os.remove(B)
        r=300; y[:r]*=np.linspace(0,1,r); y[-1500:]*=np.linspace(1,0,1500); sf.write(f"{D}/voix/{n}.wav",y,sr); print(n,prise,round(len(y)/sr,2))
else:
    R=json.load(open(sys.argv[2])); V={**{k:["film",v] for k,v in R["voix"].items()},**{n:["film",R["cris"][plan]-1] for n,(_,plan,*_e) in C.items()}}
    json.dump({"image_par_temps":14,"plans":[["film",R["total"]/14]],"voix":V,"reperes":R},open(D+"/temps.json","w")); print(R)
