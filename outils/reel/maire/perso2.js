// Nouvelle troupe : corps large, petite tête ronde, matière brillante, visages simples. Même squelette (pose, en) que ville3d/perso.js.
import {T,Tas,toile,panneau,cl,PI,abs,sin,cos} from "../ville3d/outils3d.js";
export const BRI=new T.MeshPhongMaterial({vertexColors:true,specular:"#6a6a78",shininess:42});
const N="#1A1018",V=new Map;
export function visage(o){const k=JSON.stringify(o);if(V.has(k))return V.get(k);
 const t=toile(512,512,c=>{c.lineCap=c.lineJoin="round";const X=[168,344],y=o.y||"n",Y=226,rx=(o.rx||0)*13,ry=(o.ry||0)*11;
  X.forEach((x,i)=>{const s=i?-1:1;c.fillStyle=N;c.strokeStyle=N;c.lineWidth=17;
   if(y==="n"){c.beginPath();c.ellipse(x+rx,Y+ry,21,31,0,0,7);c.fill();c.fillStyle="#fff";c.beginPath();c.arc(x+rx-6,Y+ry-12,7,0,7);c.fill()}
   if(y==="g"){c.fillStyle="#fff";c.lineWidth=9;c.beginPath();c.ellipse(x,Y,42,50,0,0,7);c.fill();c.stroke();c.fillStyle=N;c.beginPath();c.arc(x+rx,Y+ry,13,0,7);c.fill()}
   if(y==="d"){c.beginPath();c.arc(x+rx,Y+12,22,0,PI);c.fill();c.beginPath();c.moveTo(x-36,Y+8);c.lineTo(x+36,Y+8);c.stroke()}
   if(y==="b"){c.beginPath();c.moveTo(x-30,Y+6);c.lineTo(x+30,Y+6);c.stroke()}
   if(y==="x"){c.beginPath();c.moveTo(x-s*34,Y-26);c.lineTo(x+s*24,Y+2);c.lineTo(x-s*34,Y+26);c.stroke()}
   if(o.s){const h={n:-70,c:-54,h:-92,t:-74}[o.s],q={n:0,c:22,h:-4,t:-20}[o.s];c.strokeStyle=o.cs||N;c.lineWidth=o.gs||18;c.beginPath();c.moveTo(x-s*46,Y+h-q);c.lineTo(x+s*40,Y+h+q);c.stroke()}});
  const x=256,z=o.zb||350,m=o.m||"s",a=o.a??1;c.strokeStyle=N;c.lineWidth=13;
  if(m==="s"){c.beginPath();c.arc(x,z-52,58,PI*.2,PI*.8);c.stroke()}
  if(m==="p"){c.beginPath();c.moveTo(x-38,z);c.lineTo(x+38,z);c.stroke()}
  if(m==="t"){c.beginPath();c.arc(x,z+44,50,PI*1.22,PI*1.78);c.stroke()}
  if(m==="o"||m==="O"){const w=m==="O"?26:62,h=m==="O"?30:66*a+10;c.fillStyle="#5E0F18";c.beginPath();c.ellipse(x,z,w,h,0,0,7);c.fill();c.save();c.clip();if(m==="o"){c.fillStyle="#fff";c.fillRect(x-w,z-h,w*2,h*.42);c.fillStyle="#F0525F";c.beginPath();c.ellipse(x,z+h*.75,w*.75,h*.5,0,0,7);c.fill()}c.restore();c.stroke()}
  if(m==="g"){c.fillStyle="#fff";c.beginPath();c.roundRect(x-60,z-24,120,48,14);c.fill();c.stroke();c.lineWidth=6;c.beginPath();for(const d of[-30,0,30]){c.moveTo(x+d,z-22);c.lineTo(x+d,z+22)}c.stroke()}
  if(m==="r"){c.fillStyle="#fff";c.beginPath();c.moveTo(x-64,z-26);c.lineTo(x+64,z-26);c.bezierCurveTo(x+58,z+50,x-58,z+50,x-64,z-26);c.fill();c.stroke()}
 });V.set(k,t);return t}
