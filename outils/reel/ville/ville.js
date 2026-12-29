// Dessin animé « Dans ma ville », raconté par le chat. Outils et personnages : ../histoire/dessin.js et ../histoire/scenes.js. Durées et répliques : temps.json
const mesure=(()=>{const c=document.createElement("canvas").getContext("2d");return (t,s)=>{c.font=`800 ${s}px "Work Sans"`;return c.measureText(t).width}})();
// Sous-titre façon TikTok : [image où il apparaît, "ligne|ligne"], *mot* en couleur
const SOUS={};
function sous(f,...noms){let r="";for(const n of noms){const a=f-DV(n);if(a<SOUS[n][0][0]||a>LV(n)+9)continue;let q=null;for(const c of SOUS[n])if(a>=c[0])q=c;if(!q)continue;
 const s=q[2]||64,H=s*1.42,l=q[1].split("|"),k=.86+.14*back(seg(a-q[0],0,5)),y0=1530-(l.length-1)*H;let b="",t="";
 l.forEach((x,i)=>{const w=mesure(x.replaceAll("*",""),s)+52,y=y0+i*(H-6);b+=Re(-w/2,y-H/2,w,H,"#fff",20);t+=`<text y="${n1(y+s*.35)}" text-anchor="middle" font-family="Work Sans" font-weight="800" font-size="${s}" fill="#141A15">${x.split("*").map((m,j)=>j%2?`<tspan fill="${ROUGE}">${m}</tspan>`:m).join("")}</text>`});
 r+=G(`translate(540 1490) scale(${n1(k*100)/100}) translate(0 -1490)`,G("translate(5 8)",b.replaceAll('"#fff"','"#0003"'))+b+t)}return r}
// ---------- la ville ----------
const nuage=(x,y,s,o=.8)=>G(`translate(${n1(x)} ${y}) scale(${s})`,El(0,0,130,34,"#fff")+El(50,-30,76,38,"#fff")+El(-40,-20,60,30,"#fff"),`opacity="${o}"`);
function panorama(f,soir=0){let h=soir?fond("#5B4C8C","#F6A66B"):fond("#8CCBEE","#FFF1D0");h+=lueur("sv",760,soir?900:560,640,soir?"#FFD08A":"#FFF6DC",.95)+C(760,soir?900:560,96,soir?"#FFE2A8":"#FFFDF0");
 for(let i=0;i<4;i++)h+=nuage(((i*430+f*1.2)%1700)-250,300+(i%3)*130,.9+.2*(i%2),soir?.45:.85);
 h+=El(200,1080,620,240,soir?"#7C5E8E":"#A9CF8B")+El(980,1100,560,260,soir?"#6E5486":"#94C17A");
 const rang=(y,s,d,n,q)=>{let r="";for(let i=0;i<n;i++)r+=maison(d+i*436,[0,1,3,4][(i*q+1)%4],f,0);return G(`translate(0 ${n1(y-1330*s)}) scale(${s})`,r)};
 h+=rang(1150,.42,-120,7,3)+Re(-300,1140,1680,60,soir?"#6B5A78":"#8FB67A");
 // la salle de sport et le clocher
 h+=Re(700,870,30,40,"#B9AC92")+P("M690 872L715 780L740 872Z","#6B4A3A")+Re(690,870,50,230,"#EFE0BE");
 h+=rang(1390,.62,-90,5,1);
 h+=Re(-300,1380,1680,900,soir?"#5D5470":"#83898A")+Re(-300,1380,1680,14,soir?"#8A7C93":"#DDD1B8");
 if(soir)h=h.replaceAll("#5E7F92","#FFD98A").replaceAll("#E8A27C","#B87B78").replaceAll("#EFE0BE","#BDA7A6").replaceAll("#D98B6A","#A86C6B").replaceAll("#C8D3DC","#9C98B8");
 return h}
