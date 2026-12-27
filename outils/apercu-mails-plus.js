// Aperçu des mails de Calosport+ : node --experimental-strip-types outils/apercu-mails-plus.js
// Écrit docs/emails/plus-*.html à partir du vrai modèle (supabase/functions/plus/mails.ts). N'envoie rien.
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..");
import(path.join(ROOT, "supabase/functions/plus/mails.ts")).then(({ mail }) => {
  for (const [file, kind, ref] of [["fondateur", "founder", ""], ["renouvellement", "renewal", "2027-02-14"], ["resiliation", "canceled", "2027-02-14"], ["retractation", "withdrawn", ""]])
    for (const lang of ["fr", "en"]) {
      const m = mail({ kind, ref, lang, name: "Camille", info: kind === "withdrawn" ? { at: "2027-02-14T13:05:00Z", plan: "year", bought: "2027-02-10T08:00:00Z", name: "Camille Exemple", email: "camille@exemple.fr" } : null }), out = `docs/emails/plus-${file}${lang === "en" ? "-en" : ""}.html`;
      fs.writeFileSync(path.join(ROOT, out), m.html.replace("<html", `<!-- Objet : ${m.subject} -->\n<html`)); console.log(out, "—", m.subject);
    }
});
