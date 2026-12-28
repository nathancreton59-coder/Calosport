// À lancer avant chaque mise en ligne qui change l'appli : node outils/version.js
//  - numéro technique ?v=AAAAMMJJx dans toutes les pages (c'est lui qui déclenche la mise à jour des appareils) ;
//  - version affichée dans les Réglages (app-update.js) : V1.0.1 → V1.0.2. « node outils/version.js nouveaute » : V1.0.2 → V1.1.0.
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, ".."), F = path.join(ROOT, "app-update.js");
const js = fs.readFileSync(F, "utf8"), old = js.match(/APP_VERSION = "(\d+)\.(\d+)\.(\d+)"/).slice(1).map(Number);
const next = process.argv[2] === "nouveaute" ? [old[0], old[1] + 1, 0] : [old[0], old[1], old[2] + 1];
const pages = fs.readdirSync(ROOT).filter(f => f.endsWith(".html"));
const now = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").match(/\?v=(\d{8})([a-z]*)"/), day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(new Date()).replace(/-/g, "");
const after = l => l === "z" ? "za" : l.slice(0, -1) + String.fromCharCode(l.charCodeAt(l.length - 1) + 1);
const v = now[1] >= day ? now[1] + after(now[2] || "`") : day + "a";
for (const p of pages){ const f = path.join(ROOT, p), s = fs.readFileSync(f, "utf8"), n = s.replace(/\?v=[0-9a-z]+"/g, `?v=${v}"`); if (n !== s) fs.writeFileSync(f, n); }
fs.writeFileSync(F, js.replace(/APP_VERSION = "[\d.]+"/, `APP_VERSION = "${next.join(".")}"`));
console.log(`V${next.join(".")} (?v=${v}), ${pages.length} pages`);
