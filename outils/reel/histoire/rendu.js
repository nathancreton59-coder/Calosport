// node rendu.js <dossier cap> <sortie> [images,séparées]  : dessine les images du dessin animé
const http=require("http"),fs=require("fs"),path=require("path"),{chromium}=require("playwright");const [CAP,OUT,LISTE]=process.argv.slice(2),ROOT=path.join(__dirname,"../../..");
const T={".html":"text/html",".js":"text/javascript",".css":"text/css",".woff2":"font/woff2",".json":"application/json",".svg":"image/svg+xml",".jpg":"image/jpeg"};
const srv=http.createServer((q,r)=>{const u=q.url.split("?")[0],f=u.startsWith("/cap/")?path.join(CAP,u.slice(5)):path.join(ROOT,u);fs.readFile(f,(e,b)=>{r.writeHead(e?404:200,{"content-type":T[path.extname(f)]||"text/plain"});r.end(e?"":b)})});
srv.listen(0,async()=>{fs.mkdirSync(OUT,{recursive:true});let jobs=LISTE?LISTE.split(","):null;const b=await chromium.launch();
 await Promise.all([0,1,2,3].map(async()=>{const p=await b.newPage({viewport:{width:1080,height:1920}});p.on("pageerror",e=>console.log("ERREUR",e.message));await p.goto(`http://localhost:${srv.address().port}/outils/reel/histoire/histoire.html`);await p.evaluate(()=>init());
  jobs=jobs||[...Array(await p.evaluate(()=>DUREE)).keys()].map(String);for(let j;(j=jobs.shift())!==undefined;){await p.evaluate(f=>draw(f),+j);await p.screenshot({path:path.join(OUT,j.padStart(4,"0")+".jpg"),type:"jpeg",quality:95})}}));await b.close();srv.close()});
