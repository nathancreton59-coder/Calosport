"""Fabrique outils/donnees/ciqual.json depuis la table officielle Ciqual 2025 (Anses), licence CC BY 4.0.
Source : https://zenodo.org/records/17550133 (doi 10.5281/zenodo.17550133)
Usage : python3 -I outils/ciqual.py <table .xlsx> <alim .xml> <noms déjà en ligne, un par ligne> <sortie .json>
Aucune valeur n'est estimée ici : un aliment sans calories, protéines, glucides ou lipides publiés est écarté."""
import json, re, sys, unicodedata, warnings
import openpyxl
from lxml import etree
warnings.filterwarnings("ignore")
xlsx, xml, known, out = sys.argv[1:5]

def norm(s):
    s = s.lower().replace("œ", "oe")
    s = "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c))
    return " ".join(re.sub(r"[^a-z0-9%]+", " ", s).split())

def num(v):
    if v is None or str(v).strip() in ("-", ""): return None
    v = str(v).replace(",", ".").strip()
    if v == "traces": return 0.0
    if v.startswith("<"):                       # « < 0,5 » : sous le seuil de mesure
        x = float(v[1:]); return 0.0 if x <= 1 else x / 2
    return float(v)

FR = [
    (r"\((convient|enrichi)[^)]*\)", ""), (r"\(prémball\w+\)", ""),
    (r",? ?(\(?)pré-?e?mball[ée]+e?s?(?=\W|$)", ""), (r",? ?artisana(l|le|ux|les)\b", ""),
    (r",? ?rayon (frais|ambiant|traiteur)", ""), (r",? ?sans précision( sur [^,(]*)?", ""),
    (r",? ?(non )?enrichie?s? en [^,(]*", ""), (r",? ?non enrichie?s?\b", ""), (r",? ?enrichie?s?(?=,|$)", ""),
    (r"\bappertisé(e?s?)\b", "en conserve"), (r"\bbouillie?s?/cuit(e?s?)\b", r"cuit\1"),
    (r"\brôtie?s?/cuit(e?s?) au four", r"cuit\1 au four"), (r"\bgrillé(e?s?)/poêlée?s?\b", r"grillé\1"),
    (r"\bsans autre précision\b", ""), (r"\b([Bb])oeuf", r"\1œuf"), (r"\bOeuf", "Œuf"), (r"\boeuf", "œuf"),
    (r"\b([Cc])oeur", r"\1œur"), (r'"', ""), (r"’", "'"), (r"\bpelliculée?s?\b", ""), (r" environ\b", ""),
]
EN = [
    (r"\((suitable|enriched|fortified)[^)]*\)", ""), (r",? ?pre-?pack(ag)?ed", ""), (r",? ?artisanal", ""),
    (r",? ?refrigerated", ""), (r",? ?(non |not )?(enriched|fortified)( (with|in) [^,(]*)?", ""),
    (r'"', ""), (r"’", "'"), (r"\bboiled/cooked in water", "boiled"), (r"\broasted/baked", "baked"),
    (r"\bgrilled/pan-fried", "grilled"), (r",? ?without (further )?precision", ""), (r"\((average|average food)\)", ""),
]
def clean(s, rules):
    for a, b in rules: s = re.sub(a, b, s, flags=re.I if rules is EN else 0)
    s = re.sub(r"\(\s*\)", "", s); s = re.sub(r"\s+([,)])", r"\1", s); s = re.sub(r"(,\s*)+", ", ", s)
    s = re.sub(r"\(\s*,?\s*", "(", s); s = re.sub(r"\s+", " ", s).strip(" ,")
    s = s.replace("syrupwith", "syrup with").replace("seasoneded", "seasoned").replace("hazelut", "hazelnut")
    if s.count("(") > s.count(")"): s += ")"    # parenthèse jamais fermée dans la table d'origine
    return s[:1].upper() + s[1:]

names = {}
for a in etree.parse(xml, etree.XMLParser(resolve_entities=False, no_network=True, recover=True)).getroot():
    g = lambda k: re.sub(r"\s+", " ", (a.findtext(k) or "")).strip()
    names[g("alim_code")] = (g("alim_nom_fr"), g("alim_nom_eng"))
seen = {norm(l) for l in open(known, encoding="utf8") if l.strip()}
rows = list(openpyxl.load_workbook(xlsx, read_only=True).worksheets[0].iter_rows(values_only=True))
foods, why = [], {}
def drop(k, n): why.setdefault(k, []).append(n)
# Écartés : eaux de marque, aliments infantiles, prélèvements locaux en double, « aliment moyen » (mélange statistique)
SKIP = re.compile(r"\baliments? moyens?\b|prélev|infantile|croissance|dès \d|en bas âge|\d+ mois|nourrisson|recette A |édulcorant à base|aspartame|embouteillée|supplément|complément alimentaire|substitut de repas|cuisine collective|cantine|restauration collective", re.I)
for r in sorted(rows[1:], key=lambda r: len(names.get(str(r[6]).strip(), ("",))[0])):
    code = str(r[6]).strip()
    fr, en = names[code]
    if SKIP.search(fr) or r[1] == "0601" or r[0] == "11": drop("hors sujet", fr); continue
    k, p, c, f, fib, alc, pol, org = [num(r[i]) for i in (10, 14, 16, 17, 26, 29, 27, 30)]
    if None in (k, p, c, f): drop("valeur manquante", fr); continue
    est = 4*p + 4*c + 9*f + 2*(fib or 0) + 7*(alc or 0) - 1.6*(pol or 0) + 3*(org or 0)
    if abs(est - k) > max(12, .12*k) or p + c + f > 103: drop("calories incohérentes", f"{fr} {k} / {est:.0f}"); continue
    a, b = clean(fr, FR), clean(en, EN)
    if len(a) > 85: drop("nom trop long", a); continue
    if norm(a) in seen: drop("déjà présent", a); continue
    seen.add(norm(a))
    foods.append([a, b, round(k), round(p, 1), round(c, 1), round(f, 1), code, r[1]])
foods.sort(key=lambda x: norm(x[0]))
json.dump(foods, open(out, "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(foods), {k: len(v) for k, v in why.items()})
json.dump(why, open(out + ".ecartes", "w", encoding="utf8"), ensure_ascii=False, indent=0)
