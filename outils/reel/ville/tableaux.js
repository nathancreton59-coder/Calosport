// Les tableaux de « Dans ma ville », dans l'ordre. Le chat est caché dans chacun (fenêtre, muret, vitre de la salle, toit…) avant de se montrer à la fin.
// Sous-titres : les moments où chaque morceau apparaît sont dans temps.json (« mots »)
const TEXTES={v1:[["Dans ma ville,",104],["y'a *un gars* qui commence|le sport *lundi*."]],v2:[["Il a jamais dit|*quel* lundi."]],v3:[["Dans ma ville,|y'a *une mamie*."],["*Personne* l'a|jamais doublée."]],
v4:[["Y'a une fille, *Léa*."],["Elle encourage|*tout le monde*."],["Même *les pigeons*."]],v5:[["Du coup, maintenant,"],["y'a *un pigeon*|qui soulève"],["*vingt kilos*.",84]],v6:[["Et puis *un jour*,"],["elle a encouragé|*le gars du lundi*."]],
v7:[["C'était un *jeudi*."]],v8:[["Il y est allé|*quand même*."]],v9:[["Il a même doublé|*la mamie*."]],v10:[["Dans ma ville, maintenant,"],["y'a une *mamie* qui s'entraîne"],["à *six heures*|du matin."]],
v11:[["Et moi ?",84],["Moi, je suis *le chat*.",76],["Je regarde.",76]],v12:[["Et dans *ta* ville,|y'a qui ?",84]]};
for(const n in TEXTES)SOUS[n]=TEXTES[n].map((x,i)=>[TEMPS.mots[n][i],...x]);
const chatSur=(x,y,s,o={})=>G(`translate(${n1(x)} ${n1(y)}) scale(${s})`,chat(o));
const lundi=i=>feuille("LUNDI",MOIS[i][0],MOIS[i][1]),DER=MOIS.length-1;
// Alex qui court, vu de profil
function coureur(f,X,Y0,S,o={}){const u=(o.u??f/15)+.05,k=court(u),e2=sin(u*4*Math.PI),b=bassin(u);return El(X+20,Y0+4,170*S/1.1,18,"#0000002a")+perso({x:X,y:Y0-b*S,s:S,lean:14,w:22,tr:-9+4*e2,ordre:"profil",fk:k,rp:k.rp,hg:{f:"poing",m:-1},hd:{f:"poing",m:-1},dir:[-1,-1],cou:16,visage:{o:1,gx:-.4,souri:1},
  tete:{o:1,j:.5,gx:.6,gy:0,b:.6,bi:-.3,m:{o:.45,w:.95,s:1},lx:.8,coiffe:"bandeau",joue:.6,vent:-13+7*e2,pans:-8+14*sin(u*4*Math.PI+1),...(o.tete||{})}})}
function cycliste(x,y,s,f){const a=f*18*R,p=k=>[Math.cos(a+k*Math.PI)*30,-62+Math.sin(a+k*Math.PI)*30],jb=(k,c)=>{const q=p(k),[g,z]=ik([-46,-210],q,92,92,1);return L([[-46,-210],g,z],c,26)+Re(z[0]-14,z[1]-4,44,15,"#26324A",7)};
 return G(`translate(${n1(x)} ${n1(y)}) scale(${s})`,El(0,4,190,14,"#0002")+[-120,120].map(q=>C(q,-62,58,"none",'stroke="#23282B" stroke-width="12"')+[0,60,120].map(d=>L([[q+cos((d+f*20)*R)*54,-62+sin((d+f*20)*R)*54],[q-cos((d+f*20)*R)*54,-62-sin((d+f*20)*R)*54]],"#9AA3A7",3)).join("")).join("")+jb(1,"#3F556B")+L([[-120,-62],[-50,-170],[70,-176],[0,-62],[-120,-62]],"#2FA36B",11)+L([[0,-62],[-58,-196]],"#2FA36B",11)+L([[120,-62],[66,-200],[92,-214]],"#5B6670",10)+Re(-88,-208,64,14,"#23282B",7)+jb(0,"#54718C")
  +volume(ruban([[-46,-214],[-20,-290],[30,-340]],0,1,t=>mix(66,74,t)),"#E9C46A","#C9962F",-6,-6)+L([[26,-326],[62,-262],[92,-218]],"#E9B48C",20)+tete2(58,-392,"#E9B48C","#3B2721",f,1)+P("M16-404C14-456 98-460 102-404Z",ROUGE)+[0,1].map(i=>goutte(-10-((f*7+i*26)%60),-420-i*20,.8,.9,70)).join(""))}
