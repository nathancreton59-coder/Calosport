// « L'escalier » : 10 plans. Tout est calculé à partir du numéro d'image et des mots de la voix (mots.js). Personnages, textes et outils : ceux de ../ville3d.
import {T,Tas,groupe,cl,mix,seg,io,out,back,ressort,alea,cloche,sin,cos,abs,min,max,PI,floor,rr} from "../ville3d/outils3d.js";
import {CIELS,ciel,calendrier,nuage,arbre} from "../ville3d/monde.js";
import * as P from "../ville3d/perso.js";import {marche,course,bat} from "../ville3d/perso.js";
import * as X from "../ville3d/textes.js";import {V,TOTAL} from "./mots.js";
const W=+new URLSearchParams(location.search).get("w")||1080,H=W*16/9;let R,S,C,so,he,cv,g2,logo,cu,PL=[],nu;
const D=v=>V[v].d,m=(v,i)=>V[v].d+V[v].m[i][1],F_=v=>V[v].d+V[v].n,en=(v,f)=>V[v].e[floor(f-V[v].d)]||0,cam=(p,t,f=40)=>({p,t,f});
// ---- l'escalier : marche n° i, 1,5 de long, 0,7 de haut, monte vers la droite (+x) ----
const LX=1.5,HY=.7,N0=-24,N1=40,LG=6.4,mx=i=>i*LX,my=i=>i*HY;
function escalier(){const t=new Tas;for(let i=N0;i<=N1;i++){const x=mx(i),y=my(i);t.box(LX+.06,2.6,LG,i%2?"#F7EBD3":"#F0E0C2",x,y-1.3,0,{r:.05}).box(LX+.02,.05,3.5,"#1F7A4D",x,y+.01,0,{r:.01}).box(.06,HY+.03,3.5,"#186540",x-LX/2-.02,y-HY/2+.01,0,{r:0}).box(.16,.07,3.5,"#F2C230",x-LX/2+.06,y+.02,0,{r:.02});
  if(i%4===0)for(const s of[-1]){t.cyl(.09,.11,1.5,"#26305A",x,y+.75,s*(LG/2-.25),{n:8}).sph(.2,"#F2C230",x,y+1.6,s*(LG/2-.25),{n:12})}
  if(i%4===2)t.box(.62,.5,.62,"#E0603A",x,y+.25,-LG/2+.5,{r:.08}).sph(.55,"#2FA84A",x,y+.85,-LG/2+.5,{n:14})}
 const L=Math.hypot(LX,HY)*(N1-N0),a=Math.atan2(HY,LX),c=(N0+N1)/2;t.box(L,.12,.12,"#26305A",mx(c),my(c)+1.42,-LG/2+.25,{rz:a,r:.04});
 // en bas : une pelouse ; en haut : le sommet, son arche dorée et son drapeau
 const bx=mx(N0)-9,by=my(N0)-HY;t.cyl(11,9,2.4,"#3FC24E",bx,by-1.2,0,{n:40}).cyl(9,3,6,"#9A6B45",bx,by-5.2,0,{n:24});arbre(t,bx-3,-6,1.3);t.g.slice(-1);
 const hx=mx(N1)+8,hy=my(N1);t.cyl(8.4,7,2.4,"#3FC24E",hx,hy-1.2,0,{n:40}).cyl(7,2,6,"#9A6B45",hx,hy-5.2,0,{n:24}).tore(3,.42,"#F2C230",hx-4,hy+2.8,0,{ry:PI/2}).cyl(.12,.12,8,"#FFFFFF",hx,hy+4,0,{n:8}).box(3.2,1.9,.1,"#F04A2E",hx+1.65,hy+6.9,0,{r:.04});
 return t.mesh()}