// Le toit où le chat est assis, au premier plan
const toit=(soir=0)=>{const a=soir?"#5A3140":"#9C4F3A",b=soir?"#4A2736":"#873F2D";let h=P("M-300 1920V1760L540 1600L1380 1760V2200H-300Z",a);for(let r=0;r<5;r++)for(let i=-1;i<17;i++){const x=i*76+(r%2)*38,y=1640+Math.abs(x-540)*.19+r*74;h+=St(`M${n1(x-38)} ${n1(y)}q38 44 76 0`,b,8)}return h+St("M-300 1758L540 1598L1380 1758",soir?"#7A4656":"#C06A50",26)+Re(860,1420,120,250,b)+Re(846,1400,148,34,soir?"#7A4656":"#C06A50",6)};
const chatDos=({queue=0,tr=0,ore=0}={})=>{const g="#7A8190",g2="#5D6372";return St(`M40-14C120 14 ${190+queue*20}-20 ${176+queue*26}-90S${206+queue*40}-170 ${196+queue*52}-190`,g2,30)+St(`M${192+queue*48}-176L${196+queue*52}-190`,"#E9E4D8",28)
 +volume("M-92 0C-112-110-66-192 0-192C66-192 112-110 92 0Q0 14-92 0Z",g,g2,-12,-6,[-150,-112,-74,-36].map(y=>St(`M-44 ${y}Q0 ${y+16} 44 ${y}`,g2,11)).join(""))
 +G(`translate(0 -220) rotate(${tr})`,[-1,1].map(k=>G(`scale(${k} 1) rotate(${k<0?-ore:0} 60 -60)`,volume("M22-70C36-104 62-122 82-122C92-92 96-58 88-20Z",g,g2,-5,-3))).join("")+volume("M-100 4C-104-52-60-80 0-80C60-80 104-52 100 4C98 50 54 78 0 78C-54 78-98 50-100 4Z",g,g2,-10,-8,[-40,-10,20].map(y=>St(`M-40 ${y}Q0 ${y+14} 40 ${y}`,g2,10)).join("")))};
