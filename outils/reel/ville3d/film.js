// Le film : 14 plans. Tout est calculé à partir du numéro d'image et des mots de la voix (mots.js).
import {T,Tas,groupe,cl,mix,seg,io,out,back,ressort,alea,cloche,v3,sin,cos,abs,min,max,PI,floor} from "./outils3d.js";
import {monde,CIELS,ciel,Z,FEUILLES,calendrier,horloge,canape,reverbere,voiture} from "./monde.js";
import * as P from "./perso.js";import {marche,course,bat,parle} from "./perso.js";
import * as X from "./textes.js";import {V,TOTAL} from "./mots.js";
const AP=5,QUEL=()=>{const d=D("v2")-3,v=i=>m("v2",i)-d;return[0,v(1),v(3),v(4),v(5)+4,v(5)+15]};let R,S,C,M,so,he,cv,g2,logo,confetti;const CI={},W=+new URLSearchParams(location.search).get("w")||1080,H=W*16/9;
const D=v=>V[v].d,m=(v,i)=>V[v].d+V[v].m[i][1],F_=v=>V[v].d+V[v].n,en=(v,f)=>V[v].e[floor(f-V[v].d)]||0;
// ---- lumière, saison ----
function heure(h){const j=h==="jour",a=h==="aube",n=h==="neige";S.background=CI[h]||(CI[h]=ciel(CIELS[h]));he.color.set(a?"#C9A6E8":"#DCEBFF");he.groundColor.set(a?"#6A5A86":n?"#C8D4E6":"#A3A97F");he.intensity=a?1.5:n?2.2:2.05;so.color.set(a?"#FF9E5E":n?"#EAF2FF":"#FFF0D2");so.intensity=a?2.6:n?2:3.0;S.fog.color.set(CIELS[h][2])}
function saison(s){M.neige.visible=s==="hiver";M.mortes.visible=s==="automne";FEUILLES.color.setRGB(...{hiver:[22,2.1,11],automne:[30,.62,.7],printemps:[1.5,1.25,1.4],ete:[1,1,1]}[s||"ete"])}
// ---- petits cubes (poussière, neige, confettis, feuilles volantes) ----
const Mx=new T.Matrix4,Eu=new T.Euler,Qu=new T.Quaternion,Po=new T.Vector3,Ec=new T.Vector3,Co=new T.Color;
class Cubes{constructor(n){this.m=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshLambertMaterial({emissive:"#333344"}),n);this.m.castShadow=true;this.m.frustumCulled=false;this.n=n;this.i=0;for(let i=0;i<n;i++)this.m.setColorAt(i,Co.set("#fff"))}
 vide(){this.i=0}met(x,y,z,s,c,r=0,sz){if(this.i>=this.n||s<=0)return;Eu.set(r,r*1.7,r*.6);Mx.compose(Po.set(x,y,z),Qu.setFromEuler(Eu),Array.isArray(s)?Ec.set(...s):Ec.setScalar(s));this.m.setMatrixAt(this.i,Mx);this.m.setColorAt(this.i,Co.set(c));this.i++}
 pret(){this.m.count=this.i;this.m.visible=this.i>0;this.m.instanceMatrix.needsUpdate=true;if(this.m.instanceColor)this.m.instanceColor.needsUpdate=true}}
