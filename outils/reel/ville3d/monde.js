// La ville : une rue, des maisons de couleur, des jardins, des arbres, des nuages. Saison et heure réglables.
import {T,Tas,groupe,alea,toile,panneau,cl,mix,sin,cos,PI} from "./outils3d.js";
const MURS=["#F2A65A","#E97FA0","#8ED0C2","#B79BEA","#F2C24E","#7FC4F0","#EE7B63","#F5E3BE"],TOITS=["#C4432B","#B0296A","#1F8A78","#3B55D9","#D9602A","#2C3E73","#A93A2E","#D9602A"],PORTES=["#2468D8","#7A2FD0","#E5484D","#12806A","#2468D8","#E5484D","#F2B705","#2468D8"];
export const FEUILLES=new T.MeshLambertMaterial({vertexColors:true}),NUAGES=new T.MeshLambertMaterial({vertexColors:true,emissive:'#9FB4D8',emissiveIntensity:.75});
export const Z=n=>n*11;                                         // position de la n-ième maison
function fenetre(t,x,y,z,s,ry=0,w=1.5,h=1.6){const k=cos(ry),q=sin(ry),d=e=>[x+q*e,z+k*e];let[a,b]=d(0);t.box(w+.3,h+.3,.16,"#FFFFFF",a,y,b,{ry});[a,b]=d(.07);t.box(w,h,.12,"#6FC3EE",a,y,b,{ry,r:0});[a,b]=d(.11);t.box(w,.1,.12,"#FFFFFF",a,y,b,{ry,r:0}).box(.1,h,.12,"#FFFFFF",a,y,b,{ry,r:0});[a,b]=d(.2);t.box(w+.5,.14,.36,"#FFFFFF",a,y-h/2-.16,b,{ry})}
export function maison(t,i,cote,z,porte=true){                  // cote : -1 = gauche, 1 = droite ; la façade regarde la rue
 const x=cote*14.2,m=MURS[i%8],w=7.6,h=5.4+(i%3)*.5,f=-cote,ry=f*PI/2,X=x+f*3.75;
 t.box(7.4,h,w,m,x,h/2,z,{r:.04}).box(7.6,.5,w+.2,"#E9E2D4",x,.25,z);
 t.toit(w,2.6,7.4,TOITS[i%8],0,0,0);const n=t.g.splice(-2);n.forEach(g=>{g.rotateY(PI/2);g.translate(x,h,z);t.g.push(g)});
 const g=new T.BufferGeometry;g.setAttribute("position",new T.Float32BufferAttribute([0,0,-w/2,0,0,w/2,0,2.6,0].map((v,k)=>k%3==0?0:v),3));const q=new T.BufferGeometry;q.setAttribute("position",new T.Float32BufferAttribute(f>0?[0,0,w/2,0,0,-w/2,0,2.6,0]:[0,0,-w/2,0,0,w/2,0,2.6,0],3));q.computeVertexNormals();t.add(q,m,x+f*3.7,h,z);
 t.box(.9,1.7,.9,"#B5533C",x-f*1.2,h+2.3,z+1.6).box(1.1,.25,1.1,"#E9E2D4",x-f*1.2,h+3.2,z+1.6);
 if(porte){t.box(1.7,2.9,.18,"#FFFFFF",X,1.75,z,{ry}).box(1.35,2.6,.2,PORTES[i%8],X+f*.05,1.65,z,{ry}).sph(.1,"#F2C230",X+f*.2,1.6,z+f*.45).box(1.5,.35,2.3,"#EDE7DB",X+f*.6,.18,z)}
 for(const d of[-2.35,2.35])fenetre(t,X,2.1,z+d,1,ry);for(const d of[-2.35,0,2.35])fenetre(t,X,h-.95,z+d,1,ry,1.3,1.3);
}
export function arbre(t,x,z,s=1,q=t,c=["#2FA84A","#46BF55","#259141"]){q.cyl(.2*s,.3*s,2.2*s,"#8A5232",x,1.1*s,z,{n:10});t.sph(1.55*s,c[0],x,3.2*s,z).sph(1.1*s,c[1],x+.95*s,3.9*s,z+.35*s).sph(1.05*s,c[2],x-.95*s,3.6*s,z-.3*s).sph(.95*s,c[1],x-.1*s,4.5*s,z+.1*s)}
export function haie(t,x,z,l,c="#1FA046"){t.box(1.1,1.15,l,c,x,.58,z,{r:.24})}
export function cloture(t,x,z,l){for(let d=-l/2+.2;d<l/2;d+=.55)t.box(.1,1.1,.3,"#FFFFFF",x,.58,z+d,{r:.04});t.box(.07,.13,l,"#FFFFFF",x-.06,.42,z,{r:0}).box(.07,.13,l,"#FFFFFF",x-.06,.82,z,{r:0})}
export function lampe(t,x,z,c){t.cyl(.09,.12,6,"#26305A",x,3,z,{n:10}).cyl(.24,.3,.3,"#26305A",x,.15,z,{n:12}).box(1.5,.14,.14,"#26305A",x-c*.7,6,z).box(.7,.16,.34,"#FFF4C2",x-c*1.25,5.87,z)}
export function fanions(t,x,z0,z1,y,cs){const n=Math.round((z1-z0)/1.25);for(let i=0;i<=n;i++){const u=i/n,s=y-1.1*4*u*(1-u),z=mix(z0,z1,u);t.box(.05,.05,1.35,"#F6F1E7",x,s+.02,z,{r:0,rx:(1-2*u)*.3*(z1>z0?1:-1)});if(i<n)t.box(.05,.8,.85,cs[i%cs.length],x,s-.45,z+.6,{r:0})}}
export function nuage(t,x,y,z,s){t.sph(1.7*s,"#FFFFFF",x,y,z).sph(1.25*s,"#FFFFFF",x+1.7*s,y-.2*s,z).sph(1.1*s,"#FFFFFF",x-1.7*s,y-.3*s,z).sph(1.1*s,"#FFFFFF",x+.5*s,y+.8*s,z).sph(.8*s,"#FFFFFF",x+2.8*s,y-.5*s,z).sph(.8*s,"#FFFFFF",x-2.7*s,y-.55*s,z)}
export function voiture(c="#7BD21E"){const t=new Tas;t.box(2.3,.75,4.6,c,0,.85,0,{r:.2}).box(2,.8,2.3,c,0,1.5,-.2,{r:.18}).box(2.04,.5,1.9,"#2B3A66",0,1.55,-.2,{r:.06}).box(1.7,.52,2.34,"#2B3A66",0,1.55,-.2,{r:.06}).box(2.36,.2,.3,"#E9EDF5",0,.62,2.2).box(2.36,.2,.3,"#E9EDF5",0,.62,-2.2);for(const s of[-1,1])t.box(.5,.28,.12,"#FFF6C9",s*.75,.98,2.28).box(.5,.24,.12,"#E5484D",s*.75,.98,-2.28);
 const r=[];for(const x of[-1.05,1.05])for(const z of[-1.45,1.45]){const w=new Tas().cyl(.48,.48,.34,"#1B1F33",0,0,0,{rz:PI/2}).box(.38,.5,.12,"#C9D0E0",0,0,0).box(.38,.12,.5,"#C9D0E0",0,0,0).mesh();w.position.set(x,.48,z);r.push(w)}const g=groupe(t.mesh(),...r);g.roues=r;return g}
