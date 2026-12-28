// Dessin animé « résolutions » : outils de dessin (SVG), personnage articulé, chat, baskets. Tout est dessiné ici, aucune image extérieure.
const PEAU="#EDB78E",PEAU2="#DB9C72",CHEV="#3A2620",ENC="#20291F",CREME="#EFE9DC",OR="#E9C46A",ROUGE="#D9532F",VERT="#234A32";
const cl=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,out=t=>1-(1-cl(t))**3,io=t=>{t=cl(t);return t*t*(3-2*t)};
const back=t=>{t=cl(t)-1;return 1+2.7*t**3+1.7*t*t}, seg=(f,a,b)=>cl((f-a)/(b-a)), R=Math.PI/180, sin=Math.sin, cos=Math.cos;
const rnd=i=>{const x=sin(i*127.1+11.7)*43758.5453;return x-Math.floor(x)};
let ID=0;
const L=(pts,c,w,x="")=>`<path d="M${pts.map(p=>p[0].toFixed(1)+" "+p[1].toFixed(1)).join("L")}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const P=(d,f,x="")=>`<path d="${d}" fill="${f}" ${x}/>`, C=(x,y,r,f,a="")=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${a}/>`, El=(x,y,a,b,f,z="")=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${z}/>`;
const Re=(x,y,w,h,f,r=0,a="")=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" rx="${r}" ${a}/>`, G=(t,h,x="")=>`<g transform="${t}" ${x}>${h}</g>`, St=(d,c,w,x="")=>P(d,"none",`stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}`);
const T=(x,y,s,txt,f=ENC,a="")=>`<text x="${x}" y="${y}" font-size="${s}" fill="${f}" font-family="Fraunces" font-weight="800" ${a}>${txt}</text>`;
// Deux os : renvoie le coude ou le genou
function ik(a,b,l1,l2,dir){let dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1;const m=(l1+l2)*.995;if(d>m){b=[a[0]+dx/d*m,a[1]+dy/d*m];dx=b[0]-a[0];dy=b[1]-a[1];d=m}
 const k=(l1*l1-l2*l2+d*d)/(2*d),h=Math.sqrt(Math.max(0,l1*l1-k*k));return [[a[0]+dx/d*k-dy/d*h*dir,a[1]+dy/d*k+dx/d*h*dir],b]}
// Œil : ouverture o (0 fermé, 1 ouvert), regard gx gy (-1..1)
function oeil(x,y,r,o,gx,gy,peau=PEAU,pup=.52,brille=0){ if(o<.08) return St(`M${x-r*.9} ${y+2}Q${x} ${y+r*.5} ${x+r*.9} ${y+2}`,ENC,r*.24);
 const id="o"+ID++;return `<clipPath id="${id}"><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r*1.15}"/></clipPath>`+El(x,y,r,r*1.15,"#fff")+`<g clip-path="url(#${id})">`+C(x+gx*r*.45,y+gy*r*.5,r*pup,ENC)+C(x+gx*r*.45-r*.17,y+gy*r*.5-r*.2,r*(.16+.1*brille),"#fff")+(brille?C(x+gx*r*.45+r*.2,y+gy*r*.5+r*.2,r*.12,"#fff"):"")
 +(o<1?Re(x-r*1.2,y-r*1.3,r*2.4,r*2.45*(1-o)+r*.1,peau)+L([[x-r,y-r*1.2+r*2.45*(1-o)],[x+r,y-r*1.2+r*2.45*(1-o)]],PEAU===peau?PEAU2:"#A83C1E",r*.16):"")+"</g>"}
function bouche(t,x,y,s=1){const g=h=>G(`translate(${x} ${y}) scale(${s})`,h);
 return g({grand:P("M-46-14Q0 2 46-14Q42 42 0 44Q-42 42-46-14Z","#7A2B22")+P("M-42-11Q0 4 42-11L39 4Q0 16-39 4Z","#fff")+El(0,33,20,10,"#E0705A"),
 sourire:St("M-34-6Q0 26 34-6",ENC,9), petit:St("M-20 0Q4 14 24-6",ENC,9), plat:St("M-26 4L26 4",ENC,9), triste:St("M-28 12Q0-12 28 12",ENC,9), o:El(0,6,15,19,"#7A2B22"), effort:Re(-34,-10,68,26,"#fff",10,`stroke="${ENC}" stroke-width="7"`)+L([[-12,-8],[-12,14]],ENC,4)+L([[12,-8],[12,14]],ENC,4), souffle:El(6,4,10,8,"#7A2B22"), mache:St("M-22 4Q-8-6 4 4T26 2",ENC,9)}[t])}