const radar=(x,y,v,rouge)=>G(`translate(${n1(x)} ${y})`,Re(-9,-420,18,420,"#7C868B")+Re(-92,-640,184,230,"#1C231D",18)+Re(-92,-640,184,230,"none",18,'stroke="#F6F0E2" stroke-width="8"')+`<text x="0" y="-520" text-anchor="middle" font-family="Work Sans" font-weight="800" font-size="92" fill="${rouge?"#FF6A4A":"#7CE08F"}">${v}</text>`+`<text x="0" y="-474" text-anchor="middle" font-family="Work Sans" font-weight="700" font-size="32" fill="${rouge?"#FF6A4A":"#7CE08F"}">km/h</text>`+St(rouge?"M-26-428Q0-452 26-428":"M-26-440Q0-420 26-440",rouge?"#FF6A4A":"#7CE08F",8));
const banc=(x,y,s=1)=>G(`translate(${x} ${y}) scale(${s})`,[-150,150].map(k=>Re(k-10,-100,20,100,"#4F5D57")).join("")+Re(-200,-118,400,24,"#A8693A",8)+Re(-200,-190,400,22,"#A8693A",8)+Re(-200,-226,400,22,"#B87A48",8)+[-150,150].map(k=>Re(k-8,-230,16,130,"#4F5D57")).join(""));
function decorParc(f){let h=fond("#8CCBEE","#F3F6DD")+lueur("so",250,470,560,"#FFF6D8",.95)+C(250,470,110,"#FFFBEA")+nuage(760,420,1.1)+nuage(420+f*.4,620,.8,.7);
 h+=El(160,1210,520,240,"#A9CF8B")+El(900,1200,560,260,"#94C17A");for(let i=0;i<5;i++)h+=maison(i*300-260,[0,3,1,4,0][i],f,0).replace(/^/,`<g transform="translate(${i*70} 640) scale(.42)">`)+"</g>";
 h+=El(540,1330,900,200,"#8FC173")+Re(-300,1320,1680,900,"#8FC173")+feuillu(70,1330,1.35,1)+feuillu(1010,1320,1.5,2)+El(560,1500,860,130,"#EBDDB8")+El(560,1488,820,112,"#F4E9CB");
 for(let i=0;i<16;i++){const x=rnd(i)*1080,y=1640+rnd(i+20)*240;h+=St(`M${x} ${y}l-6-22M${x+8} ${y}l2-28M${x+16} ${y}l10-20`,"#6FA35A",6)+(i%3?"":C(x+8,y-30,8,i%2?"#F6D3DC":OR))}return h}