export function monde(){
 const sol=new Tas,L=150;
 sol.box(9,.1,L*2,"#5E6B95",0,-.05,0,{r:0});for(const c of[-1,1]){sol.box(3,.3,L*2,"#D9D2C6",c*6,.1,0,{r:0}).box(.3,.36,L*2,"#F2EDE2",c*4.55,.1,0,{r:.05}).box(60,.2,L*2,"#3FC24E",c*37.5,.05,0,{r:0})}
 for(let z=-L;z<L;z+=1.5)for(const c of[-1,1])if(alea(z)>.0)sol.box(3,.02,.05,"#C6BEB0",c*6,.255,z,{r:0});
 for(let z=-L+2;z<L;z+=5)sol.box(.28,.02,2.6,"#FFFFFF",0,.012,z,{r:0});
 const t=new Tas,fe=new Tas;let k=0;
 for(let n=-9;n<=9;n++)for(const c of[-1,1]){const i=((n*3+(c>0?4:0))%8+8)%8,z=Z(n)+(c>0?4:0);maison(t,i,c,z);
  t.box(2.9,.06,1.7,"#E3DCCF",c*9,.17,z,{r:0});                 // allée
  if((n+(c>0?1:0))%2){haie(t,c*8,z+3.2,4);haie(t,c*8,z-3.2,4)}else{cloture(t,c*8,z+3.2,4.3);cloture(t,c*8,z-3.2,4.3)}
  arbre(fe,c*9.4,z+5.5,.95+.3*alea(n*7+c),t);lampe(t,c*5,z-5.5,c);
  if(n%2)fanions(t,c*7.7,z-5,z+6,6.2,c>0?["#2FB35B","#FFFFFF","#FFC21A"]:["#FFC21A","#FF6B3D","#FFFFFF"]);
  for(let j=0;j<5;j++){const a=alea(n*13+j*5+c),b=alea(n*17+j*3-c);t.sph(.16,["#FF5D8F","#FFD23F","#FFFFFF"][j%3],c*(8.9+a*1.2),.42,z-4+b*8,{n:8}).cyl(.03,.03,.3,"#259141",c*(8.9+a*1.2),.27,z-4+b*8,{n:5})}}
 for(let j=0;j<26;j++)t.sph(9+7*alea(j),["#58C95B","#4DBB6A","#6BD06A"][j%3],(j%2?1:-1)*(40+26*alea(j+9)),-3,-140+11*j,{s:[1,.75,1]});
 for(const c of[-1,1])t.sph(38,"#5CC77A",c*22,-20,-L-6,{s:[1.6,1,.5]}).sph(38,"#5CC77A",c*22,-20,L+6,{s:[1.6,1,.5]});
 const n=new Tas;for(let j=0;j<22;j++){const a=j/22*2*PI+.4*alea(j);nuage(n,125*cos(a),34+26*alea(j*3),125*sin(a),3.2+2*alea(j*7))}
 const G=groupe(sol.mesh({ombre:false}),t.mesh()),feu=fe.mesh({mat:FEUILLES}),nu=n.mesh({mat:NUAGES,ombre:false});G.add(feu,nu);G.feuillage=feu;G.nuages=nu;
 // neige et feuilles mortes au sol, montrées selon la saison
 const ne=new Tas;for(const c of[-1,1]){ne.box(60,.08,L*2,"#F4F8FF",c*37.5,.2,0,{r:0}).box(1.6,.1,L*2,"#F4F8FF",c*6.9,.27,0,{r:0});for(let j=-9;j<=9;j++){const z=Z(j)+(c>0?4:0);ne.box(1.25,.2,4.1,"#F4F8FF",c*8,1.22,z+3.2,{r:.08}).box(1.25,.2,4.1,"#F4F8FF",c*8,1.22,z-3.2,{r:.08})}}
 const fm=new Tas;for(let j=0;j<900;j++)fm.box(.24,.03,.18,["#E8892B","#D9552B","#F2B705"][j%3],(alea(j)>.5?1:-1)*(4.8+5*alea(j+.3)),.29,-60+120*alea(j*1.7),{r:0,ry:6*alea(j*3)});
 G.neige=ne.mesh({ombre:false});G.mortes=fm.mesh({ombre:false});G.add(G.neige,G.mortes);return G}