// ---------- la mamie, version sportive ----------
const caddie=()=>volume("M-30-190H62L52-44H-14Z","#C8553D","#98391F",-8,0,St("M-30-150H60M-24-100H60","#E88A6A",7))+P("M-6-190C-10-240 10-256 22-236C34-262 58-240 46-190Z","#5E9C5A")+L([[34,-190],[64,-262]],"#E0B070",17)+C(4,-16,17,"#333",'stroke="#777" stroke-width="7"')+C(46,-16,17,"#333",'stroke="#777" stroke-width="7"');
function mam(x,y,s,f,{reg=1,bo=0,bandeau=0,leve=null,fache=0,marche=1,lunettes=1,lean=0,flex=0}={}){const a=f/4*Math.PI,p=k=>marche?[26*cos(a+k*Math.PI),-Math.max(0,sin(a+k*Math.PI))*16]:[k?16:-16,0],b=marche?Math.abs(sin(a))*5:-flex*26;let h="",hb="";h+=El(30,4,170,14,"#0002");
 for(const k of [0,1]){const q=p(k);h+=L([[k?10:-14,-90+flex*20],[q[0]+(k?10:-14)+flex*14*(k?1:-1),q[1]-50],[q[0]+(k?10:-14),q[1]-14]],"#D9A98A",17)+P(`M${n1(q[0]-26)} ${n1(q[1])}h54q4-20-18-22h-26q-12 4-10 22Z`,"#4A2F2A")}
 hb+=volume("M-70-70C-78-200-60-300-6-310C56-310 74-210 82-70Q0-50-70-70Z","#8A5C9C","#6B4279",-10,-6,St("M10-300L16-70","#6B4279",5)+[-250,-200,-150,-100].map(q=>C(24,q,6,OR)).join(""))+P("M-44-298Q4-262 52-296L46-262Q4-238-40-266Z","#E9C46A");
 const R0=reg*3;hb+=G(`translate(4 -372) rotate(${n1(R0+lean*.4)})`,C(-52,-34,34,"#E8E4DC")+(bandeau?G(`translate(-62 -26) rotate(${n1(10*sin(f/3))})`,P("M8-8C-30-20-54-6-82-14L-76 12C-50 4-26 20 8 10Z","#B8411F")+P("M8 0C-20 8-40 30-68 30L-56 50C-32 44-10 28 10 14Z",ROUGE)):"")+volume("M-60-14C-64-66-28-82 4-82C48-82 66-50 64-8C62 38 34 58 2 58C-34 58-58 30-60-14Z","#F0C3A0","#D9A07C",-7,-5)+P("M-66-14C-74-72-30-96 8-94C52-92 72-60 66-26C44-56 6-62-22-56C-46-50-58-34-66-14Z","#E8E4DC")+St("M-40-74Q0-92 44-70","#CFC9BE",5)
  +(bandeau?volume("M-66-30Q4-84 68-36L70-12Q4-58-64-8Z",ROUGE,"#A83C1E",-4,-5,St("M-68-20Q4-70 72-26",CREME,5)):"")
  +(lunettes?[4,44].map(k=>C(k,-6,18+bo*3,"#ffffffcc",'stroke="#6B4279" stroke-width="5"')+C(k+4*reg,-5,bo>.4?4.5:6,"#2B1A15")).join("")+L([[22,-6],[27,-6]],"#6B4279",5):"")+(fache?St(`M-12 ${-30-6*(1-fache)}L20-22M34-22L62 ${-30-6*(1-fache)}`,"#B9B2A6",8):"")+C(30,14,7,"#D9A07C")
  +(bo>.05?El(28,36+bo*4,11+3*bo,5+13*bo,"#6B1F1A")+El(28,42+bo*9,7,4*bo,"#E8766A"):fache?St("M10 36Q28 28 44 36","#8A3A2C",6):St("M8 30Q26 44 44 28","#8A3A2C",6))+C(-4,22,11,"#E8705A",`opacity="${.5+.3*bandeau}"`));
 if(leve===null)hb+=G(`translate(150 ${n1(b)})`,L([[-40,-232],[10,-60]],"#5B6670",9)+caddie())+volume(ruban([[10,-262],[50,-226],[104,-230]],0,1,t=>mix(44,34,t)),"#8A5C9C","#6B4279",-5,-5)+C(110,-231,17,"#F0C3A0");
 else{const Y=mix(-292,-548,leve),bras=k=>{const q=[[k*40+4,-262],[k*(104+16*leve)+4,mix(-236,-400,leve)],[k*(84+8*leve)+4,Y]];return volume(ruban(courbe(q[0],q[1],q[2]),0,1,t=>mix(42,30,t)),"#8A5C9C","#6B4279",-5,-5)+C(q[2][0],q[2][1],18,"#F0C3A0")};hb=bras(-1)+hb+G(`translate(-122 ${n1(Y+18)}) rotate(90) translate(0 -125)`,G("translate(-16 125) rotate(0) translate(0 0)",G("translate(0 -10) rotate(0)",caddie())))+bras(1)}
 return G(`translate(${n1(x)} ${n1(y)}) scale(${s})`,h+G(`translate(0 ${n1(-b)}) rotate(${n1(lean)})`,hb))}
