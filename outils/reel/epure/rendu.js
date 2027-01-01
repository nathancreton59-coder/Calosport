// node rendu.js NOM <dossier> <images : 0-300 | 12,40 | couverture | reperes> [largeur]. Images JPG de la vidéo, une par une.
const http=require("http"),fs=require("fs"),path=require("path"),{chromium}=require("playwright");
const ici=__dirname,racine=path.resolve(ici,"../../.."),[,,NOM,D,L,W]=process.argv;fs.mkdirSync(D,{recursive:true});
const T={".js":"text/javascript",".html":"text/html",".json":"application/json",".woff2":"font/woff2",".svg":"image/svg+xml",".png":"image/png"};
const s=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split("?")[0]),f=path.join(racine,u);fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{"content-type":T[path.extname(f)]||"application/octet-stream"});r.end(b||"")})}).listen(0,"127.0.0.1",async()=>{
 const b=await chromium.launch({args:["--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"]});
 try{const p=await b.newPage({viewport:{width:540,height:960}});p.on("pageerror",e=>console.log("ERREUR",e.message));p.on("console",m=>{if(/error|warn/i.test(m.type()))console.log(m.type(),m.text().slice(0,300))});
 await p.goto(`http://127.0.0.1:${s.address().port}/outils/reel/epure/film.html?film=${NOM}&w=${W||1080}`);await p.waitForFunction("window.pret||window.rate",null,{timeout:90000});const e=await p.evaluate("window.rate");if(e)throw Error(e);
 const N=await p.evaluate("TOTAL");fs.writeFileSync(path.join(D,"reperes.json"),JSON.stringify(await p.evaluate("reperes()")));if(L==="reperes")return;let l=L==="couverture"?[-1]:L.includes("-")?(([a,z])=>Array.from({length:Math.min(z,N-1)-a+1},(_,i)=>+a+i))(L.split("-").map(Number)):L.split(",").map(Number);const t=Date.now();
 for(const f of l){const n=f<0?"couverture.png":String(f).padStart(4,"0")+".jpg",o=path.join(D,n);if(process.env.REPRENDRE&&fs.existsSync(o))continue;const u=await p.evaluate(f=>image(f),f);fs.writeFileSync(o,Buffer.from(u.split(",")[1],"base64"))}
 console.log(l.length,"images,",((Date.now()-t)/l.length/1000).toFixed(2),"s chacune, total du film",N)}catch(e){console.log("RATÉ",e.message);process.exitCode=1}finally{await b.close();s.close()}});