const ARB=()=>{};
const n_=()=>{const n=new Tas;for(let i=-5;i<9;i++)for(const s of[0,1,2]){const q=alea(i*7+s),z=[-16,-28,11][s]-8*q;nuage(n,i*13+9*q+(s==2?4:0),my(i*13/LX)+[-9,3,-15][s]+5*alea(i+s*3),z,1.3+.9*q)}return n.mesh({ombre:false,mat:new T.MeshLambertMaterial({vertexColors:true,emissive:"#9FB4D8",emissiveIntensity:.75})})};
// ---- poussière, feuilles volantes ----
const Mx=new T.Matrix4,Eu=new T.Euler,Qu=new T.Quaternion,Po=new T.Vector3,Ec=new T.Vector3,Co=new T.Color;
class Cubes{constructor(n){this.m=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshLambertMaterial({emissive:"#333344"}),n);this.m.castShadow=true;this.m.frustumCulled=false;this.n=n;this.i=0;for(let i=0;i<n;i++)this.m.setColorAt(i,Co.set("#fff"))}
 met(x,y,z,s,c,r=0){if(this.i>=this.n||s<=0)return;Eu.set(r,r*1.7,r*.6);Mx.compose(Po.set(x,y,z),Qu.setFromEuler(Eu),Array.isArray(s)?Ec.set(...s):Ec.setScalar(s));this.m.setMatrixAt(this.i,Mx);this.m.setColorAt(this.i++,Co.set(c))}
 pret(){this.m.count=this.i;this.m.visible=this.i>0;this.m.instanceMatrix.needsUpdate=true;this.m.instanceColor.needsUpdate=true}}
