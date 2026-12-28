// Dessin animé « résolutions » : outils de dessin (SVG), personnage articulé, chat, baskets. Tout est dessiné ici, aucune image extérieure.
let PEAU="#F2BE96",PEAU2="#DD9A70",PEAU3="#C97F58",CHEV="#3B2721",CHEV2="#5E4034",QUI="alex";
const avec=(q,fn)=>{if(q!=="lea")return fn();const g=[PEAU,PEAU2,PEAU3,CHEV,CHEV2,QUI];[PEAU,PEAU2,PEAU3,CHEV,CHEV2,QUI]=["#CE9166","#AD6F49","#935A38","#2B2029","#574152","lea"];const h=fn();[PEAU,PEAU2,PEAU3,CHEV,CHEV2,QUI]=g;return h};
const ENC="#20291F",CREME="#EFE9DC",OR="#E9C46A",ROUGE="#D9532F",VERT="#234A32";
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,out=t=>1-(1-cl(t))**3,io=t=>{t=cl(t);return t*t*(3-2*t)},inn=t=>cl(t)**3;
const back=t=>{t=cl(t)-1;return 1+2.7*t**3+1.7*t*t}, seg=(f,a,b)=>cl((f-a)/(b-a)), R=Math.PI/180, sin=Math.sin, cos=Math.cos;
const ressort=(f,f0,amp,per=9,am=.13)=>f<f0?0:amp*Math.exp(-am*(f-f0))*sin((f-f0)/per*2*Math.PI);       // oscillation amortie après un choc
const rnd=i=>{const x=sin(i*127.1+11.7)*43758.5453;return x-Math.floor(x)};
const bruit=(t,s=0)=>{const i=Math.floor(t),k=io(t-i);return mix(rnd(i+s*57),rnd(i+1+s*57),k)*2-1};      // petit mouvement au hasard, continu
let ID=0;
const n1=x=>(+x).toFixed(1);
const L=(pts,c,w,x="")=>`<path d="M${pts.map(p=>n1(p[0])+" "+n1(p[1])).join("L")}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const P=(d,f,x="")=>`<path d="${d}" fill="${f}" ${x}/>`, C=(x,y,r,f,a="")=>`<circle cx="${n1(x)}" cy="${n1(y)}" r="${n1(r)}" fill="${f}" ${a}/>`, El=(x,y,a,b,f,z="")=>`<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="${n1(a)}" ry="${n1(b)}" fill="${f}" ${z}/>`;
const Re=(x,y,w,h,f,r=0,a="")=>`<rect x="${n1(x)}" y="${n1(y)}" width="${n1(Math.max(0,w))}" height="${n1(Math.max(0,h))}" fill="${f}" rx="${r}" ${a}/>`, G=(t,h,x="")=>`<g transform="${t}" ${x}>${h}</g>`, St=(d,c,w,x="")=>P(d,"none",`stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}`);
const T=(x,y,s,txt,f=ENC,a="")=>`<text x="${x}" y="${y}" font-size="${s}" fill="${f}" font-family="Fraunces" font-weight="800" ${a}>${txt}</text>`;
const clip=(d,h)=>{const id="k"+ID++;return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${h}</g>`};
// Volume : la forme dans l'ombre, puis la même décalée vers la lumière ; dedans = ce qu'on dessine par-dessus, sans déborder
const volume=(d,clair,sombre,dx=-10,dy=-8,dedans="")=>P(d,sombre)+clip(d,G(`translate(${dx} ${dy})`,P(d,clair))+dedans);
const teinte=(c,k)=>"#"+[1,3,5].map(i=>Math.round(cl(parseInt(c.slice(i,i+2),16)*k,0,255)).toString(16).padStart(2,"0")).join("");
// Voix : bouche de la réplique n commencée à l'image d ; renvoie {o,w,on}
const parle=(n,f,d)=>{const b=BOUCHES[n],i=f-d;return i<0||i>=b.length?{o:0,w:.5,on:0}:{o:b[i][0],w:b[i][1],on:1}};
const TEMPS=(()=>{const x=new XMLHttpRequest;x.open("GET","temps.json",false);x.send();return JSON.parse(x.responseText)})(), DV=n=>TEMPS.voix[n][1], LV=n=>BOUCHES[n].length;
function ik(a,b,l1,l2,dir){b=[b[0],b[1]];let dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1;const m=(l1+l2)*.995;if(d>m){b=[a[0]+dx/d*m,a[1]+dy/d*m];dx=b[0]-a[0];dy=b[1]-a[1];d=m}
 const lache=1-d/(l1+l2);if(lache<.12){const k2=(d/(1-lache*lache/.12*.7))/(l1+l2);l1*=k2;l2*=k2}
 const k=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-k*k));return [[a[0]+dx/d*k-dy/d*h*dir,a[1]+dy/d*k+dx/d*h*dir],b]}
// Membre : deux os droits, jointure courte et arrondie (coude, genou)
function courbe(a,q,z){const m=(u,v,t)=>[mix(u[0],v[0],t),mix(u[1],v[1],t)],e=m(a,q,.74),g=m(q,z,.26),r=[];for(let i=0;i<6;i++)r.push(m(a,e,i/6));for(let i=0;i<=4;i++){const t=i/4,u=1-t;r.push([u*u*e[0]+2*u*t*q[0]+t*t*g[0],u*u*e[1]+2*u*t*q[1]+t*t*g[1]])}for(let i=1;i<=6;i++)r.push(m(g,z,i/6));return r}
// Os orientés : angle a depuis la verticale (vers l'avant = +), pli p de la jointure
const os=(b,a,p,l1,l2)=>{const q=[b[0]+l1*sin(a*R),b[1]+l1*cos(a*R)],c=(a+p)*R;return [q,[q[0]+l2*sin(c),q[1]+l2*cos(c)]]};
function ruban(p,t0,t1,larg,plat=0){const n=p.length-1,A=[],B=[];const m=Math.max(3,Math.round((t1-t0)*n));for(let i=0;i<=m;i++){const t=mix(t0,t1,i/m)*n,k=Math.min(n-1,Math.floor(t)),u=t-k,x=mix(p[k][0],p[k+1][0],u),y=mix(p[k][1],p[k+1][1],u);
  const a=p[Math.max(0,k-1)],b=p[Math.min(n,k+2)],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1,w=larg(i/m)/2,nx=-(b[1]-a[1])/l*w,ny=(b[0]-a[0])/l*w;A.push([x+nx,y+ny]);B.unshift([x-nx,y-ny])}
 const w0=larg(0)/2,w1=larg(1)/2,f=q=>n1(q[0])+" "+n1(q[1]);return `M${f(A[0])}L${A.slice(1).map(f).join("L")}${plat?"L":`A${n1(w1)} ${n1(w1)} 0 0 0 `}${f(B[0])}L${B.slice(1).map(f).join("L")}${plat>1?"":`A${n1(w0)} ${n1(w0)} 0 0 0 ${f(A[0])}`}Z`}
