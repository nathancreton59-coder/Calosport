// Barre du bas sur téléphone : sur chaque page, les 5 boutons répondent au toucher et « Plus » s'ouvre puis se ferme.
// Lancer : python3 -m http.server 8765 (à la racine), puis node tests/simulation/barre-du-bas-check.js
const { chromium } = require("playwright"), fs=require("fs");
const DIR=__dirname, P=require(DIR+"/personas.js"), BASE=process.env.BASE||"http://localhost:8765/";
const MOCK=fs.readFileSync(DIR+"/mock-supabase.js","utf8").replace("__SCHEMA__",fs.readFileSync(DIR+"/schema.json","utf8"));
const p=P.all().find(x=>!x.fresh&&x.food&&x.sport&&x.type==="intensif"), db=P.buildDb(p); db.profiles.forEach(x=>x.tutorial_done_at=new Date().toISOString());
const pages=["index.html","calories.html","calories.html?tab=supplements","recettes.html","recettes.html?tab=frigo","recettes.html?tab=plan","recettes.html?tab=courses","sport.html","social.html","social.html?tab=amis","social.html?tab=defis","progress.html","objectifs.html","calendar.html","library.html","monthly-report.html","settings.html"];
(async()=>{ const b=await chromium.launch(); let bad=0;
 await Promise.all([0,1,2,3].map(async k=>{ for(let i=k;i<pages.length;i+=4){ const u=pages[i];
  const ctx=await b.newContext({viewport:{width:412,height:850},hasTouch:true,isMobile:true,serviceWorkers:"block",locale:"fr-FR",timezoneId:"Europe/Paris"});
  await ctx.addInitScript(s=>{ if(!localStorage.getItem("simdb")) localStorage.setItem("simdb",s); },JSON.stringify(db));
  await ctx.route(/vendor\/supabase\.js/,r=>r.fulfill({contentType:"application/javascript",body:MOCK})); await ctx.route(/^https?:\/\/(?!localhost)/,r=>r.abort());
  const pg=await ctx.newPage(); const errs=[]; pg.on("pageerror",e=>errs.push(e.message.slice(0,120)));
  const res=[];
  for(let n=0;n<5;n++){ await pg.goto(BASE+u); await pg.waitForTimeout(1500);
   for(let j=0;j<4;j++){ const d=pg.locator(".app-dialog[open] button").first(); if(await d.isVisible().catch(()=>false)) await d.click().catch(()=>{}); await pg.waitForTimeout(100); }
   const r=await pg.evaluate(n=>{ const e=document.querySelectorAll(".bottom-nav .bn-item")[n]; if(!e) return null; const q=e.getBoundingClientRect(), x=q.left+q.width/2,y=q.top+q.height/2, h=document.elementFromPoint(x,y); return {x,y,w:q.width,h:q.height,ok:e.contains(h),hit:h&&(h.tagName+"#"+h.id+"."+h.className),t:e.innerText.trim()}; },n);
   if(!r){res.push("bouton "+(n+1)+" absent");continue;} const before=pg.url(); await pg.touchscreen.tap(r.x,r.y); await pg.waitForTimeout(900);
   const after=pg.url(), home=new URL(await pg.locator(".bottom-nav .bn-item").nth(n).evaluate(e=>e.href||location.href)).pathname===new URL(before).pathname; // déjà sur cette page
   let good=n<4?(after!==before||home):await pg.locator("#more-overlay.open").count()===1; if(n===4&&good){ await pg.locator("#more-overlay .more-close").tap(); good=await pg.locator("#more-overlay.open").count()===0; }
   if(!good||!r.ok) res.push(r.t+(r.ok?" ne répond pas":" couvert par "+r.hit)); }
  res.push(...new Set(errs)); if(res.length) bad++; console.log((res.length?"ÉCHEC ":"OK    ")+u+(res.length?" : "+res.join(" ; "):"")); await ctx.close(); }})); await b.close(); console.log(bad?bad+" page(s) en échec":"Tout est bon"); process.exit(bad?1:0); })();