// Tête. e : o (yeux) gx gy b (sourcils : + levés, - froncés) bi (inclinaison) m (bouche) lx (de profil -1..1) coiffe
function tete(e={}){const {o=1,gx=0,gy=0,b=0,bi=0,m="sourire",lx=0,coiffe="",joue=.5,cy=0,cr=0,miettes=0}=e,d=lx*34;let h="";
 h+=C(-112+d*.6,14,26,PEAU2)+C(112+d*.6,14,26,PEAU2);
 h+=P("M-122-30C-140-150-60-176 10-172C100-172 140-110 122-20L112 40L-112 40Z",CHEV);
 h+=P("M-110-40C-110-110-60-128 0-128C60-128 110-110 110-40L108 30C104 96 54 128 0 128C-54 128-104 96-108 30Z",PEAU);
 h+=El(-66+d,48,24,15,"#E2795B",`opacity="${joue}"`)+El(66+d,48,24,15,"#E2795B",`opacity="${joue}"`);
 h+=oeil(-44+d,4,25,o,gx,gy)+oeil(44+d,4,25,o,gx,gy);
 h+=St(`M${-68+d} ${-44-b*16+bi*8}Q${-46+d} ${-56-b*18} ${-22+d} ${-44-b*16-bi*12}`,CHEV,13)+St(`M${68+d} ${-44-b*16+bi*8}Q${46+d} ${-56-b*18} ${22+d} ${-44-b*16-bi*12}`,CHEV,13);
 h+=St(`M${-3+d*1.25} 20Q${14+d*1.25} 38 ${-6+d*1.25} 42`,PEAU2,10)+bouche(m,d*1.05,74);
 if(miettes)h+=[[-30,98],[14,104],[40,92],[-52,84]].map(p=>C(p[0]+d,p[1],5,"#C98B3C")).join("");
 // mèches
 h+=P(`M-118-34C-124-120-70-168 4-168C80-170 128-120 118-30C108-70 90-92 62-100C70-88 70-82 70-76C40-104 6-110-20-104C-10-96-8-90-8-84C-50-100-92-84-118-34Z`,CHEV)+P("M-20-160C-10-200 30-206 52-190C32-190 26-176 30-160Z",CHEV);
 if(coiffe==="fete")h+=G("translate(18 -150) rotate(12)",P("M-52 0L0-150L52 0Q0 18-52 0Z",ROUGE)+P("M-36-46L24-80L36-46L-46-14Z",OR)+C(0,-152,20,CREME));
 if(coiffe==="bandeau")h+=P("M-122-66Q0-128 122-66L124-28Q0-92-124-28Z",ROUGE)+P("M-123-52Q0-114 123-52L124-42Q0-104-124-42Z",CREME);
 if(coiffe==="couronne")h+=G(`translate(0 ${cy}) rotate(${cr} 0 -110)`,P("M-108-84L-122-190L-70-142L-40-214L0-146L42-214L70-142L122-190L108-84Q0-52-108-84Z",OR,'stroke="#C99A35" stroke-width="7" stroke-linejoin="round"')+P("M-108-96Q0-64 108-96L107-84Q0-50-107-84Z","#C99A35")+C(-40,-108,11,ROUGE)+C(40,-108,11,ROUGE)+C(0,-102,13,"#2E7D5B"));
 return h}