const bout=(p,k=3)=>{const a=p[p.length-1-k],b=p[p.length-1];return Math.atan2(b[1]-a[1],b[0]-a[0])/R};
// Œil. o ouverture, gx gy regard, j paupière du bas (sourire des yeux)
function oeil(x,y,rx,ry,o,gx,gy,{j=0,peau=PEAU,peau2=PEAU2,iris="#6E4526",trait="#2B1A15",pup=1,brille=0,fente=0}={}){
 if(o<.07){return j>.45?St(`M${x-rx*.95} ${y+ry*.32}Q${x} ${y-ry*.72} ${x+rx*.95} ${y+ry*.32}`,trait,8):St(`M${x-rx} ${y+ry*.08}Q${x} ${y+ry*.68} ${x+rx} ${y+ry*.08}`,trait,8)}
 const id="o"+ID++,ye=mix(ry*.15,-ry*.42,o),ya=mix(ry*.42,-ry,o),yc=2*ya-ye,ir=rx*.66*(pup>1?1.12:1),X=x+gx*rx*.46,Y=y+gy*ry*.46;
 let h=`<clipPath id="${id}"><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/></clipPath>`+El(x,y,rx,ry,"#FFFDF7")+`<g clip-path="url(#${id})">`+El(X,Y,ir,ir*1.06,teinte(iris,.62))+El(X,Y+ir*.12,ir*.86,ir*.86,iris)+(fente?El(X,Y,ir*.3*pup,ir*.82,"#161A16"):C(X,Y,ir*.56*pup,"#17120F"))
  +C(X-ir*.32,Y-ir*.38,ir*(.27+.1*brille),"#fff")+C(X+ir*.34,Y+ir*.36,ir*(.12+.1*brille),"#fff",'opacity=".85"')+P(`M${x-rx*1.4} ${y-ry*1.6}H${x+rx*1.4}V${y+ye+9}Q${x} ${y+yc+15} ${x-rx*1.4} ${y+ye+9}Z`,"#7A6A86",'opacity=".28"')
  +P(`M${x-rx*1.5} ${y-ry*1.8}H${x+rx*1.5}V${y+ye}L${x+rx} ${y+ye}Q${x} ${y+yc} ${x-rx} ${y+ye}L${x-rx*1.5} ${y+ye}Z`,peau)+(j>0?P(`M${x-rx*1.5} ${y+ry*1.8}H${x+rx*1.5}V${y+ry*.75}Q${x} ${y+ry*(1.2-j*1.5)} ${x-rx*1.5} ${y+ry*.75}Z`,peau):"")+"</g>";
 if(j>.12)h+=St(`M${x-rx*.8} ${y+ry*(.86-j*.22)}Q${x} ${y+ry*(1.12-j*.9)} ${x+rx*.8} ${y+ry*(.86-j*.22)}`,peau2,4,'opacity=".8"');
 return h+St(`M${x-rx*.97} ${y+ye+1}Q${x} ${y+yc} ${x+rx*.97} ${y+ye+1}`,trait,6.5)+(o<.85&&o>.1?St(`M${x-rx*.8} ${y-ry*.72}Q${x} ${y-ry*1.12} ${x+rx*.8} ${y-ry*.72}`,peau2,4,'opacity=".7"'):"")}
// Bouche continue : o ouverture, w largeur, s sourire (-1 à 1), d dents serrées
function bouche(x,y,{o=0,w=.5,s=0,serre=0,biais=0}={}){const W=mix(17,43,w),c=-s*13,H=o*43;
 if(serre)return G(`translate(${x} ${y})`,P(`M${-W} ${-9+c}Q0 ${-15-c*.3} ${W} ${-9+c}Q${W+7} 6 ${W-3} 17Q0 ${23-c*.4} ${-W+3} 17Q${-W-7} 6 ${-W} ${-9+c}Z`,"#fff",`stroke="#5B2018" stroke-width="7" stroke-linejoin="round"`)+St(`M${-W+4} 4Q0 6 ${W-4} 4`,"#B9A79A",3.5)+[-.5,0,.5].map(k=>L([[k*W,-10],[k*W,17]],"#B9A79A",3)).join(""));
 if(o<.09){const by=biais*9;return G(`translate(${x} ${y})`,St(`M${-W} ${c+by}Q0 ${s*19} ${W} ${c-by}`,"#5B2018",8)+(s>.3?St(`M${-W-7} ${c+by+3}Q${-W-3} ${c+by-5} ${-W+3} ${c+by-6}`,PEAU3,5)+St(`M${W+7} ${c-by+3}Q${W+3} ${c-by-5} ${W-3} ${c-by-6}`,PEAU3,5):"")+St(`M-12 ${s*13+17}Q0 ${s*13+21} 12 ${s*13+17}`,PEAU3,4,'opacity=".55"'))}
 const d=`M${-W} ${c}Q${-W*.5} ${-7-(1-s)*3} 0 ${-5}Q${W*.5} ${-7-(1-s)*3} ${W} ${c}Q${W*1.02} ${H*.85+6} 0 ${H+8}Q${-W*1.02} ${H*.85+6} ${-W} ${c}Z`;
 return G(`translate(${x} ${y})`,P(d,"#6B1F1A")+clip(d,(w>.28?P(`M${-W} ${c-14}H${W}V${c+2}Q0 ${9+o*5} ${-W} ${c+2}Z`,"#fff"):"")+El(0,H+13,W*.72,H*.42+5,"#E8766A")+El(0,H+9,W*.3,H*.2,"#F29A8C",'opacity=".6"'))+St(d,"#5B2018",4))}