const poussiere=(k,x,y,z,n=8,t=1,c="#FFFFFF")=>{if(k<0||k>16)return;for(let i=0;i<n;i++){const a=alea(i)*6.3,r=(.3+1.5*alea(i*3))*out(k/16)*t;cu.met(x+cos(a)*r,y+.15+(.2+.9*alea(i*7))*out(k/16)*t,z+sin(a)*r*.7,(.12+.2*alea(i*5))*t*(1-k/16),c,i+k*.1)}};
// u = marche où il en est (nombre à virgule) → hauteur et foulée
const haut=u=>{const i=floor(u),q=u-i;return my(i)+HY*io(cl((q-.25)/.55))},monte=(p,u,z,o={},saute=1)=>{const q=u*PI,s=sin(q),c=cos(q);p.pose({bg:[s*.9,.05,0,.7],bd:[-s*.9,.05,0,.7],jg:[-.35-s*.75,.55+cl(c)*.9],jd:[-.35+s*.75,.55+cl(-c)*.9],t:[.16,s*.1,0],h:[-.1,0,0],y:.05+.14*abs(c)*saute,...o}).en(mx(u),haut(u),z,PI/2)};
const assis=(o={})=>({y:-.1,jg:[-1.45,1.3,.1],jd:[-1.45,1.3,.1],bg:[-.75,.05,.15,.5],bd:[-.75,.05,.15,.5],...o});
const plan=(de,o)=>({de,...o}),yeux=(f,n=0)=>bat(f,n)?"b":"n",r4=e=>Math.round(cl(e*1.15)*4)/4;
function plans(){return[
// 1. Alex monte ; la caméra recule et découvre l'escalier
plan(0,{init(g){this.a=P.ALEX();g.add(this.a.g);this.c=P.chat();this.c.scale.setScalar(.8);g.add(this.c)},
 maj(f,k,n){const u=-3+k*.085;monte(this.a,u,1.7,{f:{m:"r",y:yeux(f)}});this.c.position.set(mx(8),my(8),-1.9);this.c.rotation.y=-.9;this.c.maj(f);const j=D("e2")-3,t=io(seg(k,j-4,j+26)),x=mx(u),y=haut(u);return cam([x+mix(3.6,8.5,t),y+mix(2.9,7.5,t),mix(6.6,21,t)],[x+mix(.1,2.6,t),y+mix(2.05,3.4,t),1.2],mix(40,44,t))}}),
// 2. il rate une marche
plan(D("e3")-3,{init(g){this.a=P.ALEX();g.add(this.a.g)},
 maj(f,k,n){const r=m("e3",3)-this.de,u0=3,q=k-r;let u=u0+min(k,r)*.085;const x0=mx(u);this.q=q;if(q<0){monte(this.a,u,1.9,{f:{m:"r",y:"n"}})}else{const t=cl(q/9),b=ressort(q,9,.6,.16),a=q<9;const w=sin(q*1.5);
   this.a.pose(a?{bg:[-2.2+w*.9,.7,0,.2],bd:[-2.2-w*.9,.7,0,.2],jg:[-1.2*t,.3],jd:[.9*t,.3],t:[.75*t,0,0],h:[-.5*t,0,0],y:.35*sin(t*PI),f:{y:"g",m:"o",s:"h",pupille:12}}:{bg:[-1.5,.15,0,.1],bd:[-1.5,.15,0,.1],jg:[-.45,1.75],jd:[-.15,1.5],t:[.85,0,0],h:[-.75+.06*sin(q*.5),.55*seg(q,20,28),0],y:-.42-.12*cloche(q,9,15),s:.1*cloche(q,9,16),f:{y:q<24?"x":"g",m:q<24?"g":"O",s:"h",pupille:16}}).en(x0+1.1*t,my(floor(u+.2)),1.9,PI/2-.25*t);poussiere(q-9,x0+1.9,my(floor(u+.2))+.6,2.3,14,1.2)}
  const z=io(seg(q,2,14)),y=haut(min(u,u0+r*.085)),s=q>=9&&q<18?.14*(1-(q-9)/9):0;return cam([x0+mix(5.6,5.6,z)+s*sin(q*3),y+mix(4.2,4.0,z)+s*cos(q*4),mix(11.5,9.4,z)],[x0+mix(.3,1.5,z),y+mix(1.9,1.75,z),1.6],40)},
 texte(c,f,k){if(this.q>=0){X.choc(c,this.q-9,560,900,1.9,"#FFE63A");X.cri(c,this.q-8,"PAF !",540,400,230,"#FF5A3C",{rot:-6,d:16})}}}),
// 3. redescendre tout en bas ?
plan(D("e4")-3,{init(g){this.a=P.ALEX();g.add(this.a.g);const k=this.k=calendrier();k.scale.setScalar(1.6);k.position.set(mx(N0)-5,my(N0)-HY,0);k.rotation.y=.9;k.met("LUNDI","4","janvier");g.add(k)},
 maj(f,k,n){const u=8,x=mx(u),y=my(u),t=io(seg(k,2,n-4));this.a.pose({bg:[-.5,.1,0,1.6],bd:[-.2,.1,0,.2],h:[.42,.1*sin(f/7),0],t:[.2,0,0],f:{y:"g",m:"t",s:"h",pupille:13,ry:.9}}).en(x,y,0,-PI/2);return cam([x+mix(3.2,4.6,t),y+mix(4.6,7.4,t),mix(3.8,2.6,t)],[x-mix(3.5,10,t),y+mix(.8,-4,t),0],mix(48,56,t))},
 texte(c,f,k){X.gouttes(c,f,690,560,.9)}}),
// 4. en bas, fier de lui : « je recommence lundi »
plan(D("e5")-3,{init(g){this.a=P.ALEX();const k=this.k=calendrier();k.scale.setScalar(.95);k.met("LUNDI","4","janvier");g.add(this.a.g,k)},
 maj(f,k,n){const x=mx(N0)-6.5,y=my(N0)-HY,j=m("e5",4)-this.de,t=back(seg(k,j-3,j+6));this.a.pose({bg:[-.35*t,1.35*t,0,0],bd:[0,.35,0,1.2],h:[0,.28*t,.08*t],t:[0,.1*t,-.05*t],y:.18*cloche(k-j,0,9),s:.08*cloche(k-j,8,13),f:{m:"r",y:k>j+10?"f":yeux(f),rx:.6}}).en(x-1.05,y,0,0);this.k.position.set(x+1.4,y,.3);this.k.rotation.y=-.14;return cam([x-.1+.01*k,y+2.4,12.2-.02*k],[x+.35,y+2.35,0],43)},
 texte(c,f,k){X.choc(c,k-(m("e5",4)-this.de),760,760,1.6,"#FFE63A")}}),
// 5. le chat : ben non
plan(D("e6")-3,{init(g){this.c=P.chat();g.add(this.c)},
 maj(f,k,n){const x=mx(5),y=my(5),e=max(en("e6",f),en("e7",f)),j=D("e7")-this.de;this.c.position.set(x,y,.4);this.c.rotation.y=-.1;this.c.maj(f,{h:[k<j?.02:-.05,k<j?.34*sin(k*.62)*cl((j-k)/6):0,k>j?.13*sin((k-j)/6):0],f:{...(e>.14?{m:"o",a:r4(e),zb:384}:{m:"3"}),y:k<j?"d":yeux(f),peau:"#8C93A6",s:k>j?"h":""}});const t=out(seg(k,0,9));return cam([x+.5,y+mix(1.9,1.65,t),mix(6.2,4.0,t)-.006*k],[x,y+1.28,.4],40)}}),
// 6. sauf avec le sport
plan(D("e8")-3,{init(g){this.a=P.ALEX();this.b=P.barre();g.add(this.a.g,this.b)},
 maj(f,k,n){const x=mx(10),y=my(10),j=m("e8",3)-this.de,t=.02*sin(f*2.7),q=k>j?1:0;this.a.pose({bg:[0,2.92,0,.08],bd:[0,2.92,0,.08],jg:[0,0,.12],jd:[0,0,.12],y:-.04,h:[0,0,q?.06:0],f:q?{y:"n",m:"g",s:"h",rx:1,joues:1}:{y:"b",m:"g",s:"c",rouge:1}}).en(x,y,.6,0);for(const w of[this.a.bg,this.a.bd])w.scale.set(1,1.34,1);this.b.scale.setScalar(.9);this.b.position.set(x,y+3.62,.75);this.b.rotation.z=t;const z=io(seg(k,j-3,j+5));return cam([x-.3,y+mix(2.3,2.6,z),mix(12.4,7.6,z)],[x,y+mix(2.5,2.45,z),0],40)}}),
// 7. tu rates mardi : une croix
plan(D("e9")-3,{init(g){this.k=calendrier();this.a=P.ALEX();g.add(this.k,this.a.g)},
 maj(f,k,n){const x=mx(12),y=my(12),j=this.j=m("e9",3)-this.de,q=k-j,w=q>0?.1*Math.exp(-q*.12)*sin(q*.9):0;this.k.met("MARDI","5","janvier");this.k.scale.setScalar(.95);this.k.position.set(x+1.1,y,.2);this.k.rotation.set(0,-.1,w);this.a.pose({bg:[0,.1,0,.2],bd:[-.2,.1,0,.4],h:[q>0?.2:0,.6,0],f:{y:q>0?"g":"n",m:q>0?"t":"p",s:"h",rx:.8,pupille:15}}).en(x-1.35,y,.2,0);return cam([x+.1,y+2.5,12.4-.02*k-(q>0?.5*out(cl(q/5)):0)],[x+.1,y+2.35,0],42)},
 texte(c,f,k){const q=k-this.j;if(q<0)return;const v=this.k.localToWorld(new T.Vector3(0,2.3,.12)).project(C),X0=(v.x+1)*540,Y0=(1-v.y)*960;const z=q<2?1.7:1+.25*Math.exp(-q*.5);c.save();c.translate(X0,Y0);c.scale(z,z);c.rotate(-.06);c.lineCap="round";for(const[w,s]of[[78,X.NUIT],[50,"#FF3B4E"]]){c.lineWidth=w;c.strokeStyle=s;c.beginPath();c.moveTo(-135,-135);c.lineTo(135,135);c.moveTo(135,-135);c.lineTo(-135,135);c.stroke()}c.restore();X.choc(c,q,X0,Y0,2)}}),
// 8. et hop : il dévale tout l'escalier sur les fesses
plan(D("e10")-3,{init(g){this.a=P.ALEX();this.m=P.MAMIE();this.ca=P.caddie();g.add(this.a.g,this.m.g,this.ca)},
 maj(f,k,n){const u=14-k*.2,q=(k*.2)%1,x=mx(u),y=my(floor(u))+HY*(1-q<.5?0:0)+.5*sin(q*PI)*.5,i=floor(u);const Y=my(u)+.2+.28*abs(sin(u*PI));this.a.pose({y:-.72,s:.12*(1-abs(sin(u*PI))),jg:[-1.75+.2*sin(k*.9),.15,.2],jd:[-1.65-.2*sin(k*.9),.15,.2],bg:[-2.6+.3*sin(k*1.1),.5,0,.2],bd:[-2.6-.3*sin(k*1.1),.5,0,.2],t:[-.18,0,.05*sin(k)],h:[.05,0,.08*sin(k*.8)],f:{y:"g",m:"o",s:"h",pupille:11}}).en(x,Y,.5,-PI/2);poussiere((k%5)*2,x+1.1,my(u),.5,6,.9);
  const v=4+k*.05;this.m.pose({...marche(k*.5,.7),h:[0,-.6*cloche(k,8,n-4),0],bd:[.55,.1,0,.1],f:{m:k>14?"O":"s",y:"n",s:"h"}}).en(mx(v),haut(v),-1.7,PI/2);this.ca.position.set(mx(v)-1.1,haut(v)+.1,-2.1);this.ca.rotation.set(0,PI/2,-.0);
  ["MER","JEU","VEN","SAM","DIM"].forEach((_,j)=>{for(let h=0;h<3;h++){const p=(k*1.0+j*9+h*17)%46;cu.met(x+1+p*.09+j*.3,Y+1.5+p*.09+.6*sin(p*.3+j),-1+2.4*alea(j+h*5),[.55,.66,.03],h?"#FFFFFF":"#F0432E",p*.16+j)}});
  return cam([x-6.6,Y+3.0+.05*sin(k*2.2),8.6],[x+.4,Y+1.9,0],44)},
 texte(c,f,k){X.vitesse(c,f,.6);const b=["BOUM","BOUM","BOUM"],L=F_("e10")-this.de;X.cri(c,k-L,"BOUM BOUM…",540,360,150,"#FF5A3C",{rot:5,d:18})}}),
// 9. une marche. pas l'escalier
plan(D("e11")-3,{init(g){this.a=P.ALEX();g.add(this.a.g);this.h=new Tas().box(LX+.1,.1,3.56,"#FFE63A",0,0,0,{r:.03}).mesh({lum:1,ombre:false});g.add(this.h)},
 maj(f,k,n){const u=26,x=mx(u),y=my(u),j=D("e12")-this.de,t=io(seg(k,j-5,j+20)),p=k>j+12;this.a.pose(assis({h:[p?-.1:.28,(p?1.15:.1)*io(seg(k,j+6,j+15)),0],t:[.12*(1-t),0,0],f:p?{y:"n",m:"r",s:"h"}:{y:yeux(f),m:"t",s:"t",ry:.8}})).en(x,y,0,-PI/2);this.h.position.set(mx(u-2),my(u-2)+.035,0);const o=seg(k,m("e11",3)-this.de-2,m("e11",3)-this.de+3);this.h.visible=o>0;this.h.scale.set(1,1,max(.01,back(o)));
  return cam([x+mix(-8.2,-10.5,t),y+mix(3.3,3.4,t),mix(7.2,7.6,t)],[x+mix(-1.3,7,t),y+mix(.35,5.6,t),mix(0,-1.5,t)],mix(42,50,t))},
 texte(c,f,k){const j=D("e12")-this.de+16;if(k>j)X.pastille(c,k-j,"Tu es déjà là 💪",330,{t:60,fond:"#FFE63A"})}}),
// 10. décale-la à demain : l'écran « Reporter la séance »
plan(D("e13")-3,{init(g){this.a=P.ALEX();g.add(this.a.g);this.t=new Tas().box(.36,.64,.07,"#23253A",0,0,0,{r:.03}).box(.3,.54,.08,"#8FE0FF",0,0,.008,{r:.02}).mesh();g.add(this.t)},
 maj(f,k,n){const x=mx(26),y=my(26),j=m("e14",2)-this.de;this.a.pose(assis({bg:[-1.1,-.05,.25,1.0],bd:[-1.1,-.05,.25,1.0],h:[.3,0,0],f:{y:k>j+12?"f":"n",m:k>j?"r":"s",ry:.8}})).en(x,y,0,-PI/2);this.t.position.set(x-1.35,y+1.55,0);this.t.rotation.set(0,-PI/2,0);return cam([x-7.6,y+4.3-.004*k,5.4],[x-.6,y+3.1,0],46)},
 texte(c,f,k){const j=m("e14",2)-this.de;ecran(c,k-3,k-j,k-j-13)}}),
// 11. et continue de monter ; la mamie passe
plan(D("e15")-3,{cri:F_("e15")+2,init(g){this.a=P.ALEX();this.m=P.MAMIE(1);this.ca=P.caddie();g.add(this.a.g,this.m.g,this.ca);this.c=P.chat();this.c.scale.setScalar(.8);g.add(this.c)},
 maj(f,k,n){const u=18+k*.085,c=this.cri-this.de,v=u-1.2+min(k-c,26)*.055+max(0,k-c-26)*.008,q=k-c;monte(this.a,u,-1.1,{h:[-.1,q>0&&q<40?.4:0,0],f:q>0&&q<30?{y:"g",m:"O",s:"h",pupille:14}:{y:yeux(f),m:"r",s:"c"}});monte(this.m,v,2.0,{bd:[.55,.1,0,.1],h:[0,q>-4&&q<26?-.35:0,0],f:q>-4&&q<26?{m:"o",y:"f",cs:"#8E8BA0"}:{m:"r",y:yeux(f,1),cs:"#8E8BA0"}});this.ca.position.set(mx(v)-1.25,haut(v)+.15,1.3);this.ca.rotation.set(0,PI/2,0);this.ca.rotation.z=.12*sin(k*.9);
  this.c.position.set(mx(30),my(30),-1.9);this.c.rotation.y=-.9;this.c.maj(f);poussiere(k%10*1.6,mx(u)-.8,haut(u),-1.1,5,.7);
  const t=io(seg(k,4,60)),x=mx(u),y=haut(u);return cam([x+mix(6.4,8,t),y+mix(4.2,5.2,t),mix(9.6,15.5,t)],[x+mix(.2,.9,t),y+mix(1.9,2.3,t),0],44)},
 texte(c,f,k){if(k<F_("e15")-this.de)X.vitesse(c,f,.4);const q=f-this.cri;X.cri(c,q,"TROP LENTS !",540,440,160,"#C77DFF",{rot:4,d:22});fin(c,q-32)}}),
]}
const SAP="#1F4D3A",CRE="#FBF6EA",OR="#D9A441";
function fin(c,k){if(k<0)return;const z=back(k/10);c.save();c.translate(540,370);c.scale(z,z);c.rotate(-.015);const w=900,h=300;c.shadowColor="rgba(10,10,40,.4)";c.shadowBlur=40;c.shadowOffsetY=18;rr(c,-w/2,-h/2,w,h,60);c.fillStyle="#fff";c.fill();c.shadowColor="transparent";c.lineWidth=7;c.strokeStyle=X.NUIT;c.stroke();c.drawImage(logo,-392,-88,176,176);c.textAlign="left";c.fillStyle=SAP;c.font="800 104px Fraunces";c.fillText("Calosport",-180,14);c.fillStyle=X.NUIT;c.font="700 46px Poppins";c.fillText("Gratuit, lien en bio",-176,86);c.restore()}
// L'écran de l'appli, mêmes mots que reschedule.js (fenêtre « Reporter la séance »), redessiné en grand pour être lu sur un téléphone
function ecran(c,k,d,o){if(k<0)return;const z=back(k/9);c.save();c.translate(540,690);c.scale(z,z);const w=900,h=920;c.shadowColor="rgba(10,10,40,.5)";c.shadowBlur=60;c.shadowOffsetY=26;rr(c,-w/2,-h/2,w,h,64);c.fillStyle=CRE;c.fill();c.shadowColor="transparent";c.lineWidth=7;c.strokeStyle=X.NUIT;c.stroke();c.textAlign="left";c.fillStyle=SAP;c.font="800 68px Fraunces";c.fillText("Reporter la séance",-385,-345);
 rr(c,-385,-295,770,170,36);c.fillStyle="#FFFFFF";c.fill();c.fillStyle=X.NUIT;c.font="800 54px Poppins";c.fillText("Jambes",-345,-215);c.font="700 42px Poppins";c.fillStyle="#6B7186";c.fillText("mardi 5 janvier · 18:00",-345,-155);
 const on=d>=0,b=on?1-.06*cloche(d,0,7):1;const puce=(x,l,s,a)=>{c.save();c.translate(x,10);a&&c.scale(b,b);rr(c,-183,-95,366,190,40);c.fillStyle=a&&on?SAP:"#FFFFFF";c.fill();c.lineWidth=5;c.strokeStyle=a&&on?SAP:"#DDD3BC";c.stroke();c.textAlign="center";c.fillStyle=a&&on?"#FFFFFF":X.NUIT;c.font="800 52px Poppins";c.fillText(l,0,-4);c.font="700 38px Poppins";c.fillStyle=a&&on?"#CFE3D6":"#6B7186";c.fillText(s,0,54);c.restore()};puce(-202,"Demain","mer. 6 janv.",1);puce(202,"Un autre jour","Choisir la date",0);
 if(on){c.textAlign="center";c.font="700 40px Poppins";c.fillStyle=X.NUIT;c.globalAlpha=cl(d/5);c.fillText("Nouvelle date : mercredi 6 janvier",0,180);c.globalAlpha=1}
 c.save();c.translate(0,310);const e=o>=0?1-.05*cloche(o,0,7):1;c.scale(e,e);rr(c,-385,-70,770,140,70);c.fillStyle=on?SAP:"#B9C4BB";c.fill();c.textAlign="center";c.fillStyle="#FFFFFF";c.font="800 56px Poppins";c.fillText(o>=3?"C'est noté 💪":"Reporter",0,20);c.restore();
 // le doigt
 const q=d<0?io(seg(d,-14,-1)):1,r=io(seg(o,-9,-1)),x=mix(mix(330,-150,q),120,r),y=mix(mix(430,45,q),330,r),p=(d>=0&&d<4)||(o>=0&&o<4);if(d>-14&&o<5){c.beginPath();c.arc(x,y,p?46:58,0,7);c.fillStyle="rgba(217,164,65,.55)";c.fill();c.lineWidth=7;c.strokeStyle="#FFFFFF";c.stroke()}c.restore()}
