# python montage.py <dossier des prises> : même découpage que « Dans ma ville » (../ville3d/montage.py), avec les répliques de ce dossier-ci
import os,sys
ICI=os.path.dirname(os.path.abspath(__file__)); S=open(ICI+"/../ville3d/montage.py").read().replace("os.path.dirname(os.path.abspath(__file__))","ICI",1).replace(",local_files_only=True",""); S=S.replace("np.where(e[ia:ib]>s*.3)","np.where(e[ia:ib]>s*1.1)").replace("on[0]-2600","on[0]-3800").replace("ia+on[-1]+4800","ia+np.where(e[ia:ib]>s*.3)[0][-1]+4800")
# « fin » dans repliques.json : instant exact (en secondes dans la prise) où couper après une phrase, quand la détection coupe trop tôt
S=S.replace("        on=np.where(","""        ia,ib=(int(g["_c"]*SR) if "_c" in g else ia),(int(p["fin"]*SR) if "fin" in p else ib); g.pop("_c",0); "fin" in p and g.update(_c=p["fin"])\n        on=np.where(""",1); exec(S)