// Tête. lx tourne à gauche/droite, ly haut/bas ; vent = mèches ; b1 b2 sourcils (haut), bi inclinaison
function tete(e={}){const {o=1,o2,gx=0,gy=0,j=0,b=0,b1,b2,bi=0,m={},lx=0,ly=0,coiffe="",joue=.4,cy=0,cr=0,miettes=0,vent=0,pans=0,gonfle=0,mouille=0,ouille=0}=e,d=lx*40,v=ly*14,pr=1-Math.abs(lx)*.16;let h="";
 const oreille=(k)=>{const vis=1-cl(k*lx*1.5-.35),x=k*(110-Math.max(0,-k*lx)*26);return vis<.05?"":G(`translate(${x} ${14-v*.5}) scale(${vis*k} 1)`,volume("M-10-30C16-46 34-26 28 0C24 24 8 38-10 28Z",PEAU,PEAU2,-5,-4)+St("M2-14C16-16 16 4 6 12",PEAU3,5))};
 if(coiffe==="bandeau")h+=G(`translate(${-104*(lx>=0?1:-1)} -48) scale(${lx>=0?1:-1} 1) rotate(${pans})`,P("M8-10C-40-26-70-10-104-24L-98 4C-66 14-34 6 8 12Z","#B8411F")+P("M8 0C-30 6-52 30-86 30L-74 54C-44 48-16 30 10 16Z",ROUGE));
const L_=QUI==="lea",boucles=(q,r,c)=>q.map(([x,y],i)=>C(x+vent*.35*(1-(y+170)/260),y,r+(i%3)*5,c)).join("");
 if(L_)h+=G(`rotate(${vent} 0 -120)`,boucles([[-8,-206],[-52,-196],[44,-200],[-28,-240],[22,-244],[62,-226],[-66,-228]],34,teinte(CHEV,.8))+boucles([[-16,-214],[-56,-208],[34,-208],[-34,-246],[14,-250],[54,-232]],25,CHEV)+St("M-50-250Q-20-276 14-268M20-226Q40-240 56-232",CHEV2,8))+boucles([[-112,-60],[-122,-14],[-116,32],[112,-60],[122,-14],[116,32],[-100,66],[100,66],[-96,-104],[96,-104]],27,teinte(CHEV,.8));
 h+=P("M-116 2C-136-92-108-168-18-172C74-178 134-120 116 2L98 26L-98 26Z",teinte(CHEV,.82));
 h+=oreille(-1)+oreille(1);if(L_)h+=[-1,1].map(k=>1-cl(k*lx*1.5-.35)<.2?"":C(k*118,56,11,"none",`stroke="${OR}" stroke-width="6"`)).join("");
 const g=gonfle*16,mo=(m.o||0)*11,F=`M-106-34C-108-100-62-130 0-130C62-130 108-100 106-34C107 6 ${103+g} 40 ${86+g+d*.1} 72C${66+d*.3} 106 ${34+d*.4} ${124+mo} ${d*.45} ${124+mo}C${-34+d*.4} ${124+mo} ${-66+d*.3} 106 ${-86-g+d*.1} 72C${-103-g} 40-107 6-106-34Z`;
 h+=volume(F,PEAU,PEAU2,-13,-9,El(d*.8,-104,130,44,PEAU2,'opacity=".55"')+El(-60*pr+d,46-v,27,17,"#E8705A",`opacity="${joue}"`)+El(60*pr+d,46-v,27,17,"#E8705A",`opacity="${joue}"`)+St(`M${-68*pr+d} ${42-v}l-7 11M${-56*pr+d} ${42-v}l-7 11M${64*pr+d} ${42-v}l-7 11M${76*pr+d} ${42-v}l-7 11`,"#D9604A",4,`opacity="${joue*.9}"`));
 const E1=-43*pr+d,E2=43*pr+d,k1=1-Math.max(0,-lx)*.14,k2=1-Math.max(0,lx)*.14,ey=2-v;
 h+=oeil(E1,ey,23*k1,29,o,gx,gy,{j,...(e.yeux||{})})+oeil(E2,ey,23*k2,29,o2??o,gx,gy,{j,...(e.yeux||{})});
if(L_)h+=(o>.3?St(`M${E1-21} ${ey-15}l-14-8M${E1-15} ${ey-23}l-10-12M${E2+21} ${ey-15}l14-8M${E2+15} ${ey-23}l10-12`,"#2B1A15",5.5):"")+[[-72,34],[-60,42],[-50,33],[50,33],[60,42],[72,34]].map(p=>C(p[0]+d,p[1]-v,3.4,PEAU3,'opacity=".8"')).join("");
 const sour=(x,k,r,q)=>G(`translate(${x} ${-46-v-r*17}) scale(${k} 1) rotate(${-q*17})`,P("M-30 6C-32-6-22-13-8-13C10-14 26-8 36 6C24 1 8-1-6 1C-16 2-24 5-30 6Z",CHEV));
 h+=sour(E1,-1,b1??b,-bi)+sour(E2,1,b2??b,-bi);
 h+=G(`translate(${d*1.32} ${24-v*1.4})`,P(`M${-6-lx*4}-12C${4+lx*14}-6 ${17+lx*12} 10 ${10+lx*8} 18C2 26-14 24-16 14C-16 8-12 4-6-12Z`,PEAU2)+El(-2+lx*6,8,8,7,PEAU,'opacity=".9"')+C(-4+lx*8,4,3.4,"#fff",'opacity=".55"'));
 h+=bouche(d*1.08,68-v*1.1,m);
 if(miettes)h+=[[-34,92],[12,104],[42,88],[-50,74],[26,96]].map((p,i)=>G(`translate(${p[0]+d} ${p[1]}) rotate(${i*40})`,Re(-5,-3,10,7,i%2?"#C98B3C":"#E0AC5C",2))).join("");
 // cheveux de devant, mèches qui suivent le mouvement
 if(!L_)h+=G(`rotate(${vent} 0 -160)`,volume("M-34-160C-44-196-20-222 14-222C2-206 4-196 10-186C22-210 48-216 70-204C52-198 46-184 48-160Z",CHEV,teinte(CHEV,.78),-4,-4)+St("M-16-176C-16-194-6-206 4-212",CHEV2,6));
 if(L_)h+=clip("M-160-240H160V40H-160Z",volume("M-110-26C-116-52-104-74-84-80C-60-70-52-92-26-84C-6-76 6-98 34-90C62-96 84-78 92-62C104-56 108-40 110-26C130-72 126-124 92-150C66-172 28-182-10-176C-64-172-108-150-118-108C-124-80-120-52-110-26Z",CHEV,teinte(CHEV,.78),-6,-8)+boucles([[-88,-96],[-56,-100],[-22,-106],[14,-108],[48,-104],[80,-88]],20,CHEV)+St("M-78-138C-50-158-10-164 26-156M-66-112q12-12 24-2M6-118q14-10 24 2",CHEV2,8));
 else h+=clip("M-160-240H160V40H-160Z",volume("M-110-26C-118-58-112-82-90-98C-62-84-40-104-14-92C16-80 42-100 66-92C88-86 104-66 110-26C130-72 126-124 92-150C66-172 28-182-10-176C-64-172-108-150-118-108C-124-80-120-52-110-26Z",CHEV,teinte(CHEV,.78),-6,-8)+St("M-78-138C-50-158-10-164 26-156",CHEV2,9)+St("M52-146C70-138 84-124 92-108",CHEV2,7));
 if(mouille)h+=[-80,-30,40,86].map((x,i)=>P("M0-14C10 0 10 12 0 12C-10 12-10 0 0-14Z","#A8D8EE",`transform="translate(${x} ${-110+((e.f||0)*5+i*37)%150})" opacity=".9"`)).join("");
 if(coiffe==="fete")h+=G(`translate(24 -158) rotate(${13+vent*.8})`,volume("M-54 0L4-156L54 0Q0 22-54 0Z",ROUGE,"#A83C1E",-10,0,P("M-60-40L30-96L42-60L-60 4Z",OR)+P("M-20-100L24-136L30-112L-24-80Z","#7CCB88"))+St("M-54 0Q0 22 54 0","#8E3015",6)+G(`translate(4 -158)`,[0,60,120,180,240,300].map(a=>L([[0,0],[cos(a*R)*24,sin(a*R)*24]],CREME,13)).join("")));
 if(coiffe==="bandeau")h+=volume("M-114-52Q0-112 114-52L116-10Q0-74-116-10Z",ROUGE,"#A83C1E",-6,-10,St("M-120-22Q0-84 120-22",CREME,9)+St("M-120-38Q0-100 120-38","#EE7A55",4));
 if(coiffe==="couronne")h+=G(`translate(0 ${cy}) rotate(${cr} 0 -110)`,volume("M-108-82L-126-186L-72-140L-42-212L0-146L42-212L72-140L126-186L108-82Q0-48-108-82Z","#F0CB6E","#C9962F",-9,-4,P("M-126-104Q0-70 126-104V-60H-126Z","#D8A83E")+St("M-112-104Q0-68 112-104","#FBE7AE",5))+[[-126,-188],[-42,-214],[42,-214],[126,-188]].map(p=>C(p[0],p[1],11,"#F7DD93")).join("")+[[-52,-86,ROUGE],[52,-86,ROUGE],[0,-79,"#2E7D5B"]].map(p=>G(`translate(${p[0]} ${p[1]}) rotate(45)`,Re(-10,-10,20,20,p[2],4)+Re(-7,-7,7,7,"#fff",2,'opacity=".55"'))).join(""));
 return h}