let cu;
const poussiere=(k,x,y,z,n=8,t=1,c="#FFFFFF",gr=0)=>{if(k<0||k>16)return;for(let i=0;i<n;i++){const a=alea(i+gr*31)*6.3,r=(.3+1.5*alea(i*3+gr))*out(k/16)*t;cu.met(x+cos(a)*r,y+.15+(.2+.9*alea(i*7+gr))*out(k/16)*t,z+sin(a)*r*.7,(.12+.2*alea(i*5+gr))*t*(1-k/16),c,i+k*.1)}};
// ---- plans ----
const lieu=(n,c=1,dx=0)=>{const g=new T.Group;g.position.set(c*6,.25,Z(n)+(c>0?4:0)+c*dx);g.rotation.y=-c*PI/2;return g};  // repère d'un plan : x vers la droite de l'image, z vers la caméra, maison derrière
const plan=(de,o)=>({de,...o});let PL=[];
const cam=(p,t,f=38)=>({p,t,f});
const FIGU=[P.COUREUR,P.CYCLISTE,P.LEA,P.ALEX];
function rue3(g){                                              // la mamie et tous ceux qui n'arrivent pas à la doubler
 const o={ma:P.MAMIE(),ca:P.caddie(),co:P.COUREUR(),cy:P.CYCLISTE(),ve:P.velo(),au:voiture("#7BD21E"),au2:voiture("#2F8BFF")};g.add(o.ma.g,o.ca,o.co.g,o.cy.g,o.ve,o.au,o.au2);
 o.maj=(f,z,vit=1,t={})=>{const p=f*.36*vit;o.ma.pose({...marche(p,.62),bd:[.55,.1,0,.1],h:[0,.1*sin(f/13),.05*sin(f/9)],f:t.fm||{m:"s",y:bat(f)?"b":"n"}}).en(t.mx||0,0,z);o.ca.position.set((t.mx||0)-.72,.02+.05*abs(sin(f*.9)),z-1.0);o.ca.rotation.set(-.38,0,.03*sin(f*.7));o.ca.roues.forEach(r=>r.rotation.x=f*.8);
  const q=f*.62*vit;o.co.pose({...course(q),f:{y:"g",m:"g",s:"t",rouge:1}}).en(2.15,0,z-3.1+.25*sin(f/9));
  o.ve.position.set(-2.3,0,z-4.0+.3*sin(f/7+1));o.ve.rotation.z=.06*sin(f*.5);o.ve.roues.forEach(r=>r.rotation.x=f*.9);const w=f*.75*vit;o.cy.pose({y:.42,t:[.62,.07*sin(w),0],h:[-.45,0,.08*sin(w)],bg:[-1.15,0,0,.35],bd:[-1.15,0,0,.35],jg:[-.85-.45*sin(w),1.15+.4*cos(w)],jd:[-.85+.45*sin(w),1.15-.4*cos(w)],f:{y:"x",m:"g",rouge:1}}).en(-2.3,0,z-4.35+.3*sin(f/7+1));
  for(const[a,x,d]of[[o.au,1.75,-8.6],[o.au2,-1.9,-10.2]]){a.position.set(x,.05*abs(sin(f*1.3+x)),z+d+.3*sin(f/8+x));a.rotation.set(-.03,.02*sin(f*.7),0);a.roues.forEach(r=>r.rotation.x=f*.8)}
  for(let i=0;i<9;i++){const k=(f+i*3.1)%16,e=[[2.15,-3.6],[-2.3,-5],[0,-1.4],[1.75,-11],[-1.9,-12.6]][i%5];cu.met(e[0]+.5*sin(i*9),.2+k*.1,z+e[1]-k*.24,.34*(1-k/17),"#FFFFFF",i+k*.2)}
  for(let i=0;i<4;i++){const k=(f+i*5)%18;cu.met(1.75+.6*sin(i*5),1.4+k*.12,z-6.4-k*.12,.42*(1-k/19),"#E9EDF5",i+k*.1)}};return o}