// ---------- le pigeon ----------
function pigeon(x,y,s,{f=0,o=1,gx=0,gy=0,bec=0,a1=0,a2=a1,bandeau=0,acc=0,tr=0,dx=0,plume=0,joue=0}={}){const g="#94A0B5",g2="#717C94",A=acc*26,aile=(k,a)=>G(`translate(${k*56} ${-176+A}) rotate(${n1(-k*a)}) scale(${k} 1)`,volume("M-18-8C-30 50-22 120-2 156L10 138L18 150L26 126L34 132C40 80 34 20 18-8Z","#7E8AA2","#5F6A82",-5,-4,St("M-26 74Q6 88 40 72M-26 100Q6 114 40 98","#434C60",11)));
 let h=El(0,2,74,10,"#0003")+[-1,1].map(k=>L([[k*24,-52+A],[k*(26+acc*8),-22+A*.4],[k*24,-2]],"#E58A7A",9)+L([[k*24-15,0],[k*24,-3],[k*24+15,0]],"#E58A7A",7)).join("");
 const corps=volume(`M-68 ${-56+A}C-90 ${-136+A}-52 ${-214+A} 0 ${-214+A}C52 ${-214+A} 90 ${-136+A} 68 ${-56+A}Q0 ${-12+A}-68 ${-56+A}Z`,g,g2,-10,-7,El(0,-96+A,44,56,"#B4BECE")+P(`M-60 ${-206+A}H60V${-172+A}Q0 ${-134+A}-60 ${-172+A}Z`,"#4FA78F")+P(`M-60 ${-180+A}Q0 ${-142+A} 60 ${-180+A}V${-164+A}Q0 ${-124+A}-60 ${-164+A}Z`,"#8C6BB0"));
 h+=(a1<60?"":aile(-1,a1))+(a2<60?"":aile(1,a2))+corps+(a1<60?aile(-1,a1):"")+(a2<60?aile(1,a2):"");
 h+=G(`translate(${n1(dx)} ${n1(-238+A)}) rotate(${n1(tr)})`,(bandeau?G("translate(-44 -18)",P("M8-6C-20-16-40-4-62-12L-58 8C-36 2-18 14 8 8Z","#B8411F")+P("M6 0C-14 8-30 24-50 24L-42 40C-22 34-6 22 8 10Z",ROUGE)):"")+volume("M-50 4C-52-34-28-54 0-54C28-54 52-34 50 4C48 36 26 48 0 48C-26 48-48 36-50 4Z","#8996AD","#69758D",-6,-5,(joue?El(-32,16,11,7,"#E8705A",`opacity="${joue}"`)+El(32,16,11,7,"#E8705A",`opacity="${joue}"`):""))+oeil(-21,-6,17,19,o,gx,gy,{peau:"#8996AD",peau2:"#69758D",iris:"#E8863C",trait:"#2A2E36"})+oeil(21,-6,17,19,o,gx,gy,{peau:"#8996AD",peau2:"#69758D",iris:"#E8863C",trait:"#2A2E36"})
  +(bec>.05?P(`M-11 18L11 18L0 ${26+bec*24}Z`,"#7A3A34"):"")+P(`M-14 14Q0 2 14 14L${3+gx*4} ${n1(36-bec*12)}Q0 ${n1(40-bec*12)} ${-3+gx*4} ${n1(36-bec*12)}Z`,"#4A4650")+El(0,11,11,6,"#EDEBE6")+(bandeau?volume("M-51-18Q0-58 51-18L53 0Q0-38-53 0Z",ROUGE,"#A83C1E",-3,-5,St("M-54-8Q0-48 54-8",CREME,5)):""));
 return G(`translate(${n1(x)} ${n1(y)}) scale(${s})`,h)}
const plumes=(f,f0,x,y,n=9)=>{let h="";const t=f-f0;if(t<0||t>50)return"";for(let i=0;i<n;i++){const a=(-170+i*160/n)*R,q=out(t/16)*(120+90*rnd(i));h+=G(`translate(${n1(x+cos(a)*q+14*sin(t/5+i))} ${n1(y+sin(a)*q+t*t*.05)}) rotate(${n1(i*50+30*sin(t/6+i))}) scale(.8)`,volume("M0-34C14-20 14 16 0 34C-14 16-14-20 0-34Z","#AEB9CB","#7E8AA2",-3,0)+L([[0,-28],[0,40]],"#5F6A82",3),`opacity="${n1(1-seg(t,34,50))}"`)}return h};
// ---------- la rue ----------
function decorRue(v,f,sansChat=0){let h=fond("#8CCBEE","#EAF6EE")+lueur("so",820,500,620,"#FFF3CF",.95)+C(820,500,130,"#FFFBEA");
 for(let i=0;i<3;i++)h+=nuage(((i*520-f*2)%1560+1560)%1560-260,360+i*130,1,.75);
 for(let i=0;i<4;i++)h+=El(((i*420-v*.07)%1680+1680)%1680-240,1210,380,220,i%2?"#A9CF8B":"#94C17A");
 for(let i=0;i<5;i++)h+=maison(((i*470-v*.3)%2350+2350)%2350-560,sansChat&&i===2?1:i,f,1);
 for(let i=0;i<4;i++)h+=feuillu(((i*560-v*.55)%2240+2240)%2240-300,1400,1.25,i);
 h+=Re(-300,1330,1680,80,"#DDD1B8")+Re(-300,1398,1680,14,"#B9AC92")+Re(-300,1410,1680,800,"#83898A");for(let i=0;i<9;i++)h+=Re(((i*190-v)%1710+1710)%1710-300,1330,5,70,"#C6B99E");for(let i=0;i<4;i++)h+=Re(((i*500-v*1.1)%2000+2000)%2000-400,1660,230,20,"#F3EEDF",8);return h}