// Main au bout du bras, doigts vers +x. forme : poing, ouverte, pouce, plat, tient
function main(forme="poing",m=1){const f=(x0,y0,a,l,w=16)=>{const x=x0+cos(a*R)*l,y=y0+sin(a*R)*l;return L([[x0,y0],[x,y]],PEAU2,w+4)+L([[x0,y0],[x-1,y-1.5]],PEAU,w)};let h="";const paume=volume("M-14-20C4-27 30-26 38-12C44 4 38 22 22 26C4 29-10 26-16 18Z",PEAU,PEAU2,-4,-5);
 if(forme==="ouverte")h=f(30,-14,-26,27)+f(36,-4,-8,32)+f(35,7,10,30)+f(28,17,28,24)+paume+f(4,-16*1,-78,27,17);
 else if(forme==="plat")h=f(28,-13,-4,28)+f(34,-3,0,33)+f(34,7,3,31)+f(28,17,7,25)+paume+f(2,-14,-40,24,16);
 else if(forme==="pouce")h=paume+[-10,1,12].map(y=>St(`M20 ${y-2}Q42 ${y-4} 38 ${y+7}`,PEAU3,3.5)).join("")+f(6,-18,-92,30,18);
 else h=volume("M-14-20C2-29 34-30 42-16C50 0 46 22 30 27C10 31-10 28-16 18Z",PEAU,PEAU2,-4,-5)+[-9,2,13].map(y=>St(`M24 ${y}Q44 ${y-3} 45 ${y+6}`,PEAU3,3.5)).join("")+(forme==="tient"?"":f(10,-15,24,21,15));
 return m<0?G("scale(1 -1)",h):h}