export async function init(){R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.setSize(W,H,false);R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;S=new T.Scene;S.fog=new T.Fog("#BDE3FA",50,170);S.background=ciel(CIELS.jour);C=new T.PerspectiveCamera(42,9/16,.1,420);S.add(escalier());nu=n_();S.add(nu);
 he=new T.HemisphereLight("#DCEBFF","#A3A97F",2.05);so=new T.DirectionalLight("#FFF0D2",3);so.castShadow=true;so.shadow.mapSize.set(2048,2048);so.shadow.camera.far=130;so.shadow.bias=-.0006;so.shadow.normalBias=.03;so.shadow.radius=2.4;S.add(he,so,so.target);cu=new Cubes(300);S.add(cu.m);
 logo=new Image;logo.src="/calosport-icon-192.png";await logo.decode();cv=document.createElement("canvas");cv.width=W;cv.height=H;g2=cv.getContext("2d");PL=plans();PL.forEach((p,i)=>{p.n=(PL[i+1]?.de??TOTAL)-p.de;p.g=new T.Group;p.init(p.g);p.g.visible=false;S.add(p.g)});return TOTAL}
export function dessine(f,sans){let i=PL.length-1;while(i&&f<PL[i].de)i--;const p=PL[i];PL.forEach(q=>q.g.visible=q===p);cu.i=0;const k=f-p.de,c=p.maj(f,k,p.n);cu.pret();C.position.set(...c.p);C.fov=c.f;C.lookAt(new T.Vector3(...c.t));C.updateProjectionMatrix();
 const s=15,q=so.shadow.camera;q.left=q.bottom=-s;q.right=q.top=s;q.updateProjectionMatrix();so.target.position.set(...c.t);so.position.set(c.t[0]+12,c.t[1]+30,26);nu.position.x=-f*.012;R.render(S,C);g2.setTransform(1,0,0,1,0,0);g2.drawImage(R.domElement,0,0);g2.setTransform(W/1080,0,0,W/1080,0,0);X.vignette(g2);if(!sans){p.texte&&p.texte(g2,f,k);X.sousTitre(g2,f,MOTS)}return cv.toDataURL("image/jpeg",.94)}
const MOTS=Object.values(V).flatMap(x=>x.m.map(w=>[w[0],x.d+w[1],x.d+w[2],w[3]]));
export const couverture=()=>{dessine(m("e3",3)+15,1);g2.setTransform(W/1080,0,0,W/1080,0,0);g2.save();g2.textAlign="center";g2.lineJoin="round";const l=(t,y,z,c)=>{g2.font=`800 ${z}px Poppins`;g2.lineWidth=z*.3;g2.strokeStyle=X.NUIT;g2.strokeText(t,0,y+z*.06);g2.strokeText(t,0,y);g2.fillStyle=c;g2.fillText(t,0,y)};g2.translate(540,420);g2.rotate(-.045);l("UNE MARCHE",-20,138,"#FFFFFF");l("RATÉE…",140,186,X.JAUNE);g2.restore();return cv.toDataURL("image/png")};
export const reperes=()=>({total:TOTAL,plans:PL.map(p=>p.de),voix:Object.fromEntries(Object.entries(V).map(([k,v])=>[k,v.d])),paf:m("e3",3)+9,lundi:m("e5",4),croix:m("e9",3),boum:F_("e10"),marche:m("e11",3),demain:m("e14",2),cri:PL[10].cri,foulee:.085});