const traits=(f,n=7,y0=640,y1=1500,v=90,o=.5)=>[...Array(n).keys()].map(i=>{const y=mix(y0,y1,rnd(i)),x=1400-((f*v+rnd(i+3)*1700)%2100);return L([[x,y],[x+280,y]],"#fff",8,`opacity="${o}"`)}).join("");
const tete2=(x,y,peau,chev,f,cri=1)=>C(x,y,34,peau)+P(`M${x-36} ${y-4}C${x-40} ${y-46} ${x+40} ${y-46} ${x+36} ${y-4}Q${x} ${y-30} ${x-36} ${y-4}Z`,chev)+[-13,13].map(k=>C(x+k,y,10,"#fff")+C(x+k+3,y+2,5,"#2B1A15")).join("")+El(x,y+20,7,3+7*cri,"#6B1F1A");
const roue=(x,y,r,f)=>C(x,y,r,"#23282B")+C(x,y,r*.55,"#C9CEC9")+[0,72,144,216,288].map(a=>L([[x,y],[x+cos((a+f*30)*R)*r*.5,y+sin((a+f*30)*R)*r*.5]],"#8B9296",6)).join("");
function voiture(x,y,s,f,c="#E9C46A"){return G(`translate(${n1(x)} ${n1(y+2*sin(f*1.7))}) scale(${s})`,El(0,6,330,22,"#0003")+P("M-110-150C-60-236 90-236 150-150Z","#2F3B45")+tete2(40,-176,"#E9B48C","#3B2721",f)+P("M-110-150C-60-236 90-236 150-150L138-150C84-222-54-222-96-150Z",teinte(c,.8))+volume("M-310-50C-316-110-270-138-200-148H170C250-140 316-112 312-50Q310-24 280-24H-280Q-308-26-310-50Z",c,teinte(c,.7),0,-14,Re(-320,-92,640,12,"#fff",0,'opacity=".6"'))+C(292,-88,17,"#FFF6DC")+Re(-314,-100,20,30,ROUGE,5)+roue(-190,-34,52,f)+roue(190,-34,52,f))}
function bus(x,y,s,f){let h=El(0,8,560,26,"#0003")+volume("M-540-70V-440Q-540-490-490-490H490Q540-490 540-440V-70Q540-44 510-44H-510Q-540-44-540-70Z","#D9532F","#A83C1E",0,-14)+Re(-540,-190,1080,34,CREME);
 h+=[-440,-250,-60,130].map((q,i)=>Re(q,-430,160,170,"#BFE0EA",12)+tete2(q+80,-300,["#F2BE96","#CE9166","#E9B48C","#8A5A3C"][i],["#3B2721","#2B2029","#C9A24E","#1E1714"][i],f)+Re(q,-262,160,40,"#D9532F")).join("")+Re(330,-430,170,260,"#BFE0EA",12)+tete2(420,-300,"#E9B48C","#5B5B5B",f)+P("M380-344Q420-376 462-344L466-332H376Z","#26324A")+Re(-200,-480,300,42,"#1C231D",8)+`<text x="-50" y="-448" text-anchor="middle" font-family="Work Sans" font-weight="700" font-size="32" fill="#FFD98A">12 · Centre-ville</text>`;
 return G(`translate(${n1(x)} ${n1(y+2.5*sin(f*1.3))}) scale(${s})`,h+C(520,-110,18,"#FFF6DC")+roue(-330,-40,58,f)+roue(330,-40,58,f))}
