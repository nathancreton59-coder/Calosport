// Les jambes d'Alex parlent, le lendemain de la séance, en haut d'un escalier.
import {T,Tas,groupe,cl,mix,seg,io,out,back,cloche,alea,sin,cos,abs,min,max,PI,floor,toile,panneau} from "../outils3d.js";
import {plan,cam,poussiere,cubes} from "../moteur.js";import * as P from "../perso.js";import {bat,visage} from "../perso.js";import * as X from "../textes.js";
const MH=.44,MP=.72,PEAU="#F2B68C",PAL=6.3;                    // hauteur et profondeur d'une marche, hauteur du palier
function jambes(){                                              // Alex, avec deux grandes jambes qui ont un visage chacune (bg = Gauche, à droite de l'image)
 const p=P.ALEX();p.B.remove(p.jg,p.jd);p.tronc.position.y=2;
 const fait=(s,ch)=>{const e=new T.Group;e.position.set(s*.43,2,0);p.B.add(e);e.add(new Tas().box(.82,.95,.86,"#26366E",0,-.33,0,{r:.07}).box(.84,.1,.88,"#F6E64B",0,-.74,0,{r:.03}).mesh());const k=new T.Group;k.position.y=-.72;e.add(k);
  k.add(new Tas().box(.74,1.15,.72,PEAU,0,-.45,0,{r:.09}).box(.79,.2,.77,ch,0,-.93,0,{r:.05}).box(.8,.07,.78,"#FFFFFF",0,-.88,0,{r:.02}).box(.82,.3,1.1,"#E8432E",0,-1.13,.13,{r:.1}).box(.84,.1,1.13,"#FFFFFF",0,-1.24,.13,{r:.04}).mesh());
  const f=panneau(.74,.74,visage({}));f.material.polygonOffset=true;f.material.polygonOffsetFactor=-2;f.position.set(0,-.42,.366);k.add(f);e.k=k;e.f=f;return e};
 p.jg=fait(1,"#2F8BFF");p.jd=fait(-1,"#FF5D8F");
 p.dit=(g,d)=>{p.jg.f.material.map=visage({joues:1,s:"t",cs:"#7A4A2A",gs:20,peau:PEAU,...g});p.jd.f.material.map=visage({joues:1,s:"h",cs:"#4A2C1B",gs:12,peau:PEAU,...d});return p};return p.dit({},{})}
function maisonEsc(){                                           // palier, escalier qui descend vers la caméra, murs, photos
 const t=new Tas,m="#F3D9A4";t.box(7,.5,6,"#B5713C",0,PAL-.25,-2.6,{r:.03}).box(7,16,.3,"#7FC9BC",0,PAL+7.8,-5.5,{r:0}).box(7,.35,.36,"#FFFFFF",0,PAL+.18,-5.4,{r:0});
 for(const s of[-1,1]){t.box(.3,22,26,m,s*3.35,-2,5,{r:0});t.box(.34,.3,5.8,"#FFFFFF",s*3.3,PAL+.15,-2.6,{r:0})}
 for(let i=0;i<14;i++){const y=PAL-MH*(i+1),z=.4+MP*(i+.5);t.box(6.4,MH,MP,i%2?"#C98049":"#BE7540",0,y+MH/2-.22,z,{r:.03}).box(3,.05,MP+.02,"#E5484D",0,y+MH-.2,z,{r:.02}).box(3,MH,.05,"#C93A42",0,y+MH/2-.2,z+MP/2+.01,{r:0})}
 t.box(40,.2,16,"#D9B48A",0,PAL-MH*14-.1,18,{r:0});
 t.box(1.9,3.9,.2,"#FFFFFF",-1.5,PAL+1.95,-5.3).box(1.55,3.6,.24,"#3B6FE0",-1.5,PAL+1.85,-5.28).sph(.1,"#F2C230",-.95,PAL+1.8,-5.1);t.box(1.9,1.9,.16,"#FFFFFF",1.5,PAL+3.1,-5.3).box(1.6,1.6,.18,"#FFC21A",1.5,PAL+3.1,-5.27).sph(.45,"#FF6B3D",1.5,PAL+3.1,-5.2,{s:[1,1,.2]});
 for(let i=0;i<9;i++)t.cyl(.06,.06,1.5,"#FFFFFF",-3.05,PAL+.5-i*.9*MH/MP,.6+i*.9,{n:8});const g=t.mesh(),a=Math.atan(MH/MP),b=new Tas().box(.18,.18,10.5,"#8A5232",0,0,0).mesh();b.rotation.x=a;b.position.set(-3.05,PAL+1.25-4*.9*MH/MP,4.2);return groupe(g,b)}