export const CIELS={jour:["#1F6FD6","#58ABF0","#BDE3FA"],aube:["#4A3E86","#B06AA0","#FFB27A"],gris:["#6C7488","#9AA3B4","#D5DAE2"],neige:["#7FA6D6","#B4D0EC","#EAF3FB"]};
export const ciel=c=>toile(8,512,(g,w,h)=>{const d=g.createLinearGradient(0,0,0,h);c.forEach((k,i)=>d.addColorStop([0,.42,.8][i],k));g.fillStyle=d;g.fillRect(0,0,w,h)});

export function calendrier(){const g=new T.Group,t=new Tas;t.box(2.5,3,.2,"#FFFFFF",0,2.55,0,{r:.08}).box(.16,1.2,.16,"#8A5232",-.85,.5,-.05).box(.16,1.2,.16,"#8A5232",.85,.5,-.05);for(const x of[-.7,.7])t.tore(.17,.045,"#3A3F55",x,4.05,0,{ry:PI/2});g.add(t.mesh());const f=panneau(2.4,2.9,feuille("LUNDI","4","janvier"));f.position.set(0,2.55,.112);g.add(f);g.met=(...a)=>{f.material.map=feuille(...a);return g};return g}
const FE=new Map;export function feuille(j,n,m,c=j==="LUNDI"?"#F0432E":"#1FA35A"){const k=j+n+m;if(!FE.has(k))FE.set(k,toile(480,580,g=>{g.fillStyle="#fff";g.fillRect(0,0,480,580);g.fillStyle=c;g.fillRect(0,0,480,150);g.textAlign="center";g.fillStyle="#fff";g.font="800 100px Poppins";g.fillText(j,240,112);g.fillStyle="#14142B";g.font=`800 ${n.length>2?185:250}px Poppins`;g.fillText(n,240,n.length>2?370:392);g.font="700 68px Poppins";g.fillStyle="#6B7186";g.fillText(m,240,500)}));return FE.get(k)}
export function horloge(){const g=new T.Group,t=new Tas;t.cyl(.09,.12,3.6,"#26305A",0,1.8,0,{n:10}).box(2.5,1.1,.35,"#26305A",0,3.9,0,{r:.1});g.add(t.mesh());const f=panneau(2.2,.82,toile(440,164,c=>{c.fillStyle="#0E1020";c.fillRect(0,0,440,164);c.fillStyle="#FF5A3C";c.font="800 132px Poppins";c.textAlign="center";c.fillText("06:00",220,130)}),{lum:1});f.position.set(0,3.9,.19);g.add(f);return g}
export function canape(){const t=new Tas,c="#3B6FE0",d="#2F5BC4";t.box(3,.5,1.3,c,0,.42,0,{r:.12}).box(3,1.25,.45,d,0,1,-.62,{r:.14}).box(.42,.95,1.35,d,-1.45,.62,0,{r:.14}).box(.42,.95,1.35,d,1.45,.62,0,{r:.14});for(const x of[-1.2,1.2])t.box(.14,.2,.14,"#5B3A2A",x,.1,.4);return t.mesh()}
export function reverbere(){const t=new Tas;t.cyl(.1,.14,3.3,"#26305A",0,1.65,0,{n:12}).cyl(.3,.36,.3,"#26305A",0,.15,0,{n:14}).box(.6,.75,.6,"#FFF0B8",0,3.6,0,{r:.08}).cyl(.1,.55,.4,"#26305A",0,4.15,0,{n:4,ry:PI/4});return t.mesh()}