// ---------- le calendrier et la chambre ----------
const MOIS=[["4","janvier"],["1er","février"],["1er","mars"],["5","avril"],["3","mai"],["7","juin"],["5","juillet"],["2","août"],["6","septembre"],["4","octobre"],["1er","novembre"],["6","décembre"],["3","janvier"],["7","février"],["6","mars"],["3","avril"],["1er","mai"],["5","juin"]];   // que des lundis (2027 puis 2028)
const feuille=(jour,n,m,c=ROUGE)=>Re(-130,0,260,330,"#FFFDF7",8)+Re(-130,0,260,84,c,8)+`<g text-anchor="middle"><text y="60" font-family="Work Sans" font-weight="800" font-size="56" fill="#fff">${jour}</text><text y="226" font-family="Fraunces" font-weight="800" font-size="${n.length>2?104:150}" fill="${ENC}">${n}</text><text y="294" font-family="Work Sans" font-weight="600" font-size="42" fill="#5D6B60">${m}</text></g>`;
const calendrier=(x,y,s,page,r=0)=>G(`translate(${x} ${y}) rotate(${n1(r)}) scale(${s})`,Re(-136,8,280,346,"#0003",12)+Re(-124,20,248,330,"#E4DCCA",8)+page+[-70,70].map(k=>Re(k-8,-22,16,44,"#5B6670",8)).join("")+L([[-70,-22],[0,-80],[70,-22]],"#5B6670",6)+C(0,-82,9,"#8B9296"));
const envol=(t,x,y,s,page,i)=>{if(t<0||t>16)return"";const u=t/16;return G(`translate(${n1(x-u*(520+140*rnd(i)))} ${n1(y+260*u*u-220*u*rnd(i+4)+u*500*rnd(i+8))}) rotate(${n1(-u*(150+120*rnd(i+2)))}) scale(${n1(s*(1-.3*u)*100)/100} ${n1(s*(1-.3*u)*cos(u*7)*100)/100})`,page)};
// fenêtre avec la saison derrière : m = numéro du mois (0 à 11)
function fenetre(f,m,ouverte=0,dedans=""){const s=[0,0,1,1,1,2,2,2,3,3,3,0][m%12],X=80,Y=500,W=330,H=470;let h=Re(X,Y,W,H,["#BFD3E2","#BFE3F2","#8CCBEE","#E9C9A0"][s])+El(X+80,Y+H,240,150,["#F4F7F8","#94C17A","#8CB65F","#C9A15A"][s])+El(X+290,Y+H+20,200,170,["#E6EDF0","#A9CF8B","#7FAA54","#B98C48"][s]);
 h+=G("translate(250 960) scale(.95)",arbre(0,0,1)+(s?[[-70,-250,60],[40,-300,76],[-20,-340,66],[70,-220,48]].map(q=>C(q[0],q[1],q[2],["","#F3C4D2","#5E9C4A","#D9822F"][s])+C(q[0]-12,q[1]-14,q[2]*.6,["","#F9DCE4","#78B45F","#E9A046"][s])).join(""):""));
 if(s!==2)for(let i=0;i<14;i++){const y=(rnd(i)*H+f*9)%H;h+=C(X+rnd(i+5)*W+10*sin(f/6+i),Y+y,6,["#fff","#F9DCE4","","#C96F2A"][s])}
 h=`<clipPath id="fe"><rect x="${X}" y="${Y}" width="${W}" height="${H}"/></clipPath><g clip-path="url(#fe)">${h}</g>`+dedans;
 const b=Re(X-13,Y-13,W+26,H+26,"none",8,'stroke="#F6EBD4" stroke-width="26"');
 const bat=(k)=>{const w=165*(1-ouverte*.82),x=k<0?X:X+W-w,sk=ouverte*46;const d=k<0?`M${x} ${Y}L${n1(x+w)} ${n1(Y-sk)}V${n1(Y+H+sk)}L${x} ${Y+H}Z`:`M${X+W} ${Y}L${n1(X+W-w)} ${n1(Y-sk)}V${n1(Y+H+sk)}L${X+W} ${Y+H}Z`;return P(d,"#ffffff",`fill-opacity=".14" stroke="#F6EBD4" stroke-width="16" stroke-linejoin="round"`)};
 return ouverte>.02?h+b+bat(-1)+bat(1):h.replace(dedans,"")+b+L([[X+W/2,Y],[X+W/2,Y+H]],"#F6EBD4",14)+L([[X,Y+200],[X+W,Y+200]],"#F6EBD4",12)+Re(X-30,Y+H+10,W+60,26,"#F6EBD4",6)}