function gym(g){const t=new Tas;t.box(24,.2,20,"#4B4F6B",0,-.1,0,{r:0}).box(24,12,.3,"#FF8A4C",0,6,-4.5,{r:0}).box(24,.5,.36,"#FFFFFF",0,.25,-4.4,{r:0}).box(8,4.6,.1,"#A9DDF5",0,4.6,-4.3).box(8.3,.25,.2,"#FFFFFF",0,6.95,-4.25).box(8.3,.25,.2,"#FFFFFF",0,2.3,-4.25);for(const x of[-5,5])for(let i=0;i<3;i++)t.box(2.6,.14,.8,"#26305A",x,.8+i*.9,-3.6).cyl(.3,.3,.7,["#2FB35B","#E8432E","#F4C430"][i],x-.6,1.15+i*.9,-3.5,{rz:PI/2}).cyl(.3,.3,.7,["#F4C430","#2F8BFF","#E8432E"][i],x+.5,1.15+i*.9,-3.5,{rz:PI/2});g.add(t.mesh())}
const b8=e=>Math.round(cl(e*1.15)*4)/4,bouche=(e,o={})=>e>.13?{...o,m:"o",a:b8(e)}:o;
export const titre=[["CINQUANTE SQUATS",330,110],["le lendemain…",480,128,X.JAUNE]],fin=["Envoie ça à quelqu'un","qui descend comme ça"],dureeFin=50;
export const vignette=o=>o.D("r3")+8;
export const reperes=o=>({squats:o.m("r3",3),non:o.F("r6"),parti:o.F("r6")+6});
export function plans({V,D,m,F,en,TOTAL}){
 const qui=f=>{for(const k in V)if(f>=V[k].d&&f<V[k].d+V[k].n)return k},SQ=m("r3",2),FS=F("r3")+3,GLISSE=F("r6")+5;
 const base=(p,f,o={})=>{const q=qui(f),e=q?en(q,f):0,D_=q==="r1"||q==="r3"||q==="r6",G_=q==="r2"||q==="r4"||q==="r7";                     // qui parle, qui écoute
  const g={y:bat(f,1)?"b":"d",m:"p",rx:D_?-.9:0,...o.g},d={y:bat(f,2)?"b":"n",m:"p",rx:G_?.9:0,...o.d};return p.dit(G_?bouche(e,g):g,D_?bouche(e,d):d)};
 const debout=(p,f,o={})=>{const tr=.018*sin(f*2.3)*(o.tr??1);return p.pose({bg:[0,.12,0,.15],bd:[0,.12,0,.15],jg:[0,0,.02+tr],jd:[0,0,.02-tr],y:.012*abs(sin(f*1.7)),...o.q}).en(0,PAL,-.15)};
 return[
 plan(0,{h:"salle",lum:[-5,13,20],init(g){this.p=jambes();g.add(maisonEsc(),this.p.g)},maj(f,k){const a=f<D("r2")-2,p=debout(this.p,f);base(p,f,a?{d:{y:f<10?"g":bat(f,2)?"b":"g",pupille:15,rx:f>V.r1.n*.55?0:.9,ry:f>V.r1.n*.55?.6:0,m:"O"},g:{}}:{g:{ry:.5,rx:0},d:{y:"g",pupille:13,ry:.5,rx:.2}});p.jd.rotation.y=f>4&&a?.28*seg(f,0,8)*(1-seg(f,V.r1.n*.5,V.r1.n*.6)):0;
   if(a)return cam([.06*sin(f/11),PAL+1.15,6.4-.02*k],[0,PAL+.95,0],36);const t=io(seg(f,D("r2")-2,D("r2")+12));return cam([mix(.5,0,t),PAL-MH*13+.6,mix(13.5,11.2,t)],[0,mix(PAL-1.6,PAL-.4,t),0],mix(50,44,t))}}),
 plan(D("r3")-2,{h:"salle",lum:[-5,13,20],init(g){this.p=jambes();g.add(maisonEsc(),this.p.g)},maj(f,k){const p=debout(this.p,f,{tr:2});base(p,f,{d:{y:"g",s:"c",pupille:14,rouge:1},g:{}});return cam([-.35,PAL+1,5.3-.02*k],[-.1,PAL+.9,0],36)}}),
 plan(SQ,{h:"salle",lum:[-5,13,20],init(g){gym(g);this.p=jambes();this.b=P.barre();g.add(this.p.g,this.b)},maj(f,k,n){const w=2*PI/14,s=.5-.5*cos(k*w),a=1.15*s,b=1.85*s,y=-(.72*(1-cos(a))+1.28*(1-cos(b-a)));
   this.p.pose({y,jg:[-a,b,.06],jd:[-a,b,.06],t:[.3*s,0,0],h:[-.2*s,0,0],bg:[.2,.75,0,2.3],bd:[.2,.75,0,2.3],f:{m:"g",y:"b",s:"c",rouge:1}}).en(0,0,0);this.b.position.set(0,2+y+1.02,-.25+.25*s);this.b.rotation.z=.03*sin(k*1.9);this.p.dit({y:"x",m:"g",rouge:1},{y:"x",m:"r",rouge:1,s:"c"});if(k%14<7)poussiere(k%14,0,0,.3,6,.7,"#FFFFFF",floor(k/14));return cam([1.5,1.7,8.6-.03*k],[0,2.05,0],42)},
  texte(c,f,k){X.pastille(c,k,String(min(50,48+floor(k/14)))+" squats",330,{fond:"#FFE63A",t:84});X.gouttes(c,f,720,560,.9);X.gouttes(c,f+4,330,600,.8)}}),
 plan(FS,{h:"salle",lum:[-5,13,20],init(g){this.p=jambes();g.add(maisonEsc(),this.p.g)},maj(f,k){const q=D("r5")-3,p=debout(this.p,f);if(f<q-2){base(p,f,{g:{rx:f>m("r4",4)?0:-.9,ry:f>m("r4",4)?-.9:0,s:"t"},d:{y:"d",s:"c",ry:f>m("r4",4)?-.9:0}});const t=io(seg(f,m("r4",4),q-2));return cam([.35,PAL+mix(1,1.6,t),mix(5,7,t)],[.16,PAL+mix(.9,2.1,t),0],mix(36,42,t))}
   const e=en("r5",f);this.p.pose({bg:[-.5,.35,-.2,1.9],bd:[0,.15,0,.2],h:[.2,0,.1+.04*sin(f/5)],t:[.05,0,.03*sin(f/7)],f:bouche(e,{m:"r",y:bat(f)?"b":"n",s:"t",ry:.6})}).en(0,PAL,-.15);base(p,f,{g:{ry:-1,s:"t"},d:{ry:-1,s:"c",y:"d"}});return cam([.3,PAL+3.1,7.4-.015*k],[.05,PAL+2.45,0],42)},
  texte(c,f){if(f>D("r5"))X.gouttes(c,f,690,430,.8)}}),
 plan(D("r6")-3,{h:"salle",lum:[-5,13,20],init(g){this.p=jambes();g.add(maisonEsc(),this.p.g)},maj(f,k){const s=.26*sin(k*.75)*seg(k,2,6),p=debout(this.p,f,{q:{jg:[0,0,.02],jd:[0,0,.02],y:0}});p.jg.k.rotation.y=s;p.jd.k.rotation.y=s;const e=en("r6",f);p.dit(bouche(e,{m:"t",y:"b",s:"c"}),bouche(e,{m:"t",y:"b",s:"c"}));return cam([0,PAL+1,6.1-.03*k],[0,PAL+.95,0],36)},
  texte(c,f,k){const j=m("r6",V.r6.m.length-1)-this.de;X.cri(c,k-j,"NON !",540,420,260,"#FF5A3C")}}),
 // il descend sur les fesses, marche par marche
 plan(GLISSE,{h:"salle",lum:[-5,13,20],o:14,init(g){this.p=jambes();g.add(maisonEsc(),this.p.g)},maj(f,k){const pas=5.2,i=min(9,k/pas),a=floor(i),u=i-a,fini=k>=9*pas,st=fini?9:a+u,y=PAL-MH*st+(fini?0:.32*sin(u*PI))+.0,z=.55+MP*st,e=en("r7",f);
   this.p.pose({y:-2+.3,jg:[-1.35,fini?.5:.25+.2*sin(f*1.1),.12],jd:[-1.35,fini?.5:.25-.2*sin(f*1.1),.12],t:[fini?-.05:-.25+.1*sin(k*1.2),0,fini?0:.06*sin(k*1.3)],h:[fini?.1:0,fini&&e>.13?.09*sin(f/3):0,0],bg:fini?[-.3,.25,0,.6]:[0,2.5+.3*sin(f*1.3),0,.3],bd:fini?[-.3,.25,0,.6]:[0,2.5-.3*sin(f*1.3),0,.3],s:fini?0:.1*cloche(u,-.01,.35),f:fini?{m:"p",y:bat(f)?"b":"d",s:"t"}:{m:"g",y:"x"}}).en(0,y-.1,z);
   base(this.p,f,{g:fini?{y:"f",m:"s",s:""}:{y:"f",m:"r",s:"h"},d:fini?{y:"f",m:"s",s:""}:{y:"f",m:"r",s:"h"}});if(!fini&&u<.5&&a>0)poussiere(u*pas*2,0,PAL-MH*a-.1,z,8,.9,"#FFFFFF",a);
   const t=io(seg(k,0,9*pas)),s=!fini&&u<.3?.07:0;return cam([mix(1.2,.7,t),PAL-MH*st+mix(1.9,1.5,t)+s*sin(k*4),z+mix(7.6,8,t)],[0,PAL-MH*st+mix(1.25,1.75,t),z],42)},
  texte(c,f,k){const pas=5.2,a=floor(k/pas);if(k<9*pas)X.cri(c,k%pas+1,["BOUM","AÏE","BOUM","OUILLE","BOUM","AÏE","BOUM","OUILLE","BOUM"][a],[300,760,330,740,310,750,330,720,540][a],[420,480][a%2],120,a%2?"#FFE63A":"#FF8A4C",{echo:0,d:4,rot:a%2?7:-7})}}),
 ]}