const escargot=(x,y,s,f,{o=1,joue=0,acc=0}={})=>G(`translate(${n1(x)} ${n1(y)}) scale(${s})`,El(0,2,80,8,"#0002")+volume(`M-70 0C-60-26 20-30 46-34C54-70 66-84 82-84C104-82 102-50 92-26C84-6 70 0 40 0Z`,"#E8C79A","#C99F6C",-4,-4)+St("M76-80L70-116M92-80L100-114","#C99F6C",7)+[70,100].map(k=>C(k,-120,11,"#fff")+C(k+(-3),-120,5,"#2B1A15")).join("")+St("M74-52Q84-44 94-54","#8A5A33",5)+(joue?C(78,-60,8,"#E8705A",'opacity=".7"'):"")+C(-10,-52,48,"#B8623C")+St("M-10-52m0 0c10-8 18 8 4 14c-20 6-30-18-14-32c24-18 52 6 42 34","#8A4526",8)+(acc?[0,1,2].map(i=>St(`M${-90-i*4} ${-20-i*24}h${-50-acc*30}`,"#fff",7,'opacity=".8"')).join(""):""));
const lea=(x,y,s,f,cri,o={})=>avec("lea",()=>perso({x,y:y-322*s,s,tenue:"leasport",lean:-4+cri*8,tr:cri*7+2*sin(f/6),mg:[x-(206+14*sin(f/3))*s,y-(610+46*Math.abs(sin(f/4)))*s],hg:{f:"poing",m:-1},cg:1,md:[x+(150+8*cri)*s,y-(588+14*cri)*s],hd:{f:"tient",a:-8,objet:G(`translate(0 -16) scale(${n1((1.25+.15*cri)*100)/100})`,megaphone(cri>.2?cri:0))},cd:1,pg:[x-52*s,y],pd:[x+62*s,y],visage:{o:1,souri:1},tete:{o:cri>.55?.5:1,j:.5,b:.45+.4*cri,gx:.75,gy:o.gy??.25,lx:.45,m:{o:.18+.75*cri,w:mix(.6,1,cri),s:.8},joue:.6,vent:5*sin(f/4),...(o.tete||{})}}));
const bouffee=(f,f0,x,y,n=9,r=1)=>{let h="";for(let i=0;i<n;i++){const q=(f-f0)/16;if(q>=0&&q<1)h+=C(x+(rnd(i)-.5)*300*r*(.4+q),y-rnd(i+5)*260*r*q-20,(46*(1-q)+10)*r,"#FFF7E6",`opacity="${n1(.85*(1-q))}"`)}return h};
const VI={
// 1. La ville, puis la fenêtre du gars du lundi
ouvre(f,n){const Z=DV("v1")+SOUS.v1[1][0]-9,z=seg(f,Z,Z+9);
 if(z<1){const k=inn(z);return cam(1.24+.05*f/Z+5*k,mix(540,336,out(z)),mix(1130,960,out(z)),panorama(f)+[0,1,2].map(i=>G(`translate(${n1(180+i*130+f*9)} ${n1(560+i*46-f*2)}) scale(.5)`,St(`M-60 ${n1(-24*sin(f*.8+i))}Q-20 -14 0 8Q20 -14 60 ${n1(-24*sin(f*.8+i))}`,"#4A5568",14))).join("")+voiture(1250-f*5,1540,.42,f,"#5F9BC4").replace("scale(0.42)","scale(-.42 .42)")+mam(mix(190,1060,f/(Z+10)),1590,.52,f*1.7,{})+bouffeeMam(f,mix(190,1060,f/(Z+10)),1590))+vignette(.16)}
 const g=f-Z-9,m=ressort(g,2,5,9),tap=g>14&&g<38?Math.abs(sin((g-14)/24*Math.PI*3)):0,cl_=DV('v1')+62;return cam(mix(1.2,1.02,out(g/14))+.05*seg(g,14,n-Z-9),560,mix(1090,1120,out(g/14))-20*seg(g,14,n-Z-9),chambre(f,{md:[720+26*tap,955-34*tap],devant:etoile(532,742,46*sin(seg(f,cl_,cl_+14)*Math.PI),'#fff',f*9),page:lundi(0),mois:0,apres:chatSur(330,986,.5,{o:.6,gx:.9,lx:.5,queue:sin(f/12)}),tr:m*.5-2*tap,rc:m*.6+1.4*tap,tete:{o:1,o2:f>cl_-2&&f<cl_+10?0:1,m:{o:.45+.3*Math.abs(sin(f/4))*(g<30?1:0),w:1,s:1}}}))+vignette(.26)},
// 2. Les lundis passent, lui non
saisons(f,n){const p=cles(f,[[0,0],[10,.6],[n-26,DER],[n,DER]]),i=Math.min(DER,Math.floor(p)),w=seg(f,14,n-20);let av="";for(let k=Math.max(1,i-7);k<=i;k++){let t0=0;while(cles(t0,[[0,0],[10,.6],[n-26,DER],[n,DER]])<k&&t0<n)t0++;av+=envol(f-t0,800,560,1.12,lundi(k-1),k)}
 const y=mix(300,1000,io(seg(f,n-34,n-8)));
 return cam(1.02+.05*f/n,560,1120,chambre(f+60,{page:lundi(i),mois:i%12,rc:p<DER?1.6*sin(f*1.7):0,toile:w,apres:chatSur(330,986,.5,{o:f>n-24?cles(f,[[n-24,.6],[n-18,.1],[n,.1]]):.6,gx:.9,lx:.5,queue:sin(f/5)})+av,tete:{o:1,m:{o:.5,w:1,s:1}},devant:(f>n-36?araignee(620,-40,y,f):"")}))+vignette(.26)},
// 3. La mamie
mamie(f,n){const v=f*44,cy=1100-f*17,vo=2050-f*24,bu=4200-f*37,ra=2360-f*44;let h=decorRue(v,f)+(ra>-300&&ra<1400?radar(ra,1330,f>(2360-560)/44-3?"49":"30",f>(2360-560)/44-3):"")+traits(f,8,700,1300,120,.5);
 if(cy>-400)h+=cycliste(cy,1440,1.15,f);if(vo<1500&&vo>-500)h+=voiture(vo,1450,1.1,f);if(bu<1800)h+=bus(Math.max(bu,430),1470,1.12,f);
 const X=560+14*sin(f/9);h+=[0,1,2].map(i=>{const q=((f+i*4)%12)/12;return C(X-150-q*260,1540-q*60,40*(1-q)+8,"#FFF7E6",`opacity="${n1(.8*(1-q))}"`)}).join("")+mam(X,1560,1.5,f*2.2,{lean:6,reg:1});
 const fl=f-Math.ceil((2360-560)/44);return cam(1.03,540+3*sin(f*1.3),1130+3*sin(f*1.9),h)+vignette(.2)+(fl>=0&&fl<4?Re(0,0,1080,1920,"#fff",0,`opacity="${.6*(1-fl/4)}"`):"")},
// 4. Léa encourage tout le monde, même les pigeons
parc(f,n){const P0=DV("v4")+SOUS.v4[2][0]-6,k=io(seg(f,P0-4,P0+12)),A=f<P0,rm=A?((f%34)<20?Math.abs(sin((f%34)/20*Math.PI*2)):0):((f-P0)%30<18?Math.abs(sin((f-P0)%30/18*Math.PI*2)):0),e=seg(f,P0+10,P0+22);
 let h=decorParc(f)+chatSur(930,1000,.36,{o:.5,gx:-.8,lx:-.4,queue:sin(f/12)});
 h+=lea(mix(330,250,k),1450,1.02,f,rm,{gy:.45});
 h+=G(`translate(${n1(-900*k)} 0)`,escargot(780+seg(f,30,P0)*70,1470,1.5,f,{joue:f>36,acc:f>40?1:0})+(f>44&&f<P0+6?[0,1].map(i=>goutte(720-i*30-(f*3+i*20)%60,1300+i*12,.7,.9,60)).join(""):""));
 if(k>0){const q=(1-out(seg(f,P0-4,P0+12)))*900;h+=[[600,1400,.95,1],[960,1410,.92,2],[790,1500,1.35,0]].map(([x,y,s,i])=>pigeon(x+q,y,s,{f,o:mix(.55,1,e),gx:mix(i?.3:-.1,-.75,e),gy:mix(.4,-.25,e),bec:i===0?.7*rm*0+ (f>P0+26?.35:0):0,tr:mix(8*sin((f+i*9)/4),0,e),dx:-12*e+4*sin((f+i*7)/3)*(1-e),joue:e*.8,acc:.12*rm*(1-e),a1:i===0?mix(0,22,seg(f,P0+20,P0+28)):0})).join("")+(e>.5?etoile(700,1180,26*e,OR,f*4)+etoile(905,1230,18*e,"#fff",-f*5):"")}
 return cam(mix(1.05+.09*seg(f,0,P0),1.04+.05*seg(f,P0+12,n),k),mix(520,560,k),mix(1140,1150,k),h)+vignette(.18)},
// 5. Le pigeon musclé
pigeon(f,n){const Lh=DV("v5")+SOUS.v5[2][0]+2,q=cles(f,[[0,0],[Lh-16,0],[Lh-9,.45],[Lh-5,.4],[Lh+3,1.04],[Lh+7,1],[n-20,1],[n,1]]),t=f>Lh-14&&f<Lh+2?1:.25*(f>Lh+4),tb=t*5*sin(f*2.6),s=2.25,Y=1420,by=mix(Y-140*s,Y-308*s,q),fl=26*Math.abs(q-.5)+(f>Lh?ressort(f,Lh+3,18,8):0);
 let h=SC.gym(f)+chatSur(820,962,.62,{o:f>Lh?1:.55,gx:-.6,gy:.3,lx:-.4,queue:sin(f/10)})+`<g opacity=".1">`+Re(70,430,940,520,"#CFE6DE",12)+"</g>";
 h+=[[180,1400,.9],[930,1400,.9]].map(([x,y,z],i)=>pigeon(x,y,z,{f,o:1,gx:i?-.8:.8,gy:-.5*q,bec:f>Lh?.6*Math.abs(sin(f/3+i)):.1,a1:f>Lh?120+20*sin(f/2):0,bandeau:0})).join("");
 const poids=(k,x)=>G(`translate(${x} ${n1(by)}) rotate(${n1(tb*.3)})`,"");
 h+=pigeon(540+tb,Y,s,{f,o:f>Lh-14&&f<Lh?.35:f<DV('v5')+34?cligne(f,24)*.62:1,gx:0,gy:f<Lh-14?.1:0,bec:f>Lh-14&&f<Lh+1?.15:f>Lh+4?.5:0,a1:mix(76,150,q),bandeau:1,acc:cles(f,[[Lh-20,0],[Lh-14,.8],[Lh-6,.2],[Lh+3,0]]),joue:f>Lh-14?.9:.3,tr:tb*.6});
 h+=G(`translate(${n1(540+tb)} ${n1(by)}) rotate(${n1(tb*.35)})`,St(`M-440 ${fl}Q0 ${-fl*1.3} 440 ${fl}`,"#C9CEC9",20)+[-1,1].map(k=>volume(`M${k*372-26} ${-128+fl}h52v256h-52Z`,ROUGE,teinte(ROUGE,.68),-9,-6)+Re(k*416-16,-86+fl,32,172,OR,6)+C(k*372,fl,58,"#FFFDF7")+`<text x="${k*372}" y="${n1(fl+22)}" text-anchor="middle" font-family="Work Sans" font-weight="800" font-size="60" fill="${ENC}">10</text>`).join("")+[-1,1].map(k=>[0,1,2].map(i=>L([[k*(mix(318,268,q)-i*24),-20],[k*(mix(318,268,q)-i*24),20]],i%2?"#434C60":"#5F6A82",20)).join("")).join(""));
 if(f>Lh-14&&f<n)for(let i=0;i<6;i++){const u=((f+i*4)%16)/16;h+=goutte(540+(i%2?1:-1)*(110+u*150),Y-600+u*u*240-60*(i%3),.9,1-u,(i%2?-1:1)*50)}
 const V0=DV('v5')+SOUS.v5[1][0],gp=1-back(seg(f,V0-2,V0+12));return cam(1.02+.07*seg(f,Lh-20,Lh+4)-.03*seg(f,Lh+4,Lh+14)+(1.35+.25*seg(f,0,V0))*gp,540,mix(mix(1090,1060,seg(f,Lh-20,Lh)),1000,cl(gp)),h)+vignette(.3)+(f>=Lh+2?confettis(f,Lh+2,540,900,30,.8):"")},
// 6. La notification de Léa
notif(f,n){const A=20,k=back(seg(f,A,A+11)),v=(f>7&&f<17)?1:0;
 let h=chambre(f+20,{page:lundi(DER),mois:5,toile:1,dx:v*5*sin(f*2.9),apres:chatSur(330,986,.5,{o:.8,gx:.9,gy:.3*seg(f,6,10),lx:.5,ore:ressort(f,8,14,5)}),devant:araignee(620,-40,1000,f),tete:{gx:mix(.75,.3,seg(f,10,16)),gy:mix(-.15,.95,seg(f,10,16)),m:{o:mix(.5,.15,seg(f,10,18)),w:mix(1,.3,seg(f,10,18)),s:mix(1,0,seg(f,10,18))},b:mix(.75,1,seg(f,10,16)),j:.55*(1-seg(f,10,16))}})
  +(v?[-1,1].map(q=>[0,1].map(i=>St(`M${470+q*(130+i*30)} ${1180-i*10}q${q*18} 50 0 ${100+i*20}`,"#fff",9)).join("")).join(""):"");
 return cam(mix(1.02,1.12,seg(f,A,A+12)),540,mix(1120,1060,seg(f,A,A+12)),h)+vignette(.26)+(k>0?Re(0,0,1080,1920,"#0B1A12",0,`opacity="${n1(.45*cl(k))}"`)+lueur("tq",540,1000,800,"#BFF3D6",.5*cl(k))+telephone(540,mix(2900,1010,k),mix(18,-4,k)+ressort(f,A+8,2.5,8),mix(2.05,2.5,io(seg(f,A+12,n))),verrou("07:12","jeudi 8 juin","Léa t'encourage 💪","Courage, tu vas y arriver !",back(seg(f,A+7,A+17)))):"")},
// 7. Un jeudi. Silence.
jeudi(f,n){const J=DV("v7")+20,ch=back(seg(f,J,J+7)),D=[[0,0],[J+10,0],[J+14,1],[J+24,1],[J+28,2],[n,2]],r=cles(f,D),page=f<J?lundi(DER):feuille("JEUDI","8","juin","#2FA36B");
 const te=r<.5?{gx:.8,gy:-.3,lx:.42}:r<1.5?{gx:.1,gy:0,lx:.05}:{gx:-.8,gy:-.05,lx:-.45};
 return cam(mix(1.18,1.3,f/n),mix(600,590,f/n),mix(900,890,f/n),chambre(f+40,{page,mois:5,toile:1,rc:ressort(f,J,7,8),apres:envol(f-J,800,560,1.12,lundi(DER),3)+chatSur(330,986,.5,{o:.95,gx:.9,lx:.5,queue:0}),devant:araignee(620,-40,mix(1000,640,io(seg(f,J+4,J+14))),f),tete:{...te,o:cligne(f,J+20,J+26),j:0,b:mix(.7,.9,ch),b1:r>1.5?.2:undefined,m:{o:r>1.5?0:.12,w:.25,s:r>1.5?.4:0}}}))+vignette(.32)},
// 8. Il y va
sort(f,n){const E=DV("v8")+19,a=seg(f,0,E),g=f-E,loin=seg(f,E+9,n);
 const parti=g>=5,dx=g<0?-0+26*io(a):mix(26,-420,inn(seg(g,0,5)));
 const page=feuille("JEUDI","8","juin","#2FA36B");let h;
 const dehors=g>6?coureur(f,mix(300,120,loin),mix(960,900,loin),mix(.5,.2,loin),{u:f/9}):"";
 if(!parti)h=chambre(f,{page,mois:5,toile:g<0?1:1-g/5,dx,lean:g<0?10*io(a):-24,ouverte:g<0?0:seg(g,2,5),apres:chatSur(330-0,986,.5,{o:1,gx:.6,lx:.4}),devant:araignee(620,-40,640,f),md:g<0?[mix(720,560,io(a)),mix(955,1170,io(a))]:[600,1130],ah:mix(-26,-60,a),tete:g<0?{gx:-.8,gy:-.05*(1-a),lx:mix(-.45,-.6,io(a)),b:mix(.9,.3,a),b1:mix(.2,.3,a),bi:.6*a,j:.4*a,m:{o:0,w:mix(.25,.5,a),s:mix(.4,.6,a)}}:{gx:-.9,lx:-.7,m:{o:.7,w:1,s:1},vent:20}});
 else{h=mur(f)+fenetre(f,5,1,G("scale(-1 1) translate(-490 0)",dehors))+calendrier(800,560,1.12,page,ressort(f,E+4,16,12,.07))+chatSur(330,986,.5,{o:1,gx:-.7*seg(g,8,14),lx:-.4*seg(g,8,14),ore:ressort(f,E+4,16,5),queue:1})+araignee(620,-40,640+ressort(f,E+4,60,14,.05),f)+plumeP(f,E+4)}
 h+=bouffee(f,E+2,430,1480,12,1.2)+(g>=0&&g<8?traits(f,9,900,1450,160,.8):"");
 const [tx,ty]=tremble(f,E+4,18);return cam(g<0?mix(1.3,1.12,io(f/E)):mix(1.12,1.03,out(seg(g,0,8)))+.1*loin,(g<0?mix(590,540,io(f/E)):540)+tx-60*loin,(g<0?mix(890,1110,io(f/E)):1110)+ty-60*loin,h)+vignette(.26)},
// 9. Il double la mamie : toute la ville s'arrête
double(f,n){const X0=DV("v9"),D=X0+16,G0=D+16,gel=f>=G0?1:0,F=Math.min(f,G0),P1=G0+14;
 if(f>=P1){const g=f-P1,ch=inn(seg(g,3,8)),Y=1420,s=2.25;let h=SC.gym(f)+chatSur(820,962,.62,{o:1,gx:-.2,lx:0,queue:0})+[[180,1400,.9],[930,1400,.9]].map(([x,y,z],i)=>pigeon(x,y,z,{f,o:1,gx:0,gy:0,bec:.7})).join("")+pigeon(540,Y,s,{f,o:1,gx:0,gy:0,bec:.95,a1:g<4?150:mix(150,30,seg(g,4,8)),bandeau:1,joue:0,tr:ressort(g,8,6,6)});
  const by=mix(Y-308*s,Y-128,ch),t=tremble(g,8,26);h+=G(`translate(540 ${n1(by-Math.abs(ressort(g,8,46,10,.16)))})`,L([[-440,0],[440,0]],"#C9CEC9",20)+[-1,1].map(k=>volume(`M${k*372-26} -128h52v256h-52Z`,ROUGE,teinte(ROUGE,.68),-9,-6)+Re(k*416-16,-86,32,172,OR,6)+C(k*372,0,58,"#FFFDF7")+`<text x="${k*372}" y="22" text-anchor="middle" font-family="Work Sans" font-weight="800" font-size="60" fill="${ENC}">10</text>`).join(""))+bouffee(g,8,540,Y+10,14,1.9)+(g>7?plumes(g,8,540,1000,8):"");
  return cam(1.04,540+t[0],1070+t[1],h)+vignette(.3)}
 const c=io(seg(F,D-14,D+12)),ax=mix(-260,720,c)+(gel?0:4*sin(f)),mx=mix(620,330,seg(F,D-6,D+14)),croise=F>D-8,v=F*46;
 let h=decorRue(v,F)+traits(F,9,650,1300,130,gel?.25:.55)+bus(1650-F*7,1440,1.05,F);
 h+=coureur(F,ax,1452,1.18,{u:F/14,tete:{gx:croise&&F<D+8?-.2:.6,b:.8}})+mam(mx,1580,1.5,F*2.2,{lean:mix(6,-3,seg(F,D-2,D+6)),reg:1,bo:seg(F,D,D+8),fache:0});
 if(gel){const q=f-G0;h=`<g style="filter:saturate(.35)">`+h+"</g>"+G(`translate(${mx+60} ${1580-1.5*470})`,[-30,0,30].map(a=>G(`rotate(${a})`,L([[0,-40],[0,-90-ressort(q,0,20,6)]],"#fff",12))).join(""))}
 return cam(gel?1.1+.1*out((f-G0)/10):1.02,gel?mix(540,550,out((f-G0)/10)):540+3*sin(f*1.4),1120-(gel?30*out((f-G0)/10):0),h)+vignette(gel?.36:.2)},
// 10. Six heures du matin
six(f,n){const A=DV("v10")+SOUS.v10[1][0]-8;let c=(f-A-8)/26,ph=((c%1)+1)%1,l=f<A+8?0:ph<.35?io(ph/.35):ph<.55?1:ph<.9?1-io((ph-.55)/.35):0,u=f*.35;
 let h=decorRue(560,0,1).replaceAll("#8CCBEE","#5B6FA8").replaceAll("#EAF6EE","#F7B98A").replaceAll("#FFFBEA","#FFE0A8").replaceAll("#FFF3CF","#FFC890").replaceAll("#94C17A","#6E8F78").replaceAll("#A9CF8B","#7C9C80").replaceAll("#6FA35A","#4E7A58").replaceAll("#8CC06E","#639066").replaceAll("#83898A","#686C80").replaceAll("#DDD1B8","#B3A6A8").replaceAll("#EFE0BE","#C6B2AC").replaceAll("#E8A27C","#BE8272").replaceAll("#D98B6A","#B0705F").replaceAll("#9FBFA8","#8198A0").replaceAll("#C8D3DC","#9DA6C2").replaceAll("#5E7F92","#4B5E80");
 h+=Re(886,760,16,460,"#4A4358")+G(`translate(894 700) rotate(${n1(f<10?4*sin(f*2.4):0)})`,Re(-140,-62,280,124,"#141A15",20)+Re(-140,-62,280,124,"none",20,'stroke="#8C7A9A" stroke-width="8"')+`<text y="30" text-anchor="middle" font-family="Work Sans" font-weight="800" font-size="84" fill="#FF7A55">06:00</text>`);
 h+=G("translate(0 0)",Re(700,1190,460,150,"#8C7A86",8)+Re(684,1172,500,30,"#A392A0",8)+[0,1,2,3].map(i=>[0,1].map(j=>Re(712+i*112+(j%2)*40,1214+j*56,96,44,"#7D6C79",5)).join("")).join(""))+chatSur(1010,1176,.56,{o:.35+.4*(f>A+30),gx:-.8,lx:-.4,queue:sin(f/12)});
 h+=pigeon(800,1176,.95,{f,o:1,gx:-.75,gy:.1,bandeau:1,bec:l>.9||(f>A&&ph<.08)?.8:.1,a1:l>.9?50:0,a2:l>.9?100:10,tr:-6*l,acc:.25*Math.abs(sin(f/6))});
 h+=(l>.5&&f>A?St("M700 960q-20-14-40-4M694 1000h-46M704 1036q-22 6-34 22","#fff",9):"");
 h+=mam(400,1520,1.42,f,{marche:0,bandeau:1,leve:l,fache:l>.05&&l<.95&&f>A?1:0,bo:l>=.95?.35:0,flex:f<A?0:Math.max(0,1-Math.abs(ph-.02)*14)+Math.max(0,1-Math.abs(ph-1)*14),reg:.2,lean:(f<A?9*sin(f/7):0)+1.5*sin(f*2.4)*(l>.2&&l<.9?1:0)});
 if(f>A)for(let i=0;i<4;i++){const q=((f+i*5)%20)/20;h+=goutte(400+(i%2?1:-1)*(120+q*90),900-60*(i%3)+q*q*200+60,.8,(1-q)*seg(f,A,A+10),(i%2?-1:1)*50)}
 return cam(1.03+.05*f/n,540,1110,h)+vignette(.3,"#1B1B3A")+bandeau(f,9,A+4,"🏋️ Séance prévue aujourd'hui","Ta séance t'attend.",250)},
// 11. Le conteur se retourne
chat(f,n){const T1=DV("v11")+12,k=seg(f,T1,T1+8),w=Math.abs(cos(k*Math.PI)),v=parle("v11",f,DV("v11")),q=sin(f/13),z=cles(f,[[0,1.03],[T1,1.05],[T1+12,1.16],[n,1.24]]);
 let h=panorama(f+200,1)+toit(1)+El(540,1640,190,20,"#0003");
 h+=G(`translate(540 1640) scale(${n1(160*Math.max(.12,w))/100} 1.6)`,k<.5?chatDos({queue:q,ore:ressort(f,T1-10,12,5)}):chat({o:cligne(f,T1+30,T1+58)*.72,gx:0,gy:0,p:k>=1?v:{o:0},tr:v.o*3,b:.4,queue:q,souffle:sin(f/14)}));
 return cam(z,540,mix(1120,1220,seg(f,T1,n)),h)+vignette(.34,"#2A1838")},
// 12. À toi
fin(f,n){const v=parle("v12",f,DV("v12")),k=back(seg(f,DV("v12")+LV("v12")-6,DV("v12")+LV("v12")+4));let h=panorama(f+400,1)+toit(1)+El(540,1640,190,20,"#0003")+G("translate(540 1640) scale(1.6)",chat({o:cligne(f,40)*.85,b:.9*seg(f,6,14),p:v,tr:v.o*3+5*seg(f,DV("v12")+20,DV("v12")+30),queue:sin(f/13),lx:0,souffle:sin(f/14)}));
 return cam(mix(1.24,1.5,io(f/n)),540,mix(1220,1290,io(f/n)),h)+vignette(.36,"#2A1838")+(k>0?G(`translate(540 ${n1(mix(-260,400,k))})`,Re(-444,-122,900,262,"#0003",48)+Re(-450,-130,900,262,"#FFFDF7",48)+T(0,-34,64,"Raconte en commentaire",ENC,'text-anchor="middle"')+`<image href="/calosport-icon.svg" x="-182" y="14" width="84" height="84"/>`+T(-78,78,62,"Calosport",VERT)):"")}};