export class Perso2{constructor(o){this.o=o;const p=o.peau,M=t=>t.mesh({mat:BRI}),g=this.g=new T.Group,B=this.B=new T.Group;g.add(B);const hj=.98;
  const c=new Tas;c.box(1.3,1.24,.68,o.haut,0,.62,0,{r:.12}).box(1.22,.26,.64,o.bas,0,.06,0,{r:.1});o.corps&&o.corps(c);this.tronc=new T.Group;this.tronc.position.y=hj;this.tronc.add(M(c));B.add(this.tronc);
  this.tete=new T.Group;this.tete.position.y=1.2;this.tronc.add(this.tete);const t=new Tas;t.cyl(.24,.27,.2,p,0,.03,0).box(1.06,1.02,1,p,0,.58,0,{r:.3}).box(.14,.2,.14,p,0,.52,.52,{r:.06});for(const s of[-1,1])t.sph(.13,p,s*.53,.55,0,{n:12,s:[.6,1,1]});o.tete&&o.tete(t);this.tete.add(M(t));
  this.face=panneau(.92,.92,visage({}));Object.assign(this.face.material,{polygonOffset:true,polygonOffsetFactor:-2});this.face.position.set(0,.58,.507);this.tete.add(this.face);
  const bras=s=>{const e=new T.Group;e.position.set(s*.88,1.08,0);this.tronc.add(e);const a=new Tas;a.box(.48,.74,.52,o.haut,0,-.24,0,{r:.14});o.epaule&&o.epaule(a,s);e.add(M(a));const k=new T.Group;k.position.y=-.56;e.add(k);const b=new Tas;b.box(.43,.64,.47,o.court?p:o.haut,0,-.18,0,{r:.12}).box(.42,.34,.46,o.gant||p,0,-.5,0,{r:.13});if(o.raie)b.box(.06,.5,.2,o.raie,s*.21,-.16,0,{r:.02});k.add(M(b));e.k=k;return e};this.bg=bras(1);this.bd=bras(-1);
  const jambe=s=>{const e=new T.Group;e.position.set(s*.32,hj,0);B.add(e);const a=new Tas;a.box(.58,.66,.6,o.bas,0,-.24,0,{r:.13});if(o.raie)a.box(.06,.6,.2,o.raie,s*.28,-.24,0,{r:.02});e.add(M(a));const k=new T.Group;k.position.y=-.5;e.add(k);const b=new Tas;b.box(.52,.5,.55,o.bas,0,-.13,0,{r:.1}).box(.56,.25,.8,o.pied||"#22242F",0,-.35,.1,{r:.1}).box(.58,.08,.84,o.semelle||"#FFFFFF",0,-.45,.1,{r:.03});if(o.raie)b.box(.06,.4,.2,o.raie,s*.25,-.1,0,{r:.02});k.add(M(b));e.k=k;return e};this.jg=jambe(1);this.jd=jambe(-1)}
 pose(q){const d=(e,a,s)=>{a=a||[];e.rotation.set(a[0]||0,s*(a[2]||0),s*(.06+(a[1]||0)));e.k.rotation.x=-(a[3]||0)};d(this.bg,q.bg,1);d(this.bd,q.bd,-1);const j=(e,a,s)=>{a=a||[];e.rotation.set(a[0]||0,0,s*(a[2]||0));e.k.rotation.x=a[1]||0};j(this.jg,q.jg,1);j(this.jd,q.jd,-1);
  this.tronc.rotation.set(...(q.t||[0,0,0]));this.tete.rotation.set(q.h?.[0]||0,q.h?.[1]||0,q.h?.[2]||0,"YXZ");this.B.position.y=q.y||0;this.B.rotation.set(...(q.r||[0,0,0]));this.face.material.map=visage({...this.o.trait,...q.f});return this}
 en(x,y,z,ry=0,s=1){this.g.position.set(x,y,z);this.g.rotation.y=ry;this.g.scale.setScalar(s);return this}}
