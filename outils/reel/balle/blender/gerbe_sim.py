# Simulation physique de la gerbe (méthode FLIP : particules + grille, eau incompressible) : une masse lancée à grande vitesse crève la surface → cavité, couronne de gouttes, puis jet central.
# python gerbe_sim.py <dossier> [cellules en largeur]   → un maillage .npz par image (v, t)
import sys,os,time,numpy as np
from numba import njit,prange
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter
D=sys.argv[1];N=int(sys.argv[2]) if len(sys.argv)>2 else 100;NF=int(os.environ.get("NF",40));L,HT,P=20.,16.,5.;h=L/N;NZ=int(round(HT/h));G=-98.;DT=1/30*float(os.environ.get("RALENTI",.5));os.makedirs(D,exist_ok=True)
V0=np.array([float(x) for x in os.environ.get("VI","14,0,-58").split(",")]);RA=float(os.environ.get("RA",.8))
rg=np.random.default_rng(3)
def remplir(f,a,b):
    a,b=np.floor(np.array(a)/h).astype(int),np.ceil(np.array(b)/h).astype(int);g=np.stack(np.meshgrid(*[np.arange(i*2,j*2) for i,j in zip(a,b)],indexing="ij"),-1).reshape(-1,3)
    p=((g+.5+rg.uniform(-.24,.24,g.shape))*h/2).astype("f4");return p[f(p)]
# repère : x,y de 0 à L ; z de 0 (fond) à HT ; surface au repos à z=P
e=h*1.001;A=remplir(lambda p:(p[:,2]<P)&(p>e).all(1)&(p[:,0]<L-e)&(p[:,1]<L-e),(0,0,0),(L,L,P));c=np.array([L/2-1.1,L/2,P+2.]);B=remplir(lambda p:(((p-c)/np.array([1,1,1.6]))**2).sum(1)<RA*RA,c-2,c+2)
X=np.concatenate([A,B]);V=np.zeros_like(X);V[len(A):]=V0;print(len(A),len(B),"particules, grille",N,N,NZ,flush=True)
@njit(fastmath=True)
def p2g(X,V,U,W,a,h):
    ox,oy,oz=(0. if a==0 else .5),(0. if a==1 else .5),(0. if a==2 else .5);U[:]=0;W[:]=0
    for p in range(len(X)):
        x,y,z=X[p,0]/h-ox,X[p,1]/h-oy,X[p,2]/h-oz;i,j,k=int(x),int(y),int(z);fx,fy,fz=x-i,y-j,z-k
        for d in range(8):
            q,r,s=d&1,(d>>1)&1,d>>2;w=(fx if q else 1-fx)*(fy if r else 1-fy)*(fz if s else 1-fz);U[i+q,j+r,k+s]+=w*V[p,a];W[i+q,j+r,k+s]+=w
    for i in range(U.size):
        if W.flat[i]>1e-6:U.flat[i]/=W.flat[i]
@njit(fastmath=True,parallel=True)
def g2p(X,U,a,h,out):
    ox,oy,oz=(0. if a==0 else .5),(0. if a==1 else .5),(0. if a==2 else .5)
    for p in prange(len(X)):
        x,y,z=max(0.,X[p,0]/h-ox),max(0.,X[p,1]/h-oy),max(0.,X[p,2]/h-oz);i,j,k=min(int(x),U.shape[0]-2),min(int(y),U.shape[1]-2),min(int(z),U.shape[2]-2);fx,fy,fz=x-i,y-j,z-k;s=0.
        s=((U[i,j,k]*(1-fx)+U[i+1,j,k]*fx)*(1-fy)+(U[i,j+1,k]*(1-fx)+U[i+1,j+1,k]*fx)*fy)*(1-fz)+((U[i,j,k+1]*(1-fx)+U[i+1,j,k+1]*fx)*(1-fy)+(U[i,j+1,k+1]*(1-fx)+U[i+1,j+1,k+1]*fx)*fy)*fz;out[p]=s
@njit
def compte(X,C,h):
    C[:]=0
    for p in range(len(X)):C[int(X[p,0]/h),int(X[p,1]/h),int(X[p,2]/h)]+=1
@njit(fastmath=True,parallel=True)
def Ap(p,F,o,n,m):
    for i in prange(1,n-1):
        for j in range(1,n-1):
            for k in range(1,m-1):
                if F[i,j,k]:
                    d=0.;s=0.
                    if i>1:d+=1;s+=p[i-1,j,k]
                    if i<n-2:d+=1;s+=p[i+1,j,k]
                    if j>1:d+=1;s+=p[i,j-1,k]
                    if j<n-2:d+=1;s+=p[i,j+1,k]
                    if k>1:d+=1;s+=p[i,j,k-1]
                    d+=1;s+=p[i,j,k+1];o[i,j,k]=d*p[i,j,k]-s
                else:o[i,j,k]=0
@njit(fastmath=True,parallel=True)
def dot(a,b):
    s=0.
    for i in prange(a.shape[0]):
        t=0.
        for j in range(a.shape[1]):
            for k in range(a.shape[2]):t+=a[i,j,k]*b[i,j,k]
        s+=t
    return s
@njit(fastmath=True,parallel=True)
def axpy(a,x,b,y):
    for i in prange(x.shape[0]):
        for j in range(x.shape[1]):
            for k in range(x.shape[2]):y[i,j,k]=a*x[i,j,k]+b*y[i,j,k]
def resoudre(b,F,p):
    p=p*F;q=np.zeros_like(b);Ap(p,F,q,N,NZ);r=b-q;d=r.copy();rr=dot(r,r);b0=max(dot(b,b),1e-12)
    for it in range(400):
        if rr<b0*1e-5:break
        Ap(d,F,q,N,NZ);al=rr/max(dot(d,q),1e-20);axpy(al,d,1.,p);axpy(-al,q,1.,r);n=dot(r,r);axpy(1.,r,n/rr,d);rr=n
    return p,it
