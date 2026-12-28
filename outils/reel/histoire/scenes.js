// Les scènes, dans l'ordre. T0 = images par temps (musique à 106 à la minute). Durées en temps.
const T0=17,PLAN=[["nuit",5],["course",5],["pluie",6],["canape",5],["toux",4],["regard",2],["yeux",2],["soupir",2],["enfile",2],["squat",4],["tel",6]];
const DUREE=PLAN.reduce((a,p)=>a+p[1]*T0,0);
const cligne=(f,...q)=>q.some(k=>f>=k&&f<k+4)?0:1;
const fond=(a,b)=>`<defs><linearGradient id="fd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>`+Re(-200,-200,1480,2320,"url(#fd)");
const cam=(z,x,y,h)=>G(`translate(540 960) scale(${z}) translate(${-x} ${-y})`,h);
function feu(x,y,f,d,c,r=260){const t=(f-d)/34;if(t<0||t>1)return t<0&&t>-.3?L([[x,y+(-t)*1500],[x,y+(-t)*1500+70]],c,8,'opacity=".7"'):"";let h=C(x,y,r*1.2*out(t),c,`opacity="${.16*(1-t)}"`);
 for(let i=0;i<18;i++){const a=i*20*R,q=r*out(t)*(i%2?1:.68),k=Math.max(0,q-90*(1-t)-14),g=60*t*t;h+=L([[x+cos(a)*k,y+sin(a)*k+g],[x+cos(a)*q,y+sin(a)*q+g]],i%3?c:CREME,11*(1-t)+2,`opacity="${1-t*t}"`)}return h}
