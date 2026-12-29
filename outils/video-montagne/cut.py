import json,sys,re,numpy as np,soundfile as sf
f=sys.argv[1];a,sr=sf.read(f+".wav");W=json.load(open(f+".json"));S=json.load(open("script.json"))
n=int(.01*sr);e=np.array([np.sqrt((a[i:i+n]**2).mean()) for i in range(0,len(a)-n,n)]);q=e<10**(-38/20)
sil=[];i=0
while i<len(q):
    if q[i]:
        j=i
        while j<len(q) and q[j]:j+=1
        if j-i>=22:sil.append((i*.01,j*.01))
        i=j
    else:i+=1
M=[]
for s,b,w in W:
    if M and (not w.startswith(" ") or re.fullmatch(r"\W+",w)):M[-1][1]+=w.strip()
    else:M.append([s,w.strip()])
k=0;st=[];wt=[]
for t,_ in S[:14]:
    ws=t.replace("*","").split();r=[]
    for w in ws:
        if re.fullmatch(r"\W+",w):r.append(r[-1]);continue
        r.append(M[k][0]);k+=1
    print(ws[0],"|",M[k-1][1],"|",ws[-1]);wt.append(r)
wt.append([M[k][0],[m for m in M if m[1].startswith("Gratuit")][0][0]])
D=[];O=[]
ends=[min((s[1] for s in sil),key=lambda x:abs(x-r[0]-(.12 if i else 0))) if i else 0 for i,r in enumerate(wt)]+[len(a)/sr]
for i in range(15):
    s0=max(0,ends[i]-.04);nx=ends[i+1]
    s1=max([s[0] for s in sil if s[0]>s0 and s[1]<=nx+.03] or [nx]) if i<14 else nx
    s1=min(len(a)/sr,s1+.2);out=[];cuts=[];p=s0
    for u,v in sil:
        if u>s0+.15 and v<s1-.12 and v-u>.42:cuts.append((u+.2,v-.2))
    for u,v in cuts:out.append(a[int(p*sr):int(u*sr)]);p=v
    out.append(a[int(p*sr):int(s1*sr)])
    m=int(.006*sr);r=out[0].copy()
    for o in out[1:]:
        o=o.copy();fd=np.linspace(0,1,m);r[-m:]=r[-m:]*(1-fd)+o[:m]*fd;r=np.concatenate([r,o[m:]])
    r[-m*3:]*=np.linspace(1,0,m*3);sf.write(f"p{i:02}.wav",r,sr);D.append(len(r)/sr)
    rm=lambda x:max(0,x-s0-sum(min(max(x-u,0),v-u) for u,v in cuts));O.append([round(rm(x),3) for x in wt[i]])
json.dump(D,open("dur.json","w"));json.dump(O,open("words.json","w"));print([round(d,2) for d in D],sum(D))