@njit(parallel=True)
def etend(U,M):
    """prolonge les vitesses dans l'air, sur quelques cellules"""
    for _ in range(4):
        U2=U.copy();M2=M.copy()
        for i in prange(1,U.shape[0]-1):
            for j in range(1,U.shape[1]-1):
                for k in range(1,U.shape[2]-1):
                    if not M[i,j,k]:
                        s=0.;c=0
                        for a,b,g in((1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)):
                            if M[i+a,j+b,k+g]:s+=U[i+a,j+b,k+g];c+=1
                        if c:U2[i,j,k]=s/c;M2[i,j,k]=True
        U=U2;M=M2
    return U
sh=(N+1,N+1,NZ+1);T=[np.zeros(sh,"f4") for _ in range(3)];Wt=np.zeros(sh,"f4");C=np.zeros((N,N,NZ),"i4");pr=np.zeros((N,N,NZ),"f4");buf=np.zeros(len(X),"f4")
def pas(dt):
    global X,V,pr
    M=[]
    for a in range(3):p2g(X,V,T[a],Wt,a,h);M.append(Wt>1e-6)
    O=[u.copy() for u in T];T[2][M[2]]+=G*dt
    for a,u in enumerate(T):
        s=[slice(None)]*3;s[a]=slice(0,2);u[tuple(s)]=0;s[a]=slice((N if a<2 else NZ)-1,None);u[tuple(s)]=0
    compte(X,C,h);F=C>0;F[0]=F[-1]=False;F[:,0]=F[:,-1]=False;F[:,:,0]=F[:,:,-1]=False
    dv=(T[0][1:,:-1,:-1]-T[0][:-1,:-1,:-1]+T[1][:-1,1:,:-1]-T[1][:-1,:-1,:-1]+T[2][:-1,:-1,1:]-T[2][:-1,:-1,:-1])
    b=np.where(F,-dv+np.clip(C-8.5,0,8)*.03*h/dt,0).astype("f4");pr,it=resoudre(b,F,pr)
    T[0][1:-1,:-1,:-1]-=pr[1:]-pr[:-1];T[1][:-1,1:-1,:-1]-=pr[:,1:]-pr[:,:-1];T[2][:-1,:-1,1:-1]-=pr[:,:,1:]-pr[:,:,:-1]
    for a,u in enumerate(T):
        s=[slice(None)]*3;s[a]=slice(0,2);u[tuple(s)]=0;s[a]=slice((N if a<2 else NZ)-1,None);u[tuple(s)]=0
        T[a]=etend(u,M[a]);g2p(X,T[a],a,h,buf);n=buf.copy();g2p(X,(O[a]).astype("f4"),a,h,buf);V[:,a]=.985*(V[:,a]+n-buf)+.015*n
    k=np.empty_like(X)
    for a in range(3):g2p(X,T[a],a,h,buf);k[:,a]=buf
    m=np.clip(X+k*dt/2,h*1.01,[L-h*1.01,L-h*1.01,HT-h*1.01]).astype("f4");libre=compte_libre(X,C,h)
    for a in range(3):g2p(m,T[a],a,h,buf);k[:,a]=buf
    k[libre]=V[libre];X=np.clip(X+k*dt,h*1.01,[L-h*1.01,L-h*1.01,HT-h*1.01]).astype("f4");return it
@njit(parallel=True)
def compte_libre(X,C,h):
    """gouttes isolées : elles volent librement"""
    o=np.zeros(len(X),np.bool_)
    for p in prange(len(X)):
        i,j,k=int(X[p,0]/h),int(X[p,1]/h),int(X[p,2]/h);s=0
        for a in range(max(0,i-1),min(C.shape[0],i+2)):
            for b in range(max(0,j-1),min(C.shape[1],j+2)):
                for c in range(max(0,k-1),min(C.shape[2],k+2)):s+=C[a,b,c]
        o[p]=s<22
    return o
@njit
def etale(X,S,g,r):
    R=int(np.ceil(r))
    for p in range(len(X)):
        x,y,z=X[p,0]/g,X[p,1]/g,X[p,2]/g;i,j,k=int(x),int(y),int(z)
        for a in range(max(0,i-R),min(S.shape[0],i+R+1)):
            for b in range(max(0,j-R),min(S.shape[1],j+R+1)):
                for c in range(max(0,k-R),min(S.shape[2],k+R+1)):
                    d=((a-x)**2+(b-y)**2+(c-z)**2)/(r*r)
                    if d<1:S[a,b,c]+=(1-d)**3
def maillage(f):
    g=h/2;n=(2*N+1,2*N+1,2*NZ+1);S=np.zeros(n,"f4");lb=compte_libre(X,C,h);haut=(X[:,2]>P-3.4)|True;etale(X[haut],S,g,2.9);S=gaussian_filter(S,.7)
    v,t,_,_=marching_cubes(np.pad(S,1),1.0);v=(v-1)*g-np.array([L/2,L/2,P]);np.savez(f"{D}/{f:03d}.npz",v=v.astype("f4"),t=t[:,::-1].astype("i4"));return len(v),v[:,2].max()
t0=time.time()
for f in range(NF+1):
    if f:
        vm=np.abs(V).max();n=max(2,min(6,int(np.ceil(vm*DT/(2.5*h)))));its=[pas(DT/n) for _ in range(n)]
    else:compte(X,C,h);its=[0];n=0
    m=maillage(f);print(f,n,its,"vmax",round(float(np.abs(V).max()),1),"sommets",m[0],"haut",round(float(m[1]),2),round(time.time()-t0),"s",flush=True)