const porteVoix=p=>{const m=P.megaphone();m.position.set(.02,.24,.66);p.tete.add(m);p.pv=m};
function chatCache(g,x,y,z,s=.62,ry=0){const c=P.chat();c.position.set(x,y,z);c.scale.setScalar(s);c.rotation.y=ry;g.add(c);return c}
const saut=q=>{const k=q%19.18*.73;return{y:.5*cloche(k,1,11),s:.16*cloche(k,10,14)-.08*cloche(k,1,8)}};   // un saut tous les deux battements de la musique
function plans(){const v=(a,i,d=0)=>m(a,i)+d;
return[
// 1. la ville vue du ciel
plan(0,{init(g){this.p=[...Array(12)].map((_,i)=>{const p=FIGU[i%4]();g.add(p.g);p.i=i;return p});this.a=[voiture("#7BD21E"),voiture("#F2B705")];g.add(...this.a);this.o=70;this.c=chatCache(g,10.6,8.4,4,1.3,-1.2)},
 maj(f,k,n){this.p.forEach((p,i)=>{const c=i%2?1:-1,d=i%3?1:-1;p.pose(marche(f*.35+i,.9)).en(c*(5.6+.7*(i%3)),.25,-34+i*5.2+d*f*.09,d>0?0:PI)});this.a[0].position.set(2.1,0,20-f*.3);this.a[0].rotation.y=PI;this.a[1].position.set(-2.1,0,-30+f*.3);this.c.maj(f);
  const t=io(seg(k,0,n+6));return cam([mix(-1,-2,t),mix(44,11,t),mix(48,17,t)],[mix(0,4,t),0,mix(-4,4,t)],mix(40,44,t))}}),
// 2. le gars du lundi
plan(Math.round(Math.round((v("v1",3)-1)/9.5893)*9.5893),{init(g){const l=this.l=lieu(0,1,2.4);g.add(l);this.a=P.ALEX();this.k=calendrier();this.k.scale.setScalar(.78);this.k.position.set(1.28,0,.55);this.k.rotation.y=-.14;l.add(this.a.g,this.k);this.c=chatCache(l,-1.9,1.13,-2,.62,.4)},cal:["LUNDI","4","janvier"],cri:{de:F_("v1")+2},
 maj(f,k,n){const q=v("v1",9)-this.de,z=k-q;this.k.met(...this.cal);let o;if(z<-4){const s=sin(k*.42);o={bg:[0,1.45+1.2*s,0,0],bd:[0,1.45+1.2*s,0,0],jg:[0,0,.3+.24*s],jd:[0,0,.3+.24*s],y:.35*abs(cos(k*.42)),f:{m:"r",y:bat(f)?"b":"n"}}}else{const t=back((z+4)/8),y=saut(z>14?z-14:0);o={bg:[-.35*t,1.35*t+.08*sin(z*1.4)*cl(1-z/20),0,0],bd:[0,.35,0,1.2*t],...(z>14&&z<30?y:{}),h:[0,.32*t,.1*t],t:[0,.12*t,-.06*t],f:z>14&&z<34?{m:"r",y:"f"}:{m:"S"===0?"s":"r",y:"n",rx:.6}}}this.a.pose(o).en(-.95,0,.1);this.c.maj(f);
  const e=back(seg(z,-3,9));return cam([mix(.4,-.2,e)+.03*sin(f/9),mix(1.5,1.9,e),mix(10.4,9.6,e)-.5*seg(z,9,60)],[mix(-.3,.32,e),mix(2.2,2.15,e),0],mix(42,44.5,e))},
 texte(c,f,k){X.cri(c,f-this.cri.de,"LUNDI !",540,330,200,"#FF5A3C")}}),
// 3. il a jamais dit quel lundi : même image, une saison après l'autre
plan(D("v2")-3,{init(g){PL[1].init.call(this,g);this.k.position.set(1.28,0,.55)},maj(f,k,n){const d=this.de,q=QUEL(),i=q.filter(a=>k>=a).length-1,E=[["LUNDI","1er","février","hiver"],["LUNDI","5","avril","printemps"],["LUNDI","7","juin","ete"],["LUNDI","6","septembre","ete"],["LUNDI","4","octobre","automne"],["LUNDI","6","décembre","hiver"]][i],z=k-q[i];
  this.i=i;this.z=z;this.k.met(E[0],E[1],E[2]);saison(E[3]);heure(E[3]==="hiver"?"neige":"jour");const r=cloche(z,0,7);this.a.pose({bg:[-.35,1.35,0,0],bd:[0,.35,0,1.2],h:[0,.32,.1],t:[0,.12,-.06],y:.16*r,s:.1*cloche(z,5,10),f:i===5?{m:"g",y:"n",rouge:1}:{m:"r",y:i===2?"f":"n",rx:.6}}).en(-.95,0,.1);if(i===5)this.a.tete.rotation.z+=.05*sin(f*2.6);this.c.maj(f);const w=this.l.position;
  if(E[3]==="hiver")for(let j=0;j<110;j++){const y=6-((f*.055+alea(j)*6)%6);cu.met(w.x-6+9*alea(j*3)+.2*sin(f/9+j),y,w.z-4+8*alea(j*7),.075+.05*alea(j),"#FFFFFF",j)}
  if(E[3]==="automne"||E[3]==="printemps")for(let j=0;j<46;j++){const y=6-((f*.05+alea(j)*6)%6);cu.met(w.x-5+8*alea(j*3)+.5*sin(f/8+j),y,w.z-4+8*alea(j*7),[.2,.03,.15],E[3]==="automne"?["#E8892B","#D9552B","#F2B705"][j%3]:["#FFB6D0","#FFFFFF","#FF8FB8"][j%3],j+f*.12)}
  const e=.35*(i%2);return cam([-.2+.05*(i-2),1.9,9.1-.16*i-.02*z],[.32,2.15,0],44.5)},texte(c,f,k){X.choc(c,this.z,800,720,1.5,"#FFE63A")}}),
// 4. la mamie, de près puis tout le monde derrière
plan(D("v3")-3,{o:22,init(g){this.r=rue3(g)},cri:{de:F_("v3")+1},maj(f,k,n){const z=-34+k*.44,t=io(seg(k,v("v3",4)-this.de-6,v("v3",4)-this.de+12)),q=f-this.cri.de;this.r.maj(f,z,1,{fm:q>-2&&q<26?{m:"r",y:"f"}:{m:"s",y:bat(f)?"b":"n",rx:q<0&&t>.6?0:0}});
  return cam([mix(.9,-.7,t)+.04*sin(f*1.3),mix(2.2,4.3,t),z+mix(6.2,9.4,t)],[mix(0,.0,t),mix(2.05,1.35,t),z-mix(0,3,t)],mix(40,46,t))},
 texte(c,f,k){X.vitesse(c,f,.5);const t=v("v3",4)-this.de;if(k>t+4){X.gouttes(c,f,790,850,.8);X.gouttes(c,f+5,265,900,.7)}X.cri(c,f-this.cri.de,"TROP LENTS !",540,420,170,"#C77DFF",{rot:4})}}),
// 5. Léa encourage l'escargot
plan(D("v4")-3,{init(g){const l=this.l=lieu(-2);g.add(l);this.a=P.LEA();this.e=P.escargot();this.e.scale.setScalar(.86);l.add(this.a.g,this.e);porteVoix(this.a);this.c=chatCache(l,2.3,3.47,-4.15,.66,-.2)},cri:{de:F_("v4")+2},
 maj(f,k,n){const q=f-this.cri.de,b=cl(q>-3&&q<16?1:0);const p=back(seg(k,0,9));this.a.pose({bg:[-1.5,-.1,-.35,.95],bd:[-2.7+.35*sin(k*.6),.3,0,.35],jg:[0,0,.1],jd:[0,0,.14],t:[.14*b,.78,0],h:[.12+.06*b,.05,0],y:.14*abs(sin(k*.3)),s:.06*cloche(q,-3,5),f:b?{m:"o",y:"f",a:1}:{m:"r",y:bat(f)?"b":"n",rx:.35,ry:.2}}).en(-1.4,0,.1,.1);
  this.e.position.set(.75+k*.004+(q>0?.55*out(cl(q/14)):0),0,.5);this.e.rotation.y=-.12;this.e.maj(f,{gros:q>0?.45*cloche(q,0,30):0,peur:q>0&&q<12?.8:0});if(q>0)poussiere(q,...this.l.localToWorld(new T.Vector3(.5,0,.6)).toArray(),7,.8);this.c.maj(f);return cam([.1-.008*k,1.7,10.9-.02*k],[.1,2.15,0],42)},
 texte(c,f,k){X.cri(c,f-this.cri.de,"ALLEZ !",660,480,190,"#FFD21E",{rot:-6})}}),
// 6. … puis un lampadaire
plan(D("v4c")-3,{init(g){const l=this.l=lieu(3,-1);g.add(l);this.a=P.LEA();this.p=reverbere();this.p.position.set(1.45,0,-.3);l.add(this.a.g,this.p);porteVoix(this.a);this.c=chatCache(l,-2.8,1.13,-2,.6,.5)},cri:{de:F_("v4c")+1},
 maj(f,k,n){const q=f-this.cri.de,b=q>-3&&q<18;this.a.pose({bg:[-1.75,-.1,-.35,.95],bd:[-2.6+.3*sin(k*.7),.3,0,.4],t:[b?.1:0,.85,0],h:[-.2,.05,0],y:.12*abs(sin(k*.3)),f:b?{m:"o",y:"f"}:{m:"r",y:"n",rx:.35,ry:-.3}}).en(-1.15,0,.15,.1);this.p.rotation.z=q>0?-.16*Math.exp(-q*.07)*sin(q*.7)-.05:0;this.c.maj(f);return cam([-.2,1.4,9.7-.015*k],[.2,2.35,0],42)},
 texte(c,f,k){X.cri(c,f-this.cri.de,"ALLEZ !",380,400,180,"#FFD21E",{rot:-8})}}),
// 7. même les pigeons
plan(D("v4b")-3,{init(g){const l=this.l=lieu(1);g.add(l);this.p=[P.pigeon({bandeau:false}),P.pigeon({bandeau:false,c:"#9AA6C0"}),P.pigeon({bandeau:false,c:"#7F8AA6"})];this.p.forEach((p,i)=>{p.position.set([.1,-1.75,1.85][i],0,[.4,-.4,-.3][i]);p.scale.setScalar([1.12,.8,.8][i]);l.add(p)});this.a=P.LEA();this.a.en(-1.9,-.35,3.0,2.5,1.1);porteVoix(this.a);l.add(this.a.g);this.c=chatCache(l,2.6,1.13,-2,.6,-.3)},cri:{de:F_("v4b")+1},
 maj(f,k,n){const q=f-this.cri.de,s=q>0?Math.exp(-q*.05):0;this.a.pose({bg:[-1.75,0,-.2,1.3],bd:[-2.7,.3,0,.3]});this.p.forEach((p,i)=>{const h=q<0;p.maj({cou:h?.09*sin(f*.35+i*2):0,h:[q>0?-.35*s:0,h?.3*sin(f/10+i*2):0,q>0?.12*sin(q*1.6)*s:0],a:q>0?[.2,.9*s,.8*s]:[0,.02,0],y:q>0?.3*cloche(q,0,9):0,f:h?{y:bat(f,i)?"b":"d",peau:["#8693B0","#9AA6C0","#7F8AA6"][i],s:""}:{y:"g",s:"h",pupille:q>16?30:13}});p.rotation.y=[0,.25,-.25][i]});
  if(q>0)for(let j=0;j<16;j++){const e=out(cl(q/26)),w=this.l.localToWorld(new T.Vector3(.2+3.4*(alea(j)-.4)*e,1.2+2.6*alea(j*3)*e-.02*q,.3-2.2*alea(j*5)*e));cu.met(w.x,w.y,w.z,[.26,.04,.1],["#8693B0","#C5CDDF","#5B6787"][j%3],j+q*.16)}this.c.maj(f);const z=seg(q,14,30);return cam([.25,mix(1.55,1.75,io(z)),mix(9.6,6,io(z))],[.1,mix(1.7,1.95,io(z)),0],40)},
 texte(c,f,k){X.cri(c,f-this.cri.de,"ALLEZ !",560,440,200,"#FFD21E",{rot:5,d:16})}}),
// 8. le pigeon soulève vingt kilos
plan(D("v5")-3,{init(g){const l=this.l=lieu(-1,-1);g.add(l);this.p=P.pigeon();this.p.scale.setScalar(1.15);this.p.position.set(0,0,.2);this.b=P.barre();this.q=[-1,1].map(s=>{const p=P.pigeon({bandeau:false,c:s<0?"#9AA6C0":"#7F8AA6"});p.position.set(s*1.95,0,-1.1);p.scale.setScalar(.62);p.rotation.y=-s*.4;l.add(p);return p});l.add(this.p,this.b);this.c=chatCache(l,-2.7,1.13,-2,.62,.4)},cri:{de:F_("v5")},
 maj(f,k,n){const a=v("v5",4)-this.de,z=v("v5",8)-this.de-2,L=k<z?0:back((k-z)/9),e=k>a&&k<z?1:0,t=.03*sin(f*2.9)*(e||(L>0?.8:0));this.p.maj({y:-.16*e*seg(k,z-10,z)+.05*L,s:.1*e*seg(k,z-10,z)-.05*L,ag:[-.5*(1-L),mix(1.05,2.55,L)+t,mix(-.1,.25,L)],ad:[-.5*(1-L),mix(1.05,2.55,L)-t,mix(-.1,.25,L)],h:[-.08*L,0,t*2],f:k<a?{y:"n",s:"c",ry:bat(f)?.3:0}:L<.5?{y:"b",s:"c"}:{y:f-this.cri.de>2?"n":"g",s:"c"}});const E_=1+.42*L;for(const w of[this.p.ag,this.p.ad])w.scale.set(1,E_,1);const y=mix(1.62,3.22,L)-.14*e*seg(k,z-10,z);this.b.position.set(0,y,mix(.75,.15,L));this.b.rotation.z=t*.8;
  this.q.forEach((p,i)=>{const c=L>.5,u=abs(sin(f*.55+i));p.maj({y:c?.35*u:0,a:c?[0,1.7+.5*u,.3]:[0,0,0],f:c?{y:"f",s:""}:{y:"g",s:"h"}})});this.c.maj(f);if(k>z)poussiere(k-z,...this.l.localToWorld(new T.Vector3(0,0,.4)).toArray(),14,1.5);
  const u=io(seg(k,a-5,a+5)),s=k>z&&k<z+12?.09*(1-(k-z)/12):0;return cam([.06*sin(f/8)+s*sin(k*3),mix(2.45,1.7,u)+s*cos(k*4),mix(3.4,10.4,u)-.02*max(0,k-a)],[0,mix(2.45,2.3,u),.2],mix(34,42,u))},
 texte(c,f,k){const z=v("v5",8)-this.de-2;X.choc(c,k-z,200,560,1.3,"#FFE63A");X.choc(c,k-z,880,560,1.3,"#FFE63A");if(k>=z)X.pastille(c,k-z,"20 KG",205,{fond:"#FFE63A",t:64});X.cri(c,f-this.cri.de,"ROUUU !",540,460,180,"#7FE0D0",{rot:-5})}}),
// 9. le gars du lundi, affalé ; l'encouragement de Léa arrive
plan(D("v6")-3,{init(g){const l=this.l=lieu(0);g.add(l);this.a=P.ALEX();this.s=canape();this.t=new Tas().box(.36,.64,.07,"#23253A",0,0,0,{r:.03}).box(.3,.54,.08,"#8FE0FF",0,0,.008,{r:.02}).mesh();this.h=new Tas().box(.62,.75,.3,"#F2B705",0,0,0,{r:.08}).box(.64,.24,.31,"#E8432E",0,.02,0,{r:.03}).mesh();l.add(this.a.g,this.s,this.t,this.h);this.c=chatCache(l,-1.0,1.6,-.62,.5,.25)},
 maj(f,k,n){const A=this.A=v("v6",AP)-this.de+1,q=k-A;const w=q>4,b=q>0&&q<26,j=w?ressort(q,4,.5,.12):0,o=(f*.18)%6.28;this.a.pose({y:-.36+.08*j,t:[mix(-.3,-.02,j),0,0],h:[mix(.05,.12,j)-(w?0:.03*sin(f/7)),mix(0,-.35,j),0],jg:[-1.42,1.2,.12],jd:[-1.42,1.2,.12],bd:w?[-.9,-.05,.1,1.5]:[-.55,.05,.35,1.7+.5*sin(o)],bg:[-.6,.15,.1,.9],f:w?{y:"g",m:q>18?"r":"O",s:"h",rx:-.6,ry:.5}:{y:"d",peau:"#F2B68C",m:sin(o)>.2?"o":"p",a:.25,s:""}}).en(0,.05,.1);
  this.t.position.set(-1.05+(b?.05*sin(q*2.7):0),w?1.6:.95,w?1.0:.75);this.t.rotation.set(w?-.25:-1.2,w?.5:0,b?.1*sin(q*2.7):0);this.h.position.set(.95,1.0,.85);this.h.rotation.z=-.2;this.c.maj(f,{h:[0,w?-.2:.2,0]});const e=io(seg(q,-2,14));return cam([mix(.5,-.15,e),mix(1.9,2.0,e),mix(10.4,8.6,e)-.012*k],[mix(.25,.1,e),mix(2.0,2.3,e),0],40)},
 texte(c,f,k){X.notif(c,k-this.A,"Léa t'encourage 💪","Courage, tu vas y arriver !",290,logo)}}),
// 10. c'était un jeudi
plan(D("v7")-3,{init(g){const l=this.l=lieu(0);g.add(l);this.a=P.ALEX();this.k=calendrier();this.k.scale.setScalar(.86);this.k.position.set(1.15,0,-.6);this.k.rotation.y=-.15;l.add(this.a.g,this.k);this.c=chatCache(l,-2.6,1.13,-2,.6,.4)},cri:{de:F_("v7")+3},
 maj(f,k,n){this.k.met("JEUDI","10","juin");const q=f-this.cri.de,j=v("v7",2)-this.de,t=back(seg(q,-3,5));this.a.pose({bg:q>-3?[-2.5*t,.3,.35,1.5*t]:[0,0,0,.2],bd:q>-3?[-2.5*t,.3,.35,1.5*t]:[0,0,0,.2],h:[q>-3?0:-.08,q>-3?0:mix(0,.75,io(seg(k,2,9))),0],t:[0,q>-3?0:.3*seg(k,2,9),0],y:.22*cloche(q,-3,7),s:.1*cloche(q,-6,-1),f:q>-3?{y:"g",m:"o",s:"h",pupille:11}:{y:k>j?"g":"n",m:k>j?"O":"p",s:"h",rx:.9}}).en(-.95,0,.15);this.c.maj(f,{h:[0,.3,0]});
  const e=k<j?0:out(seg(k,j,j+6)),u=q>-3?1:0;return u?cam([-.9,2.3,7.2-.03*q],[-.85,2.75,0],40):cam([mix(-1.1,.9,e),mix(2.2,2.3,e),mix(6.2,5.9,e)],[mix(-.95,.95,e),mix(2.35,2.05,e),0],42)},
 texte(c,f,k){const j=v("v7",2)-this.de;X.choc(c,k-j,620,640,2,"#46E08A");X.cri(c,f-this.cri.de,"QUOI ?!",540,330,200,"#46E08A",{rot:-5})}}),
// 11. il y va quand même
plan(D("v8")-3,{o:20,init(g){this.a=P.ALEX();this.k=calendrier();this.c=chatCache(g,8,1.4,-28.6,.7,-1);g.add(this.a.g,this.k)},
 maj(f,k,n){const z=-46+k*.46;this.k.met("LUNDI","7","juin");this.k.position.set(1.6,0,-47+k*.05);this.k.rotation.set(-.9*seg(k,3,14),.2,.3*seg(k,3,14));this.a.pose({...course(f*.55),f:{y:"n",m:"r",s:"c"}}).en(0,0,z);poussiere(f%9,.3,0,z-1,6,.7,"#FFFFFF",floor(f/9));for(let j=0;j<20;j++){const q=k-2,e=out(cl(q/40));if(q>0){const x=-4+8*alea(j)+.6*sin(f/6+j),y=.6+4.4*alea(j*3)-.018*q;cu.met(x,max(.3,y),z-3.4+5*alea(j*7),[.5,.6,.03],j%3?"#FFFFFF":"#F0432E",j+f*.13)}}
  const t=io(seg(k,0,n));return cam([mix(-1.6,1.3,t),1.25+.05*sin(f*.55*2),z+mix(6.6,4.9,t)],[0,2.0,z],44)},
 texte(c,f,k){X.vitesse(c,f,.65)}}),
// 12. il double la mamie
plan(D("v9")-4,{o:22,init(g){this.r=rue3(g);this.a=P.ALEX();g.add(this.a.g);this.c=chatCache(g,-8,1.4,-4,.7,1.1)},cri:{de:F_("v9")+4},
 maj(f,k,n){const j=v("v9",3)-this.de,q=f-this.cri.de,L=k<j-3?k:j-3+(min(k,j+16)-j+3)*.35+max(0,k-j-16),z=-30+L*.44,ax=mix(-7,2.2,io(seg(k,2,j+14)))+1.9*seg(k,j+16,j+40),slow=k>j-3&&k<j+16;
  this.r.maj(L*1,z,1,{mx:1.0,fm:k<j-2?{m:"s",y:"n"}:{m:q>-2?"o":"O",y:"g",s:"h",pupille:12,rx:-.7,cs:"#8E8BA0"}});if(k>j-2)this.r.ma.tete.rotation.set(0,-.55,0);this.r.co.g.position.x=2.6;
  this.a.pose({...course(L*.6),h:slow?[-.05,.5,0]:[-.1,0,0],f:slow?{y:"n",m:"r",rx:.7}:{y:q>0?"f":"n",m:"r",s:q>0?"":"c"}}).en(-1.35,0,z+ax);this.c.position.z=z-3;this.c.maj(f);this.sl=slow;
  const t=io(seg(k,j-8,j+4)),u=io(seg(k,j+16,j+30));return cam([mix(mix(-.6,-.2,t),-.6,u),mix(mix(3.6,2.3,t),2.6,u),z+mix(mix(10.5,9.2,t),13.2,u)],[mix(0,-.15,t),mix(1.7,2.15,t),z+mix(-1,.4,t)],mix(42,40,t))},
 texte(c,f,k){if(!this.sl)X.vitesse(c,f,.6);else X.vignette(c,.45);X.cri(c,f-this.cri.de,"HEIN ?!",620,400,200,"#C77DFF",{rot:6})}}),
// 13. six heures du matin
plan(D("v10")-3,{hr:"aube",init(g){const l=this.l=lieu(4);g.add(l);this.a=P.MAMIE(1);this.b=P.caddie();this.o_=horloge();this.o_.scale.setScalar(.8);this.o_.position.set(1.75,0,-1.7);this.o_.rotation.y=-.2;this.p=P.pigeon();this.p.position.set(-1.75,0,-.5);this.p.scale.setScalar(.95);this.p.rotation.y=.55;l.add(this.a.g,this.b,this.o_,this.p);this.c=chatCache(l,2.75,1.13,-2.05,.6,-.4)},cri:{de:F_("v10")+2},
 maj(f,k,n){const w=2*PI/22,s=.5-.5*cos(k*w),q=f-this.cri.de;this.a.pose({y:-.42*s,jg:[-1.0*s,1.75*s,.22],jd:[-1.0*s,1.75*s,.22],t:[.18*s,0,0],bg:[0,2.95-.12*s,0,.1],bd:[0,2.95-.12*s,0,.1],f:s>.6?{m:"g",y:"b",s:"c",rouge:1}:{m:"r",y:"n",s:"c",cs:"#8E8BA0"}}).en(.05,0,.2);for(const w of[this.a.bg,this.a.bd])w.scale.set(1,1.38,1);this.b.position.set(.05,3.62-.42*s,.15+.12*s);this.b.rotation.z=.05*sin(k*.9);this.b.rotation.y=.15;
  this.p.maj({y:.1*abs(sin(f*.28)),a:s>.5?[0,.2,.2]:[0,1.6,.4],h:[0,.35,0],f:{y:bat(f)?"b":"n",rx:.5}});this.c.maj(f);for(let j=0;j<5;j++){}const e=io(seg(k,0,14));return cam([mix(-1.8,-.4,e)+.05*sin(f/12),mix(2.6,1.9,e),mix(12.4,11.2,e)-.012*k],[mix(.2,.08,e),mix(2.9,2.75,e),0],42)},
 texte(c,f,k){const h=v("v10",6)-this.de-8;X.gouttes(c,f,680,800,.7);X.notif(c,k-(this.N=2),"🏋️ Séance prévue aujourd'hui","Ta séance t'attend.",250,logo,{heure:"06:00",sortie:v("v10",4)-this.de+2});X.cri(c,f-this.cri.de,"ALLEZ HOP !",540,330,165,"#C77DFF",{rot:-6})}}),
// 14. le chat
plan(D("v11")-3,{init(g){const l=this.l=lieu(0);g.add(l);this.c=P.chat();this.c.position.set(-2.55,1.13,-2);l.add(this.c);this.r=P.ALEX();l.add(this.r.g)},
 maj(f,k,n){const j=v("v11",2)-this.de,y=v("v11",7)-this.de-1,e=k<y?en("v11",f):en("v11",f),t=back(seg(k,j-3,j+4));this.c.maj(f,{h:[-.04*t,k<j?mix(-.7,0,seg(k,j-6,j)):.06*sin(f/14),k>y?.09*sin(f/16):.12*sin(f/9)*seg(k,j,j+6)],f:{...(e>.14?{m:"o",a:round4(e),zb:384}:{m:"3"}),y:bat(f)?"b":k>y?"d":"n",peau:"#8C93A6",rx:k<j?-.8:0}});this.r.pose({...course(f*.5)}).en(-9+k*.16,-.25,3.1,PI/2);
  const u=out(seg(k,0,10));return cam([-2.4,mix(2.6,2.4,u),mix(5.6,2.5,u)-.005*k],[-2.52,2.12,-2],40)}}),
// 15. et dans ta ville ?
plan(D("v12")-3,{init(g){const l=this.l=lieu(0);g.add(l);this.c=P.chat();this.c.position.set(-2.55,1.13,-2);l.add(this.c);this.p=[P.LEA(),P.ALEX(),P.MAMIE(1),P.COUREUR(),P.CYCLISTE()];this.p.forEach(p=>l.add(p.g));this.q=P.pigeon();this.b=P.barre();this.b.scale.setScalar(.75);l.add(this.q,this.b);this.e=P.escargot();l.add(this.e)},
 maj(f,k,n){const a=F_("v12")-this.de+2,e=en("v12",f),d=k-a;this.c.maj(f,{h:[k<a?.12*seg(k,0,8):0,.05*sin(f/12),.14*seg(k,2,10)*(k<a?1:0)],f:{...(e>.14?{m:"o",a:round4(e),zb:384}:{m:"3"}),y:k>a+34&&k<a+46?"x":bat(f)?"b":"n",s:k<a?"h":""}});
  const w=(p,x,z,o)=>p.pose(o).en(x,0,z);w(this.p[0],-1.05,.2,{bg:[-2.7+.3*sin(f*.5),.3,0,.2],bd:[0,.4,0,1.2],y:.2*abs(sin(f*.28)),f:{m:"r",y:"f"}});w(this.p[1],.3,.5,{bg:[0,2.6+.2*sin(f*.55),0,0],bd:[0,2.6-.2*sin(f*.55),0,0],...saut(f),f:{m:"r"}});w(this.p[2],1.65,.2,{bg:[-1.6,.2,0,1.9],bd:[-1.6,.2,0,1.9],y:.12*abs(sin(f*.3+1)),f:{m:"r"}});w(this.p[3],2.55,-1.1,{bg:[0,2.5,0,0],bd:[0,.3,0,0],y:.2*abs(sin(f*.25)),f:{m:"r",y:"f"}});w(this.p[4],-1.95,-1.1,{bg:[0,.3,0,0],bd:[0,2.5+.2*sin(f*.5),0,0],f:{m:"r"}});
  this.q.position.set(.55,0,2.0);this.q.maj({ag:[0,2.3,.4],ad:[0,2.3,.4],y:.08*abs(sin(f*.3))});this.b.position.set(.55,2.36+.06*abs(sin(f*.3)),2.1);this.e.position.set(-1.25,0,1.8);this.e.maj(f);
  if(d>0)for(let j=0;j<120;j++){const o=this.l.position,y=8.5-((d*.075+alea(j)*7)%8);if(d>10||y>4)cu.met(o.x-7+9*alea(j*3)+.4*sin(f/7+j),y,o.z-5+10*alea(j*7),[.16,.03,.11],["#FF5A3C","#FFE63A","#2F8BFF","#46E08A","#C77DFF"][j%5],j+f*.15)}
  [...this.p.map(p=>p.g),this.q,this.b,this.e].forEach((o,i)=>{const z=back((d-5-i*1.6)/9),e=o===this.q?.72:o===this.b?.75:o===this.e?.8:1;o.visible=d>5+i*1.6;o.scale.setScalar(max(.01,z*e))});if(k<a)return cam([-2.45,2.35,2.05-.012*k],[-2.52,2.12,-2],40);const t=io(seg(d,0,24));return cam([mix(-2.45,.1,t),mix(2.35,2.9,t),mix(1.6,14.6,t)-.008*d],[mix(-2.52,.1,t),mix(2.12,3.0,t),mix(-2,0,t)],mix(40,42,t))},
 texte(c,f,k){X.fin(c,k-(F_("v12")-this.de+20),logo)}}),
]}
const round4=e=>Math.round(cl(e*1.15)*4)/4;
export async function init(){R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.setSize(W,H,false);R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;S=new T.Scene;S.fog=new T.Fog("#BDE3FA",60,190);C=new T.PerspectiveCamera(42,9/16,.1,420);M=monde();S.add(M);he=new T.HemisphereLight;so=new T.DirectionalLight;so.castShadow=true;so.shadow.mapSize.set(2048,2048);so.shadow.camera.far=130;so.shadow.bias=-.0006;so.shadow.normalBias=.03;so.shadow.radius=2.4;S.add(he,so,so.target);cu=new Cubes(420);S.add(cu.m);
 logo=new Image;logo.src="/calosport-icon-192.png";await logo.decode();cv=document.createElement("canvas");cv.width=W;cv.height=H;g2=cv.getContext("2d");PL=plans();
 PL.forEach((p,i)=>{p.n=(PL[i+1]?.de??TOTAL)-p.de;p.g=new T.Group;p.init(p.g);p.g.visible=false;S.add(p.g)});return TOTAL}