// Basket (pointe à gauche, 400 de large, posée sur y=0). v : visage {o,gx,gy,m,brille,souri,tri}
function basket(v=null,sale=0,dos=0){const c=dos?"#C24A28":ROUGE,c2=dos?"#96371B":"#B03E1E",b=v?v.m||0:0;let h="";const U="M-198-50C-214-112-150-134-96-146C-44-158-4-214 24-252Q30-262 44-258L150-272C172-274 182-262 182-240L198-50Z";
 if(b>0.03)h+=P(`M-192-54L150-52L-184 ${-46+b*78}Z`,"#5C1C14")+El(-96,-42+b*30,62,b*20+3,"#E8766A");
 h+=G(`rotate(${-b*12} 185 -30)`,volume("M-198-54L197-54L201-22Q198 0 176 0L-176 0Q-208-2-208-30Z","#F6F0E2","#CDBFA6",0,-14)+St("M-204-28L200-28","#D9532F",5)+[-160,-130,-100,-70,-40,-10,20,50,80,110,140].map(x=>L([[x,-11],[x+12,-11]],"#BFB196",5)).join(""));
 h+=volume(U,c,c2,-10,-12,P("M-198-50C-206-90-184-112-150-124C-120-110-112-80-116-50Z","#F6F0E2")+St("M-150-124C-120-110-112-80-116-50","#CDBFA6",6)+P("M52-50C78-112 124-134 196-146L200-108C142-102 110-82 96-50Z",OR)+St("M46-50C72-116 122-140 196-153",teinte(c,.72),4,'stroke-dasharray="9 9"')+St("M-90-50C-84-100-60-128-30-140",teinte(c,.72),4,'stroke-dasharray="9 9"')+P("M36-256L150-272C172-274 180-262 180-246L183-210C130-218 80-210 30-218Z","#7E2A12")+St("M30-216C80-208 130-216 184-208","#EE7A55",6));
 h+=P("M16-236C-6-268 18-300 52-292L74-262L40-224Z",dos?"#A93E1F":"#C94A28");
 for(let i=0;i<4;i++)h+=L([[-70+i*25,-152-i*21],[-36+i*25,-122-i*21]],"#CDBFA6",14)+L([[-71+i*25,-154-i*21],[-37+i*25,-124-i*21]],"#FBF6EA",10);
 h+=St("M4-222C-30-240-34-262-14-262C4-262 6-240 4-222C22-250 44-250 42-234C40-222 18-216 4-222","#FBF6EA",7);
 if(sale)h+=`<g opacity="${sale}">`+P(U,"#A79D8C",'opacity=".55"')+[[-168,-116],[-120,-142],[-66,-158],[70,-262],[126,-272]].map((p,i)=>El(p[0],p[1],36,12,"#D5CCBC")).join("")+"</g>";
 if(v){const X=-122,Y=-184,o={peau:c,peau2:c2,iris:"#4A7A8C",trait:"#3A130A",pup:v.pup||1,brille:v.brille||0,j:v.j||0};h+=oeil(X,Y+4,34,40,v.o,v.gx||0,v.gy||0,o)+oeil(X+76,Y-26,34,40,v.o,v.gx||0,v.gy||0,o);
  if(v.tri!==undefined){const t=v.tri;h+=St(`M${X-34} ${Y-40-t*4+(1-t)*-14}Q${X-6} ${Y-62-t*10} ${X+22} ${Y-56-t*18}`,"#4A1508",12)+St(`M${X+54} ${Y-86-t*18}Q${X+82} ${Y-92-t*10} ${X+110} ${Y-70-t*4+(1-t)*-14}`,"#4A1508",12)}
  if(b<=.03)h+=v.souri?St("M-190-82Q-164-46-124-68","#5C1C14",9):St("M-184-70Q-162-82-138-70","#5C1C14",9);if(v.souri)h+=El(-92,-104,20,12,"#F2A07E",'opacity=".7"')}
 return h}
const TENUE={pull:{c:"#94323F",manche:1,bas:"#26324A"},sport:{c:"#2FA36B",manche:0,bas:"#26324A"},pyj:{c:"#8577AE",manche:1,bas:"#6C6192"},leasport:{c:"#F08A4B",manche:0,bas:"#4A3A6B"},leapyj:{c:"#5FA8A0",manche:1,bas:"#3F7D78"}};
const brasDe=(ep,cible,c,h,Q,l1=128,l2=122,fk)=>{const co=Q.c,cs=teinte(co,.72),[q,z]=fk?os(ep,fk[0],fk[1],l1,l2):ik(ep,cible,l1,l2,c),p=courbe(ep,q,z),an=(h.a!==undefined?h.a:bout(p)),mn=G(`translate(${n1(z[0])} ${n1(z[1])}) rotate(${n1(an)})`,(h.objet||"")+main(h.f,h.m??1)+(h.dessus||""));
 return Q.manche?volume(ruban(p,0,.96,t=>mix(58,46,t)),co,cs,-6,-7,[7,8.6].map(k=>{const a=p[Math.floor(k)];return St(`M${n1(a[0]-14)} ${n1(a[1]-8)}q10 12 24 10`,cs,5,'opacity=".6"')}).join(""))+mn+volume(ruban(p,.87,1,t=>54,2),teinte(co,1.16),cs,-4,-5)
  :volume(ruban(p,0,1,t=>mix(46,33,t)),PEAU,PEAU2,-5,-7)+mn+volume(ruban(p,0,.42,t=>mix(56,66,t),1),co,cs,-6,-7)+P(ruban(p,.385,.42,t=>67,2),"#DFF25E")};