const plumeP=(f,f0)=>{let h="";const t=f-f0;if(t<0||t>40)return"";for(let i=0;i<7;i++)h+=G(`translate(${n1(700+rnd(i)*240-t*(4+rnd(i+2)*6))} ${n1(700+rnd(i+3)*300+t*(6+4*rnd(i))+14*sin(t/4+i))}) rotate(${t*9+i*40}) scale(.3)`,lundi(i),`opacity="${n1(1-seg(t,28,40))}"`);return h};
const bouffeeMam=(f,x,y)=>[0,1,2,3].map(i=>{const q=((f+i*3)%12)/12;return C(x-40-q*150,y-10-q*30,20*(1-q)+4,"#FFF7E6",`opacity="${n1(.8*(1-q))}"`)}).join("");
// Passage d'un tableau au suivant : la caméra file sur le côté (flou de mouvement), sauf quand on reste chez Alex ou sur le toit
const COUPE={saisons:1,jeudi:1,sort:1,fin:1},FILE=8;
function imageVille(F){ID=0;if(F!==F)return couverture();let i=0,f=F;while(i<PLAN.length-1&&f>=PLAN[i][1]*T0){f-=PLAN[i][1]*T0;i++}const [nom,d]=PLAN[i],n=d*T0;let h=VI[nom](f,n);
 if(i&&!COUPE[nom]&&f<FILE){const [m,e]=PLAN[i-1],k=io((f+1)/(FILE+1)),x=1080*(1-k),b=Math.round(70*sin(k*Math.PI));h=`<defs><filter id="fl" x="-.2" y="0" width="1.4" height="1"><feGaussianBlur stdDeviation="${b} 0"/></filter></defs><g filter="url(#fl)"><g transform="translate(${n1(x-1080)} 0)">${VI[m](e*T0-1,e*T0)}</g><g transform="translate(${n1(x)} 0)">${h}</g></g>`}
 return h+sous(f,...Object.keys(TEMPS.voix).filter(v=>TEMPS.voix[v][0]===nom))}