const toile=(k,pts,w=4)=>{if(k<=0)return"";const [a,b,c]=pts,m=(u,v,t)=>[mix(u[0],v[0],t),mix(u[1],v[1],t)];let h="";for(let i=0;i<=4;i++)h+=L([a,m(b,c,i/4)],"#fff",w*.8);for(const t of [.3,.52,.74,.94])h+=St("M"+[0,1,2,3,4].map(i=>{const q=m(a,m(b,c,i/4),t);return n1(q[0])+" "+n1(q[1])}).join("L"),"#fff",w*.7);return `<g opacity="${n1(k*.8)}">${h}</g>`};
const araignee=(x,y0,y,f)=>L([[x,y0],[x,y]],"#fff",3,'opacity=".8"')+G(`translate(${n1(x)} ${n1(y)}) rotate(${n1(5*sin(f/7))})`,[-1,1].map(k=>[0,1,2].map(i=>St(`M${k*12} ${i*7-4}q${k*20} ${-14+i*10} ${k*30} ${4+i*12}`,"#2A2E36",4)).join("")).join("")+C(0,6,20,"#3A3F4A")+[-7,7].map(k=>C(k,2,7,"#fff")+C(k,4,3,"#17120F")).join(""));
const mur=f=>SC.coin(f).replaceAll("#DDBF93","#A9C9BB").replaceAll("#D3B184","#9DBFB0").replaceAll("#CDBB97","#C9BEA2");
// Alex planté devant son calendrier. o : {page, mois, toile, tete, corps}
function chambre(f,o){const re=sin(f/13)*3;let h=mur(f).replace(/$/,"")+fenetre(f,o.mois||0,o.ouverte||0,o.dehors||"")+calendrier(800,560,1.12,o.page,o.rc||0)+(o.apres||"");
 h+=El(520,1508,190,20,"#0003");const E=[452+(o.dx||0),0];
 h+=perso({x:452+(o.dx||0),y:1500-322*1.24+re+(o.dy||0),s:1.24,lean:2+(o.lean||0),tr:(o.tr||0)-4,mg:[452-128+(o.dx||0),1196+re],hg:{f:"poing",m:-1},cg:-1,md:o.md||[720,955+re],hd:{f:"plat",a:o.ah??-26,m:-1},cd:1,long:1.12,pg:[380,1500],pd:[528,1500],visage:{o:1,souri:1,gx:.4,gy:-.4},tete:Object.assign({coiffe:"bandeau",o:cligne(f,34,90),j:.55,gx:.75,gy:-.15,lx:.42,b:.75,m:{o:.5,w:1,s:1},joue:.55,vent:0,pans:0},o.tete)});
 if(o.toile)h+=toile(o.toile,[[560,1085],[708,985],[540,1330]])+toile(o.toile*.9,[[330,1090],[262,1000],[330,900]],3);
 return h+(o.devant||"")}