// Basket (pointe à gauche, 400 de large, posée sur y=0). v : visage {o,gx,gy,m(ouverture bouche),brille,souri}
function basket(v=null,sale=0,dos=0){const c=dos?"#B9431F":ROUGE,b=v?v.m||0:0;let h="";
 if(b>0)h+=P(`M-192-52L150-50L-186 ${-46+b*70}Z`,"#5C1C14")+El(-90,-40+b*26,60,b*20,"#E0705A");
 h+=G(`rotate(${-b*11} 185 -30)`,P("M-196-52L196-52L200-22Q198 0 176 0L-176 0Q-206-2-206-30Z",CREME)+L([[-200,-26],[198,-26]],"#CFC5B0",6)+[-150,-110,-70,-30,10,50,90,130].map(x=>L([[x,-12],[x+14,-12]],"#CFC5B0",6)).join(""));
 h+=P("M-198-50C-214-112-150-134-96-146C-44-158-4-214 24-252Q30-262 44-258L150-272C172-274 182-262 182-240L198-50Z",c);
 h+=P("M-198-50C-206-90-184-112-150-124C-120-110-112-80-116-50Z",CREME)+P("M40-250L150-268C172-272 180-262 180-246L182-214C130-222 80-214 34-222Z","#8E3015");
 h+=P("M56-50C80-110 124-130 190-140L194-108C140-100 110-80 98-50Z",OR);
 for(let i=0;i<4;i++)h+=L([[-66+i*24,-150-i*20],[-36+i*24,-122-i*20]],CREME,11);
 if(sale)h+=`<g opacity="${sale}">`+P("M-198-50C-214-112-150-134-96-146C-44-158-4-214 24-252Q30-262 44-258L150-272C172-274 182-262 182-240L198-50Z","#A79D8C",'opacity=".5"')+[[-150,-128],[-100,-146],[-50,-164],[80,-264],[130,-272]].map((p,i)=>El(p[0],p[1],34,11,"#C9C0B0")).join("")+"</g>";
 if(v){const ex=-118,ey=-176;h+=oeil(ex,ey+6,36,v.o,v.gx||0,v.gy||0,c,v.pup||.52,v.brille)+oeil(ex+78,ey-22,36,v.o,v.gx||0,v.gy||0,c,v.pup||.52,v.brille);
  if(v.tri)h+=St(`M${ex-34} ${ey-44}L${ex+20} ${ey-62}`,"#4A1508",13)+St(`M${ex+60} ${ey-96}L${ex+116} ${ey-72}`,"#4A1508",13);
  if(!b)h+=v.souri?St("M-186-78Q-160-46-122-66","#5C1C14",9):St("M-180-66Q-160-78-138-68","#5C1C14",9)}
 return h}
// Personnage : bassin (x,y), cibles des mains et des pieds en coordonnées de scène ramenées à l'échelle s
function perso(o){const {x,y,s=1,lean=0,w=66,tete:e={},tr=0,mg,md,pg,pd,cg=1,cd=-1,gg=1,gd=-1,haut="#2E4A62",bas="#31403A",manche=haut,chausse=true,bg=0,bd=0,dir=[-1,1],ordre="face",rp=[0,0],main=null,jambes=true,visage=null,cou=0,court=false}=o;
 const rot=(px,py)=>{const c=cos(lean*R),n=sin(lean*R);return [px*c-py*n,px*n+py*c]},loc=p=>[(p[0]-x)/s,(p[1]-y)/s];
 const eg=rot(-w,-206),ed=rot(w,-206),hg=rot(-Math.min(w,36),-6),hd=rot(Math.min(w,36),-6);
 const bras=(ep,m,c)=>{const [q,z]=ik(ep,loc(m),128,122,c);return (court?L([ep,q,z],PEAU,40)+L([ep,[mix(ep[0],q[0],.72),mix(ep[1],q[1],.72)]],manche,56):L([ep,q,z],manche,54)+L([[mix(q[0],z[0],.9),mix(q[1],z[1],.9)],z],"#0002",50,'stroke-linecap="butt"'))+C(z[0],z[1],31,PEAU)+C(z[0]+12,z[1]-12,12,PEAU2,'opacity=".35"')};
 const jambe=(h,p,c,r,di)=>{const [q,z]=ik(h,loc(p),165,160,c);return (chausse?G(`translate(${z[0]} ${z[1]}) rotate(${r}) scale(${di*.42} .42) translate(-96 200)`,basket(visage)):G(`translate(${z[0]} ${z[1]}) rotate(${r})`,P(`M-26-20L26-20L28 22Q${di<0?28:30} 44 0 44L${-di*0+di*-52} 44Q${di*-78} 40 ${di*-60} 18Z`,CREME)+L([[-24,-8],[24,-8]],ROUGE,9)))+(court?L([h,q,z],PEAU,48)+L([h,[mix(h[0],q[0],.85),mix(h[1],q[1],.85)]],bas,76):L([h,q,z],bas,66))};
 const torse=G(`rotate(${lean})`,P(`M${-w-26}-196Q${-w-20}-236 ${-w+22}-238L${w-22}-238Q${w+20}-236 ${w+26}-196L${Math.max(w,46)+8} 14Q0 40 ${-Math.max(w,46)-8} 14Z`,haut)+(o.motif||""));
 const ct=rot(0,-238),nk=L([rot(0,-215),[ct[0]+cou*.5,ct[1]-26]],PEAU2,54), hd_=G(`translate(${ct[0]+cou} ${ct[1]-118}) rotate(${tr} 0 100)`,tete(e));
 const BG=mg?bras(eg,mg,cg):"",BD=md?bras(ed,md,cd):"",JG=jambes&&pg?jambe(hg,pg,gg,rp[0],dir[0]):"",JD=jambes&&pd?jambe(hd,pd,gd,rp[1],dir[1]):"";
 const h=ordre==="profil"?BG+JG+JD+nk+torse+hd_+(o.devant||"")+BD:ordre==="derriere"?BG+BD+JG+JD+nk+torse+hd_:JG+JD+nk+torse+(o.avant||"")+hd_+BG+BD;
 return G(`translate(${x} ${y}) scale(${s})`,h)}