const OR="#F7B90F";
// le maire : survêtement turquoise, grosse barbe rousse, couronne de lauriers dorée, écharpe
export const MAIRE=()=>new Perso2({peau:"#F3B58C",haut:"#08A8A6",bas:"#08A8A6",raie:OR,pied:OR,trait:{s:"c",cs:"#9C3B0C",gs:26,zb:378},
 corps:c=>{["#1F4FD8","#FFFFFF","#E5192E"].forEach((k,i)=>c.box(.17,1.62,.05,k,-.17+i*.17,.64,.345,{rz:-.78,r:.01}));c.box(.5,.16,.1,"#067F7E",0,1.2,.3,{r:.04}).cyl(.19,.19,.07,OR,.3,.34,.39,{rx:PI/2,n:22})},
 tete:t=>{const r="#D8571A";t.box(1.14,.4,.96,r,0,1.0,-.1,{r:.16}).box(1.12,.8,.4,r,0,.7,-.4,{r:.14});
  for(const s of[-1,1])t.box(.16,.72,.42,r,s*.54,.4,.18,{r:.07}).box(.22,.5,.3,r,s*.42,.06,.4,{r:.1}).box(.3,.1,.12,r,s*.16,.5,.56,{r:.05,rz:-s*.22});t.box(.72,.34,.34,r,0,-.1,.44,{r:.13}).box(.42,.36,.28,"#C24A12",0,-.36,.46,{r:.12});
  for(const s of[-1,1])for(let i=0;i<7;i++){const a=.35+i*.36;t.sph(.17,i%2?OR:"#FFD23F",s*sin(a)*.62,1.04+.05*(i%2),cos(a)*.58,{n:10,s:[.5,1.25,.75],rz:-s*.5})}}});
// les gardes : képi, chemise bleu ciel, sifflet, serviette autour du cou
export const GARDE=i=>new Perso2({peau:["#F2BE98","#7A4A33","#D89E75","#54331F"][i%4],haut:"#8CCBFF",bas:"#18286B",court:1,pied:"#10131F",semelle:"#10131F",trait:{s:"n",cs:["#3A2417","#120C10"][i%2],m:"p",gs:20},
 corps:c=>{c.box(1.32,.16,.7,"#10131F",0,.2,0,{r:.04}).box(.24,.18,.06,OR,0,.2,.36,{r:.03});for(const s of[-1,1])c.box(.24,.85,.1,"#FFFFFF",s*.36,.8,.36,{r:.05});c.box(1,.2,.3,"#FFFFFF",0,1.2,-.1,{r:.08}).box(.2,.13,.14,OR,0,.72,.4,{r:.05})},
 tete:t=>{t.box(1.1,.5,.9,["#3A2417","#120C10"][i%2],0,.8,-.12,{r:.16}).cyl(.56,.6,.46,"#18286B",0,1.2,-.02,{n:30}).cyl(.61,.61,.12,OR,0,1.03,-.02,{n:30}).cyl(.5,.5,.05,"#10131F",0,1.0,.3,{n:30}).sph(.1,OR,0,1.22,.57,{n:10});if(i%2)t.box(.5,.13,.12,"#120C10",0,.36,.53,{r:.05})}});
const PO=["#F2BE98","#8A5638","#FAD3B2","#5B3823","#DDA27A"],HA=["#F0307E","#F4F4F4","#FF7A12","#7B3FE4","#14A44D","#FFD400","#E5192E","#2C7BFF"],CH=["#2B1A12","#E2A83A","#0F0B10","#8E3E1A","#B9BBC6"];
export const VOISIN=i=>new Perso2({peau:PO[i%5],haut:HA[i%8],bas:["#22305E","#3B3B48","#6E4322","#1E6E63"][i%4],court:i%2,pied:["#FFFFFF","#22242F","#E5192E"][i%3],trait:{s:"n",cs:CH[i%5],gs:15},
 tete:t=>{const c=CH[i%5],q=i%5;if(q===4)t.box(1.12,.3,.5,c,0,.66,-.34,{r:.12});else t.box(1.14,.36,1.02,c,0,1.02,-.04,{r:.15}).box(1.12,q===1?1.3:.7,.36,c,0,q===1?.45:.7,-.42,{r:.14});if(q===2)t.sph(.72,c,0,.98,-.14,{n:16});if(q===3)t.box(.5,.3,.9,c,.25,1.2,.06,{r:.12,rz:-.2});if(i%7===6)t.box(1.2,.24,1.1,"#E5192E",0,1.1,0,{r:.1}).box(.8,.08,.5,"#E5192E",0,1.02,.7,{r:.04})}});