// Personnage : bassin (x,y), cibles des mains et des pieds en coordonnées de scène ; am/bm = {f:forme, a:angle, m:miroir}
function perso(o){const {x,y,s=1,lean=0,w=62,tete:e={},tr=0,mg,md,pg,pd,cg=1,cd=-1,gg=1,gd=-1,tenue="sport",dir=[1,-1],ordre="face",rp=[0,0],jambes=true,visage=null,cou=0,sx=1,sy=1,ventre=0,hg={},hd={},fk={},long=1}=o,Q=TENUE[tenue],co=Q.c,cs=teinte(co,.72);
 const rot=(px,py)=>{px*=sx;py*=sy;const c=cos(lean*R),n=sin(lean*R);return [px*c-py*n,px*n+py*c]},loc=p=>[(p[0]-x)/s,(p[1]-y)/s];
 const eg=rot(-w-2,-200),ed=rot(w+2,-200),jg=rot(-Math.min(w,32),-4),jd=rot(Math.min(w,32),-4);
 const bras=(ep,m,c,h,k)=>brasDe(ep,k?0:loc(m),c,h,Q,128*long,122*long,k), loin=h=>ordre==="profil"?`<g style="filter:brightness(.85)">${h}</g>`:h;
 const jambe=(h,p,c,r,di,fkj)=>{const [q,z]=fkj?os(h,fkj[0],-fkj[1],165,160):ik(h,loc(p),165,160,c),k=courbe(h,q,z);return G(`translate(${n1(z[0])} ${n1(z[1])}) rotate(${n1(r)}) scale(${di*.42} .42) translate(-104 214)`,basket(visage))+volume(ruban(k,.3,.99,t=>mix(54,36,t)),PEAU,PEAU2,-6,-5)+P(ruban(k,.76,.98,t=>42,2),CREME)+P(ruban(k,.79,.83,t=>43,2),ROUGE)+P(ruban(k,.86,.9,t=>43,2),ROUGE)+volume(ruban(k,0,.5,t=>mix(72,88,t),1),Q.bas,teinte(Q.bas,.7),-8,-6,P(ruban(k,.45,.5,t=>92,2),teinte(Q.bas,1.5)))};
 const v=ventre,TR=`M${-w-14}-200C${-w-8}-232-34-242 0-242C34-242 ${w+8}-232 ${w+14}-200C${w+20}-140 ${54+v}-60 ${54+v*.6} 14C40 34-40 34 ${-54-v*.6} 14C${-54-v}-60 ${-w-20}-140 ${-w-14}-200Z`;
 const deco=tenue==="pull"?[-150,-118].map((q,i)=>St(`M-110 ${q}Q0 ${q+26} 110 ${q}`,i?CREME:OR,i?11:20)).join("")+St("M-70 12Q0 40 70 12",cs,18)+[-40,-20,0,20,40].map(q=>L([[q,8],[q,40]],teinte(co,1.2),4)).join(""):/pyj/.test(tenue)?[-190,-140,-90,-40,10].map(q=>St(`M-110 ${q}Q0 ${q+24} 110 ${q}`,teinte(co,1.22),13)).join(""):P("M-120-108L120-164L120-134L-120-74Z","#DFF25E")+P("M-120-66L120-122L120-114L-120-56Z","#DFF25E",'opacity=".6"');
 const plis=St("M-46-30Q-34-18-44-2",cs,5,'opacity=".7"')+St("M44-60Q34-40 46-24",cs,5,'opacity=".7"');
 const torse=G(`rotate(${lean}) scale(${sx} ${sy})`,(jambes?"":"")+volume(TR,co,cs,-12,-8,deco+plis+El(0,-236,48,26,"#00000030")));
 const ct=rot(0,-238),cu=[ct[0]+cou,ct[1]-30],nk=volume(ruban(courbe(rot(0,-222),[mix(ct[0],cu[0],.5),ct[1]],cu,6),0,1,t=>54),PEAU2,PEAU3,-14,0)+G(`rotate(${lean}) scale(${sx} ${sy})`,St("M-35-240Q0-190 35-240",/sport/.test(tenue)?"#DFF25E":teinte(co,1.2),12)), hd_=G(`translate(${n1(ct[0]+cou)} ${n1(ct[1]-8)}) rotate(${n1(tr)}) scale(.9) translate(0 -112)`,tete(e));
 const BG=mg||fk.mg?loin(bras(eg,mg,cg,hg,fk.mg)):"",BD=md||fk.md?bras(ed,md,cd,hd,fk.md):"",JG=jambes&&(pg||fk.pg)?loin(jambe(jg,pg,gg,rp[0],dir[0],fk.pg)):"",JD=jambes&&(pd||fk.pd)?jambe(jd,pd,gd,rp[1],dir[1],fk.pd):"";
 const h=ordre==="profil"?BG+JG+JD+torse+nk+hd_+(o.devant||"")+BD:ordre==="derriere"?BG+BD+JG+JD+torse+nk+hd_:JG+JD+torse+nk+(o.avant||"")+hd_+BG+BD;
 return G(`translate(${n1(x)} ${n1(y)}) scale(${s})`,h)}
// Chat gris, assis de face ; p = {o,w} bouche qui parle, lx tête tournée, ore = oreille qui frémit
function chat({o=.6,gx=0,gy=0,coiffe="",queue=0,p={o:0},lx=0,tr=0,b=0,souffle=0,ore=0}={}){const g="#7A8190",g2="#5D6372",cr="#E9E4D8",d=lx*20;
 const pat=x=>volume(`M${x-26} 2C${x-34}-24 ${x-20}-40 ${x}-40C${x+20}-40 ${x+34}-24 ${x+26} 2Z`,cr,"#BDB6A6",-4,-5)+[-8,8].map(k=>L([[x+k,-8],[x+k,0]],"#A79F8F",4)).join("");
 return St(`M64-24C130 0 ${168+queue*16}-60 ${136+queue*26}-120S${160+queue*40}-190 ${150+queue*52}-206`,g2,30)+St(`M${146+queue*48}-196L${150+queue*52}-206`,cr,28)
 +G(`scale(1 ${1+souffle*.02})`,volume("M-86 0C-108-110-66-192 0-192C66-192 108-110 86 0Q0 12-86 0Z",g,g2,-12,-6,P("M0-190C46-176 52-90 40-10C20 6-20 6-40-10C-52-90-46-176 0-190Z",cr)+[-120,-84,-48].map(y=>St(`M-104 ${y}Q-78 ${y+8}-62 ${y+2}M104 ${y}Q78 ${y+8} 62 ${y+2}`,g2,9)).join("")+St("M-20-150L-8-134L0-150L10-132L20-150",  "#CFC8B8",5)))+pat(-34)+pat(34)
 +G(`translate(${d*.6} -220) rotate(${tr})`,[-1,1].map(k=>G(`scale(${k} 1) rotate(${k<0?-ore:0} 60 -60)`,volume("M22-70C36-104 62-122 82-122C92-92 96-58 88-20Z",g,g2,-5,-3,P("M42-70C52-92 64-102 74-102C80-82 80-62 78-46Z","#E3A294")))).join("")
  +volume("M-100 4C-104-52-60-80 0-80C60-80 104-52 100 4C98 50 54 78 0 78C-54 78-98 50-100 4Z",g,g2,-10,-8,P(`M${-20+d*.4}-90L${d}-40L${20+d*.4}-90Z`,g2)+St(`M${-34+d}-74L${-26+d}-50M${34+d}-74L${26+d}-50`,g2,9)+St("M-112 14Q-86 16-76 10M-108 34Q-86 34-74 26M112 14Q86 16 76 10M108 34Q86 34 74 26",g2,8)+El(d*1.1,42,48,32,cr))
  +oeil(-40+d,-4,25,24,o,gx,gy,{peau:g,peau2:g2,iris:"#B9C95A",trait:"#2A2E36",fente:1,pup:1.25})+oeil(40+d,-4,25,24,o,gx,gy,{peau:g,peau2:g2,iris:"#B9C95A",trait:"#2A2E36",fente:1,pup:1.25})
  +(b?St(`M${-62+d} ${-40-b*8}L${-24+d} ${-32-b*4}M${62+d} ${-40-b*8}L${24+d} ${-32-b*4}`,g2,8):"")
  +(p.o>.08?P(`M${-17+d*1.2} 40Q${d*1.2} 34 ${17+d*1.2} 40Q${15+d*1.2} ${46+p.o*30} ${d*1.2} ${48+p.o*30}Q${-15+d*1.2} ${46+p.o*30} ${-17+d*1.2} 40Z`,"#6B1F1A")+El(d*1.2,44+p.o*24,9,p.o*7,"#E8766A"):"")
  +G(`translate(${d*1.2} 0)`,P("M-11 20Q0 14 11 20Q8 32 0 33Q-8 32-11 20Z","#D97C6C")+St("M0 33L0 39M-20 38Q-10 50 0 39Q10 50 20 38","#4A4650",5))
  +[-1,1].map(k=>St(`M${k*36+d} 32Q${k*80+d} 22 ${k*122+d*.5} 28M${k*36+d} 42Q${k*80+d} 44 ${k*118+d*.5} 54`,"#F4F1EA",3.5)).join("")
  +(coiffe==="fete"?G("translate(-14 -72) rotate(-12)",volume("M-32 0L2-94L32 0Q0 12-32 0Z",OR,"#C9962F",-6,0,P("M-34-24L20-56L26-34L-34 2Z","#2E7D5B"))+C(2,-96,13,CREME)):coiffe==="bandeau"?volume("M-92-34Q0-84 92-34L98-6Q0-56-98-6Z",ROUGE,"#A83C1E",-4,-7,St("M-100-16Q0-68 100-16",CREME,6)):""))}