// Chat gris, assis (face) ; regard, yeux, accessoire
function chat({o=.6,gx=0,gy=0,coiffe="",queue=0,m="plat"}={}){const g="#6E7480",g2="#565B66";
 return St(`M70-20C150-10 ${160+queue*20}-90 ${130+queue*34}-140`,g2,30)+P("M-84 0C-100-120-60-190 0-190C60-190 100-120 84 0Z",g)+El(0,-40,44,52,"#D9D6CE")+El(-36,-4,30,16,"#D9D6CE")+El(36,-4,30,16,"#D9D6CE")
 +G("translate(0 -222)",P("M-86-20L-84-112L-30-74Z",g)+P("M86-20L84-112L30-74Z",g)+P("M-74-44L-74-90L-44-68Z","#D99A8C")+P("M74-44L74-90L44-68Z","#D99A8C")+El(0,0,96,80,g)+L([[0,-76],[0,-50]],g2,10)+L([[-24,-72],[-20,-52]],g2,10)+L([[24,-72],[20,-52]],g2,10)
 +oeil(-38,-4,25,o,gx,gy,g,.5)+oeil(38,-4,25,o,gx,gy,g,.5)+El(0,28,24,16,"#D9D6CE")+P("M-9 20L9 20L0 30Z","#C9695A")+St(m==="sourire"?"M-20 34Q-8 46 0 34Q8 46 20 34":"M-14 42L14 42",ENC,6)+[-1,1].map(k=>L([[k*40,26],[k*104,16]],"#fff9",4)+L([[k*40,36],[k*102,42]],"#fff9",4)).join("")
 +(coiffe==="fete"?G("translate(-14 -74) rotate(-10)",P("M-30 0L0-88L30 0Q0 10-30 0Z",OR)+P("M-20-28L14-46L22-24L-26-8Z","#2E7D5B")+C(0,-90,12,CREME)):coiffe==="bandeau"?P("M-88-36Q0-84 88-36L92-10Q0-58-92-10Z",ROUGE):""))}
const bulle=(x,y,w,h,txt,s,px,py,k=1)=>k<=0?"":G(`translate(${px} ${py}) scale(${k}) translate(${-px} ${-py})`,P(`M${mix(x,x+w,.42)} ${y+h-20}L${px} ${py}L${mix(x,x+w,.62)} ${y+h-20}Z`,"#fff")+Re(x,y,w,h,"#fff",56)+txt.map((l,i)=>T(x+w/2,y+h/2+s*.34+(i-(txt.length-1)/2)*s*1.12,s,l,ENC,'text-anchor="middle"')).join(""));
const date=(txt,f)=>{const k=back(seg(f,0,9)),w=txt.length*24+76;return G(`translate(64 236) rotate(${mix(-14,-3,k)}) scale(${k})`,Re(5,8,w,88,"#0003",16)+Re(0,0,w,88,CREME,16)+Re(0,0,18,88,ROUGE,8)+`<text x="${w/2+8}" y="59" text-anchor="middle" font-family="Work Sans" font-weight="700" font-size="44" fill="${ENC}">${txt}</text>`)};