const arbre=(x,y,s)=>G(`translate(${x} ${y}) scale(${s})`,L([[0,0],[0,-230]],"#6B4A3A",26)+L([[0,-130],[-70,-220]],"#6B4A3A",14)+L([[0,-160],[66,-260]],"#6B4A3A",14)+L([[0,-220],[-30,-320]],"#6B4A3A",12)+L([[-40,-180],[-90,-190]],"#6B4A3A",9)+L([[38,-214],[86,-220]],"#6B4A3A",9));
const plante=(x,y,s=1)=>G(`translate(${x} ${y}) scale(${s})`,[-60,-34,-10,16,40,64].map((a,i)=>G(`rotate(${a})`,P("M0 0C-34-80-24-170 0-220C24-170 34-80 0 0Z",i%2?"#2E6B49":"#3C8058"))).join("")+P("M-62-10L62-10L46 96L-46 96Z","#B8623C")+Re(-70,-20,140,28,"#CC7448",8));
const SC={
nuit(f,n){let h=fond("#0E1A30","#3A3F6B");for(let i=0;i<40;i++)h+=C(rnd(i)*1080,rnd(i+50)*900,1.5+rnd(i+9)*2.5,"#fff",`opacity="${.3+.5*rnd(i+f/9|0)}"`);
 h+=feu(250,520,f,-10,OR,300)+feu(840,400,f,6,"#EF7A5A",270)+feu(520,330,f,24,"#7CCB88",300)+feu(200,300,f,42,"#8FB8E8",250)+feu(880,640,f,50,OR,280)+feu(480,440,f,62,"#EF7A5A",320);
 for(let i=0;i<11;i++){const x=i*105-30,H=240+rnd(i+3)*330,w=112;h+=Re(x,1300-H,w,H+400,i%2?"#1A2440":"#202B4C");for(let a=0;a<3;a++)for(let b=0;b<8;b++)if(rnd(i*31+a*7+b)>.5)h+=Re(x+17+a*30,1330-H+b*52,16,24,"#F0C877",2,'opacity=".8"')}
 h+=`<g transform="translate(0 110)">`;const lev=back(seg(f,2,16)),sa=Math.abs(sin(f/T0*Math.PI))*12,vx=mix(700,770,lev),vy=mix(1130,850,lev)-sa;
 h+=perso({x:500,y:1430-sa,s:1.3,lean:2*sin(f/11),tr:4*sin(f/11),mg:[290,1392-sa],md:[vx,vy],cg:1,cd:-1,haut:"#8C2F3B",jambes:false,motif:Re(-84,-150,168,24,OR,0)+Re(-84,-112,168,12,CREME,0),
  tete:{o:cligne(f,40),gx:.25,gy:-.25,b:.7,m:f>8&&f<62?(Math.floor(f/5)%2?"grand":"sourire"):"grand",coiffe:"fete",joue:.8}});
 h+=G(`translate(${vx} ${vy}) rotate(${14+4*sin(f/6)})`,P("M-20-150L22-150L15-40Q0-22-14-40Z","#FFF4D2",'opacity=".45"')+P("M-17-118L19-118L14-42Q0-26-13-42Z",OR)+L([[0,-32],[0,34]],"#fff",7)+El(0,36,28,7,"#fff")+[0,1,2,3].map(i=>C(-6+i*4,-50-((f*2+i*19)%66),4,"#fff")).join(""))+C(vx,vy,40,PEAU);
 h+=Re(-20,1400,1120,36,"#121A2C",10);for(let i=0;i<14;i++)h+=Re(i*84-6,1430,16,520,"#121A2C");h+=Re(-20,1760,1120,30,"#121A2C");
 let g="M-20 1330";for(let i=0;i<4;i++)g+=`q140 120 280 0`;h+=St(g,"#0B1120",6);for(let i=0;i<16;i++){const u=(i%4+.5)/4,X=-20+(Math.floor(i/4)+u)*280,Y=1330+240*u*(1-u)*1;h+=C(X,Y+10,24,[OR,"#EF7A5A","#7CCB88"][i%3],`opacity="${(i+Math.floor(f/8))%2?.35:.15}"`)+C(X,Y+10,12,[OR,"#EF7A5A","#7CCB88"][i%3])}
 h+=G("translate(885 1404) scale(1.12)",chat({o:f>58?.62:.45,gx:f<30?.2:f<56?-.95:0,gy:f<56&&f>=30?-.3:0,coiffe:"fete",queue:sin(f/12)}));
 for(let i=0;i<34;i++){const x=rnd(i)*1080+30*sin(f/14+i),y=(rnd(i+77)*2000+f*(6+4*rnd(i+5)))%2000-40;h+=G(`translate(${x} ${y}) rotate(${f*8+i*50})`,Re(-9,-5,18,10,[OR,"#EF7A5A","#7CCB88","#8FB8E8"][i%4],2))}
 h+="</g>"+bulle(70,400,690,238,["Cette année,","je m'y mets !"],88,400,735,back(seg(f,3,12)));
 return cam(mix(1.08,1,out(f/20)),540,960,h)+date("31 décembre, 23 h 59",f+9)},
course(f,n){const v=f*30;let h=fond("#FFD9A0","#FFF1D6")+C(800,520,150,"#FFF6DF")+C(800,520,230,"#FFF6DF",'opacity=".4"');
 for(let i=0;i<4;i++)h+=El(((i*420-v*.12)%1680+1680)%1680-240,1210,380,220,i%2?"#C9D3A6":"#B5C598");
 for(let i=0;i<5;i++){const x=((i*470-v*.62)%2350+2350)%2350-560,c=["#E8A27C","#EFE0BE","#9FBFA8","#D98B6A","#C8D3DC"][i],y=1330,H=520+60*(i%3);h+=Re(x,y-H,400,H,c)+P(`M${x-30} ${y-H}L${x+200} ${y-H-170}L${x+430} ${y-H}Z`,["#8E4A35","#6B4A3A","#4F5D57"][i%3])+Re(x+150,y-200,100,200,"#5B3B2E",8)+C(x+230,y-100,7,OR);
  for(const q of [50,250])h+=Re(x+q,y-H+90,100,130,"#5E7F92",6,'stroke="#FBF6EA" stroke-width="12"')+L([[x+q+50,y-H+90],[x+q+50,y-H+220]],"#FBF6EA",7);
  if(i===2)h+=`<clipPath id="fc"><rect x="${x+256}" y="${y-H+40}" width="88" height="174"/></clipPath><g clip-path="url(#fc)">`+G(`translate(${x+300} ${y-H+240}) scale(.46)`,chat({o:.6,gx:cl((400-x-300)/260,-1,1)}))+"</g>"}
 for(let i=0;i<4;i++)h+=arbre(((i*560-v*.9)%2240+2240)%2240-300,1400,1.25);
 h+=Re(-200,1330,1480,80,"#D9CDB4")+Re(-200,1400,1480,700,"#8A8F8C");for(let i=0;i<6;i++)h+=Re(((i*330-v)%1980+1980)%1980-330,1560,170,20,"#F3EEDF",8);
 for(let i=0;i<7;i++){const y=700+rnd(i)*640,x=1300-((f*62+rnd(i+3)*1500)%1900);h+=L([[x,y],[x+190,y]],"#fff",9,'opacity=".65"')}
 const a=f/5.4*Math.PI,sa=Math.abs(sin(a))*46,X=mix(-260,500,out(f/18))+(f>n-13?((f-n+13)/13)**2*900:0),Y=1100-sa;
 const pied=q=>{const c=cos(q),z=sin(q);return [X+30+c*195,Y+(z>0?250-90*z*z:262-8*Math.abs(c))-(c<-.2?70*-c:0)]};
 const mn=q=>[X+60+165*cos(q),Y-95-50*Math.max(0,cos(q))+30*sin(q)];
 h+=El(X+20,1392,170-sa,20,"#0002");
 const tmp=perso({x:X,y:Y,s:1.12,lean:13,w:24,tr:-6+5*sin(a*2),ordre:"profil",mg:mn(a),md:mn(a+Math.PI),cg:-1,cd:-1,pg:pied(a+Math.PI),pd:pied(a),gg:-1,gd:-1,dir:[-1,-1],rp:[-8+38*cl(-cos(a+Math.PI)),-8+38*cl(-cos(a))],haut:"#2FA36B",bas:"#26324A",court:true,cou:14,
  visage:{o:1,gx:-.4,souri:1},motif:P("M-60-120L60-150L60-124L-60-94Z","#DFF25E"),tete:{o:1,gx:.6,b:.9,bi:-.4,m:"grand",lx:.9,coiffe:"bandeau",joue:.9}});
 h+=tmp;for(let i=0;i<4;i++){const q=((f+i*7)%20)/20;h+=P("M0-16C12 0 12 14 0 14C-12 14-12 0 0-16Z","#7FC4E8",`transform="translate(${X-90-q*230} ${Y-420-60*sin(q*3+i)}) rotate(70)" opacity="${1-q}"`)}
 for(let i=0;i<3;i++){const q=((f+i*4)%12)/12;h+=C(X-90-q*190,1380-q*30,34*(1-q)+8,"#fff",`opacity="${.6*(1-q)}"`)}
 return cam(1.06,540+4*sin(f*1.1),960,h)+date("1er janvier",f)},
pluie(f,n){const ouv=out(seg(f,12,24))*(1-io(seg(f,76,92)));let h=fond("#3E5C5A","#2F4746");
 for(let r=0;r<26;r++)for(let c=0;c<8;c++)if(rnd(r*9+c)>.72)h+=Re(c*150-(r%2)*75,r*56+10,138,44,"#496A66",6);
 const X=300,Y=640,W=480,H=800;h+=Re(X-44,Y-44,W+88,H+44,"#E9E1CF",12)+Re(X,Y,W,H,"#F2B866");
 h+=`<clipPath id="po"><rect x="${X}" y="${Y}" width="${W}" height="${H}"/></clipPath><g clip-path="url(#po)">`+Re(X,Y,W,H,"#E9A552")+Re(X+290,Y+90,150,190,"#C97F3C",8)+Re(X+306,Y+106,118,158,"#F7D79A")+Re(X,Y+660,W,140,"#A8693A");
 const vu=f>30, choc=f>34, can=f>50&&f<74, px=seg(f,48,76);
 h+=perso({x:555,y:1146,s:.8,lean:choc?-2:3,tr:can?6*mix(-1,1,px):choc?-3:0,mg:[445,choc?1150:1085],md:[mix(665,660,seg(f,30,38)),choc?1150:1085],cg:1,cd:-1,pg:[526,1398],pd:[592,1398],haut:"#2FA36B",bas:"#26324A",court:true,motif:P("M-92-120L92-150L92-124L-92-94Z","#DFF25E"),
  tete:{o:can?.9:choc?(f>78?.45:.75):cligne(f,99),gx:can?mix(-1,1,px):0,gy:can?.8:choc&&f<50?-.8:0,b:choc?-.2:.9,bi:choc?.8:0,m:choc?(can?"o":"plat"):"grand",coiffe:"bandeau",joue:choc?.25:.8}})+Re(X,Y,W,H,"#1E2C38",0,`opacity="${.1*ouv}"`)+"</g>";
 const pw=W*mix(1,.12,ouv),sk=ouv*60;h+=P(`M${X} ${Y}L${X+pw} ${Y+sk*.6}L${X+pw} ${Y+H-sk*.6}L${X} ${Y+H}Z`,"#A33B2A")+(ouv<.5?`<g opacity="${1-ouv*2}">`+Re(X+pw*.14,Y+70,pw*.72,250,"#8A2F21",14)+Re(X+pw*.14,Y+380,pw*.72,330,"#8A2F21",14)+"</g>":"")+C(X+pw*.88,Y+430,17,OR);
 h+=Re(868,880,110,84,"#E9E1CF",12)+T(923,940,52,"24",ENC,'text-anchor="middle"')+P("M250 560L830 560L890 480L190 480Z","#24403A")+Re(190,470,700,18,"#1B302B");
 h+=Re(220,1440,640,60,"#B9B09C",6)+Re(150,1498,780,66,"#CFC6B2",6)+Re(-200,1560,1480,700,"#38484C")+El(480,1690,620,92,"#6E93A3")+El(440,1676,520,62,"#83A9B8");
 for(let i=0;i<9;i++){const q=((f+i*5)%18)/18;h+=El(60+rnd(i+Math.floor((f+i*5)/18)*13)*900,1650+rnd(i*3+Math.floor((f+i*5)/18))*76,60*q,16*q,"none",`stroke="#D7E8EE" stroke-width="5" opacity="${1-q}"`)}
 // le canard, ravi, sous son parapluie
 const dx=mix(-190,1290,seg(f,38,88)),dy=1680+7*sin(f/4);h+=G(`translate(${dx} ${dy}) rotate(${4*sin(f/5)}) scale(1.25)`,L([[-6,-70],[-6,-210]],"#5B3B2E",9)+P("M-120-200Q-6-330 108-200Q80-222 52-200Q24-222-6-200Q-36-222-64-200Q-92-222-120-200Z",ROUGE)+P("M-64-200Q-52-290-6-265Q42-290 52-200Q24-222-6-200Q-36-222-64-200Z",OR)
  +P("M-96-40C-120-70-104-80-84-62C-40-50-10-66 20-70L60-30C60 10 20 20-20 20C-70 20-96-4-96-40Z","#F7D04E")+C(44,-82,42,"#F7D04E")+P("M80-92L122-80L80-66Z","#E8833A")+C(56,-92,7,ENC)+P("M-60-30Q-20-50 10-24Q-20 4-60-30Z","#E3B636")+St("M34-66Q46-56 58-66",ENC,5));
 for(let i=0;i<95;i++){const v=62+rnd(i)*30,y=((rnd(i+200)*2300+f*v)%2300)-200,x=rnd(i+100)*1200-(y*.1),l=70+60*rnd(i+4);h+=L([[x,y],[x-l*.1,y+l]],"#CFE4EC",rnd(i)>.7?7:4,`opacity="${.35+.35*rnd(i+8)}"`)}
 h+=Re(-200,-200,1480,2320,"#1B2F3A",0,'opacity=".12"');
 return cam(mix(1.0,1.1,io(f/n)),540,mix(960,980,f/n),h)+date("4 janvier",f)},
salon(f,o={}){let h=Re(-1500,-400,4600,1900,"#D8B98C");for(let i=0;i<26;i++)h+=Re(-1480+i*170,-400,14,1810,"#D0AE7F");
 h+=Re(-1500,1360,4600,40,"#F2E7CF")+Re(-1500,1400,4600,900,"#8C5A3C")+[1480,1570,1680].map(y=>Re(-1500,y,4600,6,"#7A4C31")).join("");
 h+=Re(90,470,330,400,"#F7EEDB",10,'stroke="#8C5A3C" stroke-width="18"')+P("M110 850L210 640L280 760L330 690L400 850Z","#5E8C6A")+C(320,570,36,ROUGE);
 h+=Re(640,440,330,460,"#5F7C95",10,'stroke="#F2E7CF" stroke-width="26"')+L([[805,440],[805,900]],"#F2E7CF",14)+L([[640,660],[970,660]],"#F2E7CF",14);for(let i=0;i<9;i++){const y=(rnd(i)*400+f*16)%430;h+=L([[660+rnd(i+4)*290,450+y],[656+rnd(i+4)*290,450+Math.min(y+34,440)]],"#C6DAE6",5)}
 h+=El(500,1610,680,96,"#C9604155")+Re(20,960,1000,330,"#2E6B57",70)+Re(60,1200,920,210,"#38806A",40)+Re(-30,1080,170,360,"#275C4B",60)+Re(930,1080,170,360,"#275C4B",60)+Re(40,1430,50,60,"#5B3B2E")+Re(980,1430,50,60,"#5B3B2E");
 const re=sin(f/14)*7,so=o.soupir||0;
 h+=El(230,1120,110,60,OR,'transform="rotate(-24 230 1120)"');
 h+=perso({x:560,y:1215,s:1.06,lean:-62,tr:44,w:52,cou:4,ordre:"derriere",jambes:false,haut:"#7B6FA0",motif:Re(-74,-150,148,22,"#9A8FC0")+Re(-70,-90,140,22,"#9A8FC0"),tete:Object.assign({coiffe:"couronne",miettes:1,cr:6,joue:.35},o.tete)});
 h+=P(`M480 ${1130+re}C600 ${1060+re} 760 ${1090+re} 960 1130Q1010 1240 970 1330L480 1340Q440 1230 480 ${1130+re}Z`,"#C96041")+P(`M560 ${1100+re}L620 ${1086+re}L600 1338L530 1338Z`,"#E2805C")+P(`M720 ${1090+re}L780 ${1094+re}L770 1336L700 1336Z`,"#E2805C");
 // bras : part de galette vers la bouche
 const mb=o.main||[430,1190];const [q,z]=ik([478,1165],mb,112,112,-1);h+=L([[478,1165],q,z],"#6C6192",56)+G(`translate(${z[0]} ${z[1]-14}) rotate(${o.rg??-20})`,P("M-20 0L90-34L96 26Z","#D9973F")+P("M-20 0L90-34L92-16Z","#F0BC63"))+C(z[0],z[1],33,PEAU);
 h+=G(`translate(790 ${1098+re}) scale(.92)`,chat(Object.assign({o:.4,queue:sin(f/16)},o.chat)));
 // table basse et galette
 h+=Re(250,1560,560,34,"#6B4029",14)+Re(300,1590,30,150,"#5B3522")+Re(730,1590,30,150,"#5B3522")+El(520,1552,190,34,"#F7EEDB")+P("M370 1540Q520 1590 640 1552L520 1520L560 1480Q400 1476 370 1540Z","#D9973F")+P("M370 1528Q520 1576 640 1540L520 1508L560 1468Q400 1464 370 1528Z","#F0BC63")+[[420,1520],[470,1500],[480,1535]].map(p=>L([p,[p[0]+36,p[1]-8]],"#C98330",6)).join("");
 return h},
canape(f,n){const cr=((f%26)<13),mg=io(seg(f%44,4,16))*(1-io(seg(f%44,24,36)));let h=SC.salon(f,{main:[mix(400,338,mg),mix(1230,1100,mg)],rg:mix(-20,-150,mg),tete:{o:.42,gx:.7,gy:.3,b:-.2,m:mg>.6?"o":"mache"}});
 // lueur de la télé
 h+=Re(-1500,-400,4600,2700,"#8FB8E8",0,`opacity="${.06+.05*rnd(Math.floor(f/5))}"`);
 return cam(mix(1.02,1.18,io(f/n)),mix(540,500,io(f/n)),mix(960,1080,io(f/n)),h)+date("6 janvier",f)},
coin(f){return Re(-200,-200,1480,1560,"#D8B98C")+[0,1,2,3,4,5,6,7].map(i=>Re(-60+i*170,-200,14,1500,"#D0AE7F")).join("")+Re(-200,1230,1480,70,"#F2E7CF")+Re(-200,1300,1480,900,"#8C5A3C")+[1420,1580,1780].map(y=>Re(-200,y,1480,8,"#7A4C31")).join("")+plante(900,1240,2.1)+El(500,1500,460,50,"#0003")},
paire(f,v,sale,{dy=0,sq=1,kx=0}={}){const t=G(`translate(640 ${1410+dy}) scale(1.35 ${1.35*(2-sq)})`,basket({...v,m:(v.m2||0)},sale,1)),u=G(`translate(${430+kx} ${1510+dy}) scale(1.62 ${1.62*sq})`,basket(v,sale));return t+u},
toux(f,n){const rv=seg(f,14,24),t1=[34,46].map(k=>f>=k&&f<k+9?sin((f-k)/9*Math.PI):0),m=Math.max(...t1),fin=f>56;let h=SC.coin(f);
 // toile d'araignée et araignée
 h+=[[0,0],[1,0],[2,0]].map((_,i)=>St(`M${690+i*36} ${1130-i*0}Q${770} ${1050+i*50} 860 ${980+i*66}`,"#fff",4,'opacity=".7"')).join("")+L([[690,1130],[870,960]],"#fff",4,'opacity=".7"')+L([[760,1130],[870,960]],"#fff",4,'opacity=".6"');
 const ay=mix(860,980,io(seg(f,0,16)))-(m>0||f>34?500*io(seg(f,34,44)):0);h+=L([[250,-200],[250,ay]],"#fff",4,'opacity=".7"')+G(`translate(250 ${ay})`,[-1,1].map(k=>[0,1,2].map(i=>St(`M0 0Q${k*40} ${-30+i*20} ${k*52} ${10+i*18}`,ENC,6)).join("")).join("")+C(0,0,26,ENC)+C(-8,2,7,"#fff")+C(9,2,7,"#fff")+C(-7,3,3,ENC)+C(8,3,3,ENC));
 h+=SC.paire(f,{o:m>.2?0:rv*(fin?1:.6)*cligne(f,28),gx:fin?1:f>24?-.2:0,gy:fin?-.7:0,m:m*.9,m2:0,tri:0},1-.45*seg(f,34,56),{sq:1+.05*m,kx:-m*18});
 for(const k of [34,46])if(f>=k)for(let i=0;i<9;i++){const q=cl((f-k)/22);if(q<1){const a=(150+i*9)*R;h+=C(120-q*230*(-cos(a))*1.1+rnd(i)*40,1400+sin(a)*-0-q*(140+rnd(i+k)*260),(24+40*q)*(.6+rnd(i+2)*.6),"#CFC6B6",`opacity="${.85*(1-q)}"`)}}
 for(const k of [34,46])if(f>=k&&f<k+24)for(let i=0;i<8;i++){const q=(f-k)/24;h+=C(330+rnd(i+k)*420,1150-q*200*rnd(i+9)-60,(14+30*q)*(.6+rnd(i)),"#CFC6B6",`opacity="${.7*(1-q)}"`)}
 h+=bulle(230,760,600,200,["Hum hum…"],84,330,1130,back(seg(f,46,55)));
 return cam(mix(1.12,1,io(f/16)),mix(500,540,io(f/16)),mix(1180,1000,io(f/16)),h)},
regard(f,n){const g=io(seg(f,10,15));let h=SC.salon(f+85,{main:[mix(338,345,g),mix(1100,1165,g)],rg:-150,tete:{o:f<8?.42:1,gx:g*.95,gy:g*.6,b:g*.8,m:f<10?"mache":"o"},chat:{o:f>14?.8:.4,gx:g*.9,gy:g*.4}});return cam(1.95,mix(470,500,g),1010,h)},
yeux(f,n){const k=io(seg(f,0,10));let h=SC.coin(f)+SC.paire(f,{o:cligne(f,16),gx:.55,gy:-.8,pup:.72,brille:1,tri:1},.5,{dy:3*sin(f*1.2)});return cam(mix(1.25,1.42,f/n),mix(500,455,k),1240,h)},
soupir(f,n){const q=seg(f,4,15);let h=SC.salon(f+120,{main:[mix(345,390,io(q)),mix(1165,1240,io(q))],rg:-60,tete:{o:f<16?mix(.8,0,out(q)):.85,gx:.9,gy:.5,b:f<16?0:.4,bi:.5,m:f<18?"souffle":"petit",cr:mix(6,12,io(q))},chat:{o:.9,gx:-.8}});
 if(f>5)for(let i=0;i<4;i++){const u=cl((f-5-i*2)/16);if(u>0&&u<1)h+=C(345-u*130,1052+i*6+u*30,14+22*u,"#fff",`opacity="${.75*(1-u)}"`)}return cam(1.95,500,mix(1010,1030,io(q)),h)},
enfile(f,n){// les pieds descendent dans les baskets
 const a=seg(f,3,10),b=seg(f,11,18),im=(k)=>f>=k&&f<k+7?1-.1*sin((f-k)/7*Math.PI):1;let h=SC.coin(f);
 const pied=(x,y,t)=>{const Y=mix(-760,0,t*t);return G(`translate(${x} ${y+Y})`,L([[0,-1200],[0,-240]],"#26324A",190)+Re(-82,-170,164,150,CREME,30)+Re(-82,-130,164,26,ROUGE)+Re(-82,-88,164,26,ROUGE))};
 const v={o:f>8?cligne(f,24):1,gx:.4,gy:-.7,souri:1,pup:.62,brille:1};
 h+=pied(785,1120,b)+G(`translate(640 1410) scale(1.35 ${1.35*im(18)})`,basket({...v,o:f<18?1:1},.2,1))+pied(612,1160,a)+G(`translate(430 1510) scale(1.62 ${1.62*im(10)})`,basket({...v,m:f>12?.35:0},.2));
 for(const [k,x] of [[10,430],[18,660]])if(f>=k)for(let i=0;i<8;i++){const q=(f-k)/14;if(q<1)h+=C(x+(i-3.5)*70*(1+q),1510-q*80*rnd(i),(26)*(1-q)+6,"#CFC6B6",`opacity="${.7*(1-q)}"`)}
 return cam(1,540,1040+(f>=10&&f<14?(14-f)*4:0)+(f>=18&&f<22?(22-f)*4:0),h)},
gym(f,cx=0){let h=fond("#2C5A40","#1D3D2B")+Re(-200,1390,1480,800,"#2A2F2C")+Re(-200,1390,1480,16,"#3D4540");
 h+=Re(70,430,940,520,"#8FB3A6",12)+P("M70 950L420 430L560 430L210 950Z","#A9C8BC")+P("M620 950L970 430L1010 430L1010 470L690 950Z","#A9C8BC")+Re(70,430,940,520,"none",12,'stroke="#EFE9DC" stroke-width="14"');
 h+=Re(-30,1080,330,24,"#151B17",6)+Re(-30,1250,330,24,"#151B17",6)+Re(10,1060,18,340,"#151B17")+Re(262,1060,18,340,"#151B17")+[40,130,220].map((x,i)=>G(`translate(${x} 1074)`,Re(-34,-22,68,14,"#999",4)+Re(-44,-42,26,52,[ROUGE,OR,"#5F9BC4"][i],8)+Re(18,-42,26,52,[ROUGE,OR,"#5F9BC4"][i],8))+G(`translate(${x} 1244)`,Re(-34,-26,68,14,"#999",4)+Re(-46,-54,28,64,["#5F9BC4",ROUGE,OR][i],8)+Re(18,-54,28,64,["#5F9BC4",ROUGE,OR][i],8))).join("");return h},
squat(f,n){const T=T0*2,p=(f%T)/T,d=(1-cos(p*2*Math.PI))/2,Y=1056+225*d,by=Y-300*1.0;let h=SC.gym(f);
 h+=Re(200,560,34,850,"#10150F")+Re(846,560,34,850,"#10150F")+Re(200,540,680,34,"#10150F",8);
 const bar=o=>Re(60,by-9,960,18,"#C9CEC9",9)+[[92,120,ROUGE],[128,96,"#2E4A62"],[158,64,OR]].map(([x,r,c])=>Re(x-16,by-r,32,r*2,c,12)+Re(1080-x-16,by-r,32,r*2,c,12)).join("");
 const jump=d<.15?0:0,cy=-26*cl(sin(p*2*Math.PI+2.4))*1;
 h+=El(540,1532,330,26,"#0005")+bar()+perso({x:540,y:Y,s:1.22,lean:0,mg:[330,by],md:[750,by],cg:-1,cd:1,gg:1,gd:-1,pg:[425,1440],pd:[655,1440],court:true,haut:"#2FA36B",bas:"#26324A",visage:{o:d>.75?.3:1,gx:0,gy:-.6,souri:1},motif:P("M-92-120L92-150L92-124L-92-94Z","#DFF25E"),
  tete:{o:d>.6?0:1,gy:-.2,b:d>.6?-.6:.5,bi:d>.6?-.8:0,m:d>.45?"effort":"sourire",coiffe:"couronne",cy,cr:4*sin(p*6.28),joue:.9}})+C(330,by,38,PEAU)+C(750,by,38,PEAU);
 for(let i=0;i<4;i++){const q=((f+i*8)%30)/30;h+=P("M0-16C12 0 12 14 0 14C-12 14-12 0 0-16Z","#9AD3F0",`transform="translate(${540+(i%2?1:-1)*(170+q*70)} ${Y-560+q*120-i*20})" opacity="${1-q}"`)}
 // le chat coach
 h+=Re(800,1560,300,40,"#151B17",14)+Re(850,1600,30,130,"#151B17")+Re(1010,1600,30,130,"#151B17")+G("translate(930 1564) scale(1.0)",chat({o:.75,gx:-.7,gy:mix(-.8,.1,d),coiffe:"bandeau",queue:sin(f/8)}));
 return cam(mix(1.12,1,out(f/14)),540,1000,h)},
tel(f,n){const k=back(seg(f,3,17)),gl=io(seg(f,58,66)),re=out(seg(f,78,88)),b=Math.sin(f/9)*4;let h=G("translate(540 860) scale(1.25) translate(-540 -960)",SC.gym(f));
 const mx=mix(1000,784,k),my=mix(1900,1090,k)+b;
 h+=perso({x:300,y:1610+b,s:1.62,lean:0,tr:gl*4*(1-re)-2,jambes:false,court:true,haut:"#2FA36B",motif:P("M-92-120L92-150L92-124L-92-94Z","#DFF25E"),mg:re>0?[mix(110,112,re)-90*sin(re*Math.PI),mix(1600,945,re)+b]:[110,1600],cg:re>.45?-1:1,md:[mx+60,my+290],cd:-1,
  tete:{o:cligne(f,34)*(gl>.5&&re<.4?.0:1),gx:f<22?.9:f<52?.3:0,gy:f<22?.7:0,b:.6,m:f<20?"sourire":gl>.3&&re<.5?"plat":"grand",coiffe:"couronne",cy:mix(0,104,gl)*(1-re),cr:gl*(1-re)*-5,joue:.9}});
 // téléphone : le vrai écran de l'appli (compte de démonstration)
 h+=G(`translate(${mx} ${my}) rotate(${mix(24,5,k)}) scale(1.22)`,Re(-206,-392,424,784,"#0004",58)+Re(-212,-400,424,800,"#141A15",58)+`<clipPath id="ec"><rect x="-194" y="-382" width="388" height="764" rx="42"/></clipPath><g clip-path="url(#ec)">`+Re(-194,-382,388,764,"#EFE9DC")+`<image href="/cap/ecran.jpg" x="-194" y="-296" width="388" preserveAspectRatio="xMidYMin"/>`+Re(-194,-382,388,88,VERT)+`<image href="/calosport-icon.svg" x="-168" y="-366" width="56" height="56"/>`+T(-98,-324,42,"Calosport",CREME)+"</g>")+C(mx+246,my+220,50,PEAU)+C(mx+254,my+130,42,PEAU)+C(mx+240,my+308,44,PEAU);
 return cam(mix(1.06,1,out(f/14)),540,960,h)}
};
function image(f){ID=0;let i=0;while(i<PLAN.length-1&&f>=PLAN[i][1]*T0){f-=PLAN[i][1]*T0;i++}return SC[PLAN[i][0]](f,PLAN[i][1]*T0)}