export function dessine(f,sans){let i=PL.length-1;while(i&&f<PL[i].de)i--;const p=PL[i];PL.forEach(q=>q.g.visible=q===p);heure(p.hr||"jour");saison();cu.vide();const k=f-p.de,c=p.maj(f,k,p.n);cu.pret();
 let a=new T.Vector3(...c.p),b=new T.Vector3(...c.t);if(p.l){p.l.updateMatrixWorld(true);a=p.l.localToWorld(a);b=p.l.localToWorld(b)}C.position.copy(a);C.fov=c.f;C.lookAt(b);C.updateProjectionMatrix();
 const s=p.o||13,q=so.shadow.camera;q.left=q.bottom=-s;q.right=q.top=s;q.updateProjectionMatrix();const L=p.hr==="aube"?[-20,17,22]:[-25,25,15],e=p.o===22?new T.Vector3(b.x,0,b.z-2):b;so.target.position.set(e.x,0,e.z);if(p.l&&p.l.rotation.y>0)L[0]*=-1;so.position.set(e.x+L[0],L[1],e.z+L[2]);M.nuages.rotation.y=f*.0006+i*.7;
 R.render(S,C);g2.setTransform(1,0,0,1,0,0);g2.drawImage(R.domElement,0,0);g2.setTransform(W/1080,0,0,W/1080,0,0);X.vignette(g2);if(!sans){p.texte&&p.texte(g2,f,k);X.sousTitre(g2,f,MOTS)}return cv.toDataURL("image/jpeg",.94)}
