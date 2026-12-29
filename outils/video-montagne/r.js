const {chromium}=require("playwright"),fs=require("fs"),{spawn,execSync}=require("child_process");const {timeline,sim}=require("./tl.js");
const S=JSON.parse(fs.readFileSync("script.json")),D=JSON.parse(fs.readFileSync("dur.json"));const FPS=30,N=+process.env.N||4;
(async()=>{const T=timeline(S,D),W=sim(T),end=T.end;fs.writeFileSync("ev.json",JSON.stringify({T,falls:W.filter(w=>w.fall&&w.fall.t>0).map(w=>w.fall),tops:W.filter(w=>w.top>0&&w.top<end).map(w=>w.top)}));
 const nt=W.filter(w=>w.top<end);console.log("fin",end,"sommet",nt.length,T.P.map(p=>p.a.toFixed(1)).join(" "),"ponts",T.bridge.map(x=>x.toFixed(1)).join(" "));
 const br=await chromium.launch();const F=Math.round(end*FPS),stills=process.argv[2]&&process.argv[2].split(",").map(Number);
 const mk=async()=>{const p=await br.newPage();p.on("pageerror",e=>console.log("ERR",e.message));await p.goto("file://"+__dirname+"/film.html");await p.evaluate(async([S,D])=>{init(S,D);await Promise.all(["700 20px F","600 20px W","700 20px W"].map(f=>document.fonts.load(f)))},[S,D]);return p};
 const shot=(p,t)=>p.evaluate(t=>{draw(t);return document.getElementById("c").toDataURL("image/jpeg",.94).slice(23)},t).then(b=>Buffer.from(b,"base64"));
 if(stills){const p=await mk();for(let i=0;i<stills.length;i++)fs.writeFileSync(`st${String(i).padStart(2,"0")}.jpg`,await shot(p,stills[i]))}
 else{await Promise.all([...Array(N).keys()].map(async n=>{const p=await mk(),a=Math.floor(F*n/N),b=Math.floor(F*(n+1)/N);const ff=spawn("ffmpeg",["-v","error","-y","-f","image2pipe","-r",FPS,"-c:v","mjpeg","-i","-","-vf","scale=out_color_matrix=bt709:out_range=tv","-c:v","libx264","-threads","1","-preset","veryfast","-crf","17","-pix_fmt","yuv420p","-colorspace","bt709","-color_primaries","bt709","-color_trc","bt709",`seg${n}.mp4`],{stdio:["pipe","inherit","inherit"]});for(let i=a;i<b;i++){if(!ff.stdin.write(await shot(p,i/FPS)))await new Promise(r=>ff.stdin.once("drain",r))}ff.stdin.end();await new Promise(r=>ff.on("close",r))}));
  fs.writeFileSync("segs.txt",[...Array(N).keys()].map(n=>`file seg${n}.mp4`).join("\n"));execSync("ffmpeg -v error -y -f concat -i segs.txt -c copy pic.mp4")}
 await br.close()})();