// Bulle de parole qui grossit en rebondissant, puis se referme ; k = 0..1
const bulle=(x,y,w,h,txt,s,px,py,k=1)=>{if(k<=0)return"";const c=cl((px-x)/w,.2,.8),bas=py>y+h/2,yb=bas?y+h-16:y+16,d=`M${x+56} ${y}H${x+w-56}Q${x+w} ${y} ${x+w} ${y+Math.min(56,h/2)}V${y+h-Math.min(56,h/2)}Q${x+w} ${y+h} ${x+w-56} ${y+h}H${x+56}Q${x} ${y+h} ${x} ${y+h-Math.min(56,h/2)}V${y+Math.min(56,h/2)}Q${x} ${y} ${x+56} ${y}Z`;
 const q=`M${x+w*c-34} ${yb}Q${mix(x+w*c,px,.4)-10} ${mix(yb,py,.55)} ${px} ${py}Q${mix(x+w*c,px,.4)+34} ${mix(yb,py,.4)} ${x+w*c+38} ${yb}Z`;
 return G(`translate(${px} ${py}) scale(${k}) translate(${-px} ${-py})`,G("translate(6 10)",P(d,"#0003")+P(q,"#0003"))+P(d,"#fff")+P(q,"#fff")+txt.map((l,i)=>T(x+w/2,y+h/2+s*.34+(i-(txt.length-1)/2)*s*1.1,s,l,ENC,'text-anchor="middle"')).join(""))};