const MOTS=Object.values(V).flatMap(x=>x.m.map(w=>[w[0],x.d+w[1],x.d+w[2],w[3]]));
export const couverture=()=>{dessine(PL[3].de+m("v3",4)-PL[3].de+26,1);g2.setTransform(W/1080,0,0,W/1080,0,0);g2.save();g2.textAlign="center";g2.lineJoin="round";const l=(t,y,z,c)=>{g2.font=`800 ${z}px Poppins`;g2.lineWidth=z*.3;g2.strokeStyle=X.NUIT;g2.strokeText(t,0,y+z*.06);g2.strokeText(t,0,y);g2.fillStyle=c;g2.fillText(t,0,y)};g2.translate(540,395);g2.rotate(-.045);l("DANS",-20,150,"#FFFFFF");l("MA VILLE…",150,186,X.JAUNE);g2.restore();return cv.toDataURL("image/png")};
export const reperes=()=>({total:TOTAL,plans:PL.map(p=>p.de),cris:PL.map(p=>p.cri?.de??null),voix:Object.fromEntries(Object.entries(V).map(([k,v])=>[k,v.d])),notif:[PL[8].de+m("v6",AP)-D("v6")+4,PL[12].de+2],leve:m("v5",8)-2,jeudi:m("v7",2),double:m("v9",3),recul:m("v3",4),moi:m("v11",2),miaou:F_("v11")-4,ville:F_("v12")+2,saisons:QUEL()});