// Image de couverture (rendu.js … couverture)
function couverture(){let h=panorama(60)+Re(-300,1395,1680,900,"#83898A")+[0,1,2].map(i=>Re(-60+i*460,1700,250,22,"#F3EEDF",8)).join("");
 h+=mam(215,1560,1.42,3,{lean:6})+perso({x:850,y:1560-322*1.04,s:1.04,lean:2,tr:-3,mg:[850-140,1306],hg:{f:"poing",m:-1},cg:-1,md:[850+128,1306],hd:{f:"poing"},cd:1,pg:[788,1560],pd:[914,1560],visage:{o:1,souri:1,gx:-.4,gy:-.5},tete:{coiffe:"bandeau",o:1,j:.5,gx:-.7,gy:.1,lx:-.35,b:.7,m:{o:.6,w:1,s:1},joue:.6}});
 h+=El(540,1652,150,16,"#0003")+pigeon(540,1650,1.5,{o:1,a1:148,bandeau:1,bec:.3,joue:.7})+G(`translate(540 ${1650-308*1.5}) scale(.66)`,L([[-440,0],[440,0]],"#C9CEC9",20)+[-1,1].map(k=>volume(`M${k*372-26} -128h52v256h-52Z`,ROUGE,teinte(ROUGE,.68),-9,-6)+Re(k*416-16,-86,32,172,OR,6)+C(k*372,0,58,"#FFFDF7")+`<text x="${k*372}" y="22" text-anchor="middle" font-family="Work Sans" font-weight="800" font-size="60" fill="${ENC}">10</text>`).join(""));
 const ligne=(y,s,t,c="#fff",e="#141A15")=>{const w=mesure(t,s)+72;return Re(546-w/2,y-s*.76+9,w,s*1.5,"#0003",26)+Re(540-w/2,y-s*.76,w,s*1.5,c,26)+`<text x="540" y="${y+s*.35}" text-anchor="middle" font-family="Work Sans" font-weight="800" font-size="${s}" fill="${e}">${t}</text>`};
 return h+vignette(.18)+ligne(352,132,"Dans ma ville,")+ligne(524,132,"y'a un gars…",ROUGE,"#fff")}
