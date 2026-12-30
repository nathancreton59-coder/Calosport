// timeline shared by renderer and audio
const GAP=[.25,.35,.55,.4,.55,.4,.55,.4,.55,.4,.55,.4,.7,.45,0];
function timeline(S,D,O){let t=.35;const P=S.map((s,i)=>{const p={i,text:s[0],a:t,b:t+D[i]};const L=s[0].split("\n"),n=s[0].length;p.wt=O[i].map(x=>x+t);p.mid=p.wt[Math.min(p.wt.length-1,L[0].split(' ').length)];t=p.b+GAP[i];return p});
 return {P,end:P[P.length-1].b+2.4,bridge:[3,5,7,9,11].map(i=>P[i].mid+.7)}}
const PT=[[-120,1262],[80,1235],[940,1065],[190,885],[830,710],[310,540],[640,385]];
const HF=.42;const SEG=[];let acc=0;for(let i=0;i<PT.length-1;i++){const[a,b]=[PT[i],PT[i+1]],l=Math.hypot(b[0]-a[0],b[1]-a[1]);SEG.push({a,b,l,s:acc,an:Math.atan2(b[1]-a[1],b[0]-a[0])});acc+=l}
const LEN=acc,HW=[92,92,92,88,76];
const HOLES=[1,2,3,4,5].map((k,i)=>{const g=SEG[k],f=HF;return{s:g.s+g.l*f,w:HW[i],x:g.a[0]+(g.b[0]-g.a[0])*f,y:g.a[1]+(g.b[1]-g.a[1])*f,an:g.an,dir:Math.sign(g.b[0]-g.a[0])}});
function at(s){let g=SEG[0];for(const q of SEG)if(s>=q.s)g=q;const f=Math.min(1,(s-g.s)/g.l);return{x:g.a[0]+(g.b[0]-g.a[0])*f,y:g.a[1]+(g.b[1]-g.a[1])*f,dir:Math.sign(g.b[0]-g.a[0])}}
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function sim(T){const r=rng(11),W=[];const mk=(t0,first,surv)=>{const v=290*(.92+r()*.16),w={t0,v,ln:(r()-.5)*7,sz:.92+r()*.18,ph:r()*6,fall:null,help:null,first};
  for(let k=0;k<5;k++){const h=HOLES[k],q=r(),ta=t0+(h.s-h.w*.35)/v;if(ta>=T.bridge[k]){w.help??=t0+h.s/v;continue}if(surv)continue;if(q<(first?[.42,.45,.5,.6,1][k]:.58)||(k==4&&T.bridge[0]>ta)){w.fall={k,t:ta};break}}
  if(!w.fall)w.top=t0+LEN/v;W.push(w)};
 const surv=[14,37,58];for(let i=0;i<100;i++)mk(-10.5+i*.128+r()*.1,true,surv.includes(i));
 for(let t=3;t<T.end;t+=.21+r()*.16)mk(t,false,false);return W}
if(typeof module!=="undefined")module.exports={timeline,sim,HOLES,LEN};