const dit=(n,f,x,y,w,h,txt,s,px,py,reste=14)=>{const d=DV(n),a=f-d+3;return bulle(x,y,w,h,txt,s,px,py,a<0?0:back(seg(a,0,8))*(1-inn(seg(a,LV(n)+reste,LV(n)+reste+6))))};
const date=(txt,f)=>{const k=back(seg(f,0,9)),w=txt.length*24+76;return G(`translate(64 236) rotate(${mix(-14,-3,k)}) scale(${k})`,Re(5,8,w,88,"#0003",16)+Re(0,0,w,88,CREME,16)+Re(0,0,18,88,ROUGE,8)+`<text x="${w/2+8}" y="59" text-anchor="middle" font-family="Work Sans" font-weight="700" font-size="44" fill="${ENC}">${txt}</text>`)};
// Course vue de profil : angles relevés sur un vrai cycle (cuisse, genou, pied), p = 0 quand le pied touche le sol
const CYCLE=[[0,32,18,-12],[.12,12,42,0],[.22,-10,34,10],[.3,-28,14,46],[.42,-26,62,88],[.55,8,108,92],[.68,44,112,58],[.8,62,82,14],[.9,52,34,-16]];
function allure(p,c){p=((p%1)+1)%1;const n=CYCLE.length;let i=n-1;while(CYCLE[i][0]>p)i--;const q=k=>CYCLE[((k%n)+n)%n],t0=q(i)[0],t1=i===n-1?1:q(i+1)[0],t=(p-t0)/(t1-t0),[a,b,d,e]=[q(i-1)[c],q(i)[c],q(i+1)[c],q(i+2)[c]];return b+.5*t*(d-a+t*(2*a-5*b+4*d-e+t*(3*(b-d)+e-a)))}
// hauteur du bassin au-dessus du sol : la jambe d'appui la commande, puis l'envol
const appui=p=>{const t=allure(p,1)*R,k=t-allure(p,2)*R,r=allure(p,3)*R;return 165*cos(t)+160*cos(k)+Math.max(90*cos(r)+127*sin(r),90*cos(r)-40*sin(r))};
const bassin=p=>{p=((p%1)+1)%1%.5;if(p<.3)return appui(p);const t=(p-.3)/.2;return mix(appui(.3),appui(0),t)+34*4*t*(1-t)};
const court=p=>{const j=q=>[allure(q,1),allure(q,2)],b=q=>{const c=cos((q-.02)*2*Math.PI);return [mix(-58,34,(1+c)/2),mix(78,112,(1+c)/2)]};return {pd:j(p),pg:j(p+.5),md:b(p+.5),mg:b(p),rp:[allure(p+.5,3),allure(p,3)]}};
// Téléphone (x,y centre, r inclinaison, s taille ; écran 388 x 764)
const telephone=(x,y,r,s,ecran,reflet=0)=>{const id="t"+ID++;return G(`translate(${n1(x)} ${n1(y)}) rotate(${n1(r)}) scale(${s})`,Re(-200,-384,424,800,"#0004",58)+Re(-212,-400,424,800,"#141A15",58)+Re(-206,-394,412,788,"none",54,'stroke="#4A564D" stroke-width="4"')+`<clipPath id="${id}"><rect x="-194" y="-382" width="388" height="764" rx="42"/></clipPath><g clip-path="url(#${id})">`+ecran+(reflet?P(`M${mix(-700,500,reflet)} -400h90l-220 800h-90Z`,"#fff",'opacity=".22"'):"")+"</g>")};
const photoEcran=n=>`<image href="/cap/${n}.jpg" x="-194" y="-382" width="388" height="764" preserveAspectRatio="xMidYMin slice"/>`;
const notif=(x,y,w,titre,texte,s=1)=>{const h=178*s;return Re(x+6*s,y+10*s,w,h,"#0003",40*s)+Re(x,y,w,h,"#FFFDF7",40*s)+`<image href="/calosport-icon.svg" x="${x+28*s}" y="${y+26*s}" width="${54*s}" height="${54*s}"/>`+`<text x="${x+98*s}" y="${y+65*s}" font-family="Work Sans" font-weight="600" font-size="${32*s}" fill="#5D6B60">Calosport · maintenant</text><text x="${x+28*s}" y="${y+118*s}" font-family="Work Sans" font-weight="700" font-size="${38*s}" fill="${ENC}">${titre}</text><text x="${x+28*s}" y="${y+156*s}" font-family="Work Sans" font-weight="500" font-size="${32*s}" fill="${ENC}">${texte}</text>`};
const verrou=(heure,jour,titre,texte,k=1)=>`<defs><linearGradient id="vr${ID}" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#2F7D5A"/><stop offset=".6" stop-color="#1F4C3A"/><stop offset="1" stop-color="#15332A"/></linearGradient></defs>`+Re(-194,-382,388,764,`url(#vr${ID++})`)+C(130,300,190,"#E9C46A",'opacity=".16"')+C(-150,210,150,"#D9532F",'opacity=".16"')+`<g text-anchor="middle" fill="#fff" font-family="Work Sans"><text y="-250" font-size="30" font-weight="500">${jour}</text><text y="-150" font-size="104" font-weight="600">${heure}</text></g>`+(k>0?G(`translate(0 ${n1(-10-(1-k)*60)}) scale(${n1(k*100)/100})`,notif(-180,-60,360,titre,texte,.62)):"");
// Bandeau de notification qui descend du haut de l'image
const bandeau=(f,f0,f1,titre,texte,y=330)=>{const k=back(seg(f,f0,f0+9))*(1-inn(seg(f,f1,f1+7)));return k<=0?"":G(`translate(0 ${n1(mix(-620,y,k))}) rotate(${n1(ressort(f,f0+6,1.6,6,.12))} 540 90)`,notif(80,0,920,titre,texte,1.12))};
const megaphone=(on=0)=>G("translate(26 0)",volume("M-16-16L64-46V46L-16 16Z","#FFF6E3","#D8C9A8",0,-6)+volume("M56-56Q76 0 56 56L70 56Q92 0 70-56Z",ROUGE,"#A83C1E",-3,-2)+Re(-30,-14,20,28,ROUGE,6)+P("M4 14L10 46H26L22 18Z","#A83C1E")+(on?[0,1,2].map(i=>St(`M${100+i*30} ${-26-i*16}Q${122+i*36} 0 ${100+i*30} ${26+i*16}`,"#fff",9,`opacity="${n1(on*(1-i*.25))}"`)).join(""):""));
// Le compte des répétitions, en étoile de bande dessinée
const compte=(n,f,x,y,txt,s=100)=>{const a=f-DV(n)+3,k=a<0?0:back(seg(a,0,7))*(1-inn(seg(a,LV(n)+4,LV(n)+10)));if(k<=0)return"";const p=q=>[...Array(28).keys()].map(i=>{const r=(i%2?1:.76)*q,b=i*360/28*R;return n1(cos(b)*r*txt.length*s*.42)+" "+n1(sin(b)*r*s*1.22)}).join("L");return G(`translate(${x} ${y}) scale(${n1(k*100)/100}) rotate(${n1(-5+ressort(a,5,4,6))})`,P("M"+p(1)+"Z","#0003",'transform="translate(8 12)"')+P("M"+p(1)+"Z",OR)+P("M"+p(.86)+"Z","#FFFDF7")+T(0,s*.34,s,txt,ENC,'text-anchor="middle"'))};
const etoile=(x,y,r,c=OR,a=0,o=1)=>P(`M0 ${-r}Q${r*.16} ${-r*.16} ${r} 0Q${r*.16} ${r*.16} 0 ${r}Q${-r*.16} ${r*.16} ${-r} 0Q${-r*.16} ${-r*.16} 0 ${-r}Z`,c,`transform="translate(${n1(x)} ${n1(y)}) rotate(${n1(a)})" opacity="${n1(o)}"`);
const confettis=(f,f0,x,y,n=46,v=1)=>{let h="";for(let i=0;i<n;i++){const t=(f-f0);if(t<0||t>44)break;const a=(-160+rnd(i)*140)*R,q=(26+rnd(i+9)*34)*v,X=x+cos(a)*q*t*.62*Math.exp(-t*.02),Y=y+sin(a)*q*t*Math.exp(-t*.035)+.75*t*t;h+=G(`translate(${n1(X)} ${n1(Y)}) rotate(${n1(i*47+t*13)}) scale(1 ${n1(cos(t/3+i))})`,Re(-12,-7,24,14,[OR,ROUGE,"#7CCB88","#8FB8E8",CREME][i%5],3))}return h};
