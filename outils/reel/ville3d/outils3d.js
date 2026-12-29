// Briques de base : volumes colorés fondus en un seul maillage (rapide à dessiner sans carte graphique), petites fonctions de mouvement.
import * as T from "three";
import {RoundedBoxGeometry} from "three/addons/geometries/RoundedBoxGeometry.js";
import {mergeGeometries} from "three/addons/utils/BufferGeometryUtils.js";
export {T};
export const {sin,cos,abs,min,max,PI,floor}=Math;
export const cl=(x,a=0,b=1)=>min(b,max(a,x)),mix=(a,b,t)=>a+(b-a)*t,seg=(f,a,b)=>cl((f-a)/(b-a)),io=t=>t*t*(3-2*t),out=t=>1-(1-t)**3,
 back=t=>{t=cl(t);const c=1.9;return 1+(c+1)*(t-1)**3+c*(t-1)**2},ressort=(f,a,w=.55,d=.13)=>f<a?0:1-Math.exp(-(f-a)*d)*cos((f-a)*w),
 alea=n=>{const x=sin(n*127.1+311.7)*43758.5453;return x-floor(x)},cloche=(f,a,b)=>f<=a||f>=b?0:sin((f-a)/(b-a)*PI),v3=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));
const M=new T.Matrix4,E=new T.Euler,Q=new T.Quaternion,U=new T.Vector3(1,1,1),P=new T.Vector3;
const G=new Map,geo=(k,f)=>{if(!G.has(k)){let g=f();if(g.index)g=g.toNonIndexed();for(const a of Object.keys(g.attributes))if(a!=="position"&&a!=="normal")g.deleteAttribute(a);g.clearGroups();G.set(k,g)}return G.get(k)};
export class Tas{                                              // un « tas » de volumes → un maillage
 constructor(){this.g=[]}
 add(g,c,x=0,y=0,z=0,o={}){g=g.clone();E.set(o.rx||0,o.ry||0,o.rz||0);Q.setFromEuler(E);const s=o.s||[1,1,1];M.compose(P.set(x,y,z),Q,U.set(...s));g.applyMatrix4(M);
  const n=g.attributes.position.count,k=new T.Color(c),a=new Float32Array(n*3);for(let i=0;i<n;i++){a[3*i]=k.r;a[3*i+1]=k.g;a[3*i+2]=k.b}g.setAttribute("color",new T.BufferAttribute(a,3));this.g.push(g);return this}
 box(w,h,d,c,x,y,z,o={}){const r=o.r??min(.05,w/4,h/4,d/4);return this.add(r?geo(`r${w},${h},${d},${r}`,()=>new RoundedBoxGeometry(w,h,d,2,r)):geo(`b${w},${h},${d}`,()=>new T.BoxGeometry(w,h,d)),c,x,y,z,o)}
 cyl(a,b,h,c,x,y,z,o={}){return this.add(geo(`c${a},${b},${h},${o.n||20}`,()=>new T.CylinderGeometry(a,b,h,o.n||20)),c,x,y,z,o)}
 sph(r,c,x,y,z,o={}){return this.add(geo("s"+(o.n||24),()=>new T.SphereGeometry(1,o.n||24,(o.n||24)*.66|0)),c,x,y,z,{...o,s:(o.s||[1,1,1]).map(v=>v*r)})}
 tore(R,r,c,x,y,z,o={}){return this.add(geo(`t${R},${r}`,()=>new T.TorusGeometry(R,r,10,28)),c,x,y,z,o)}
 toit(w,h,d,c,x,y,z,o={}){                                     // toit à deux pentes : deux dalles épaisses + pignons
  const a=Math.atan2(h,w/2),l=Math.hypot(h,w/2)+.55;for(const s of[-1,1])this.box(l,.32,d+1.1,c,x+s*(w/4+.1),y+h/2+.02,z,{rz:-s*a,r:.05,...o});
  if(o.pignon){const g=new T.BufferGeometry,q=[];for(const s of[-1,1]){const A=[-w/2,0,s*d/2],B=[w/2,0,s*d/2],C=[0,h,s*d/2];q.push(...(s>0?[A,B,C]:[B,A,C]).flat())}g.setAttribute("position",new T.Float32BufferAttribute(q,3));g.computeVertexNormals();this.add(g,o.pignon,x,y,z)}return this}
 mesh(o={}){const m=new T.Mesh(mergeGeometries(this.g),o.mat||(o.lum?LUM:MAT));m.castShadow=o.ombre!==false;m.receiveShadow=true;return m}
}
export const MAT=new T.MeshLambertMaterial({vertexColors:true}),LUM=new T.MeshBasicMaterial({vertexColors:true});
export const groupe=(...m)=>{const g=new T.Group;g.add(...m);return g};
export function toile(w,h,dessin){const c=document.createElement("canvas");c.width=w;c.height=h;dessin(c.getContext("2d"),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t}
export const panneau=(w,h,t,o={})=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new (o.lum?T.MeshBasicMaterial:T.MeshLambertMaterial)({map:t,transparent:true,side:o.deux?T.DoubleSide:T.FrontSide}));m.receiveShadow=!o.lum;return m};
export function rr(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,r)}
