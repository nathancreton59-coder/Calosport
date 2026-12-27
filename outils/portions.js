// Portions toutes prêtes des aliments de la table Ciqual (schema_v89) : « 1 tranche (30 g) », « 1 pot (125 g) »…
// Première règle qui convient = unité de l'aliment ; aucune règle = reste en grammes (dans le doute, ne rien mettre).
// Poids usuels, arrondis. Écrit donnees/portions.json (lu par la migration) : { u: [[unité, anglais, g]], f: { nom: n° d'unité } }
// Lancer : node outils/portions.js   (VOIR=1 : liste par unité, pour relire)
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const D = path.join(__dirname, "donnees");
const foods = JSON.parse(fs.readFileSync(path.join(D, "ciqual.json"), "utf8"));
const COOKED = /cuit|bouilli|grill|rôti|braisé|poêl|vapeur|sauté|frit|réchauff|conserve|appert|réhydrat|fumé/i;
// [groupes Ciqual, nom, unité, anglais, grammes, « cuit » / « cru » (facultatif)] ; unité null = laisser en grammes
const RULES = [
  // jamais d'unité : poudres, extraits, produits à diluer
  [/^10(04|05|07|09)|^0904|^0905|^0304/, /^(?!Tofu)/, null],
  [/./, /déshydraté(e|s|es)?(?!.*reconstitu)|en poudre|lyophilis|alcool pur/i, null],
  // plats, salades, soupes
  [/^0102/, /./, "bol", "bowl", 250], [/^0101/, /./, "portion", "portion", 150],
  [/^0103/, /^(purée|gratin|légumes|ratatouille|poêlée|riz|pommes? de terre|chou|épinard|haricot|petits? pois|carotte|semoule|jardinière|fondue de|flan)/i, "portion", "portion", 200],
  [/^0103/, /falafel/i, "falafel", "falafel", 20], [/^0103/, /^(galette|palet|pavé|steak|escalope|cordon)/i, "pièce", "piece", 90], [/^0103/, /brochette/i, "brochette", "skewer", 80], [/^0103/, /^boulette/i, "portion", "portion", 150],
  [/^0103/, /^nuggets/i, "nugget", "nugget", 20], [/^0103/, /^pané/i, "pièce", "piece", 90], [/^0103/, /^bâtonnet/i, "bâtonnet", "stick", 28], [/^0103/, /^(feuille de vigne|beignet)/i, "pièce", "piece", 30], [/^0103/, /^gougère/i, "pièce", "piece", 15],
  [/^0103/, /^ravioli chinois/i, "pièce", "piece", 20], [/^0103/, /^sushi/i, "sushi", "sushi", 30], [/^0103/, /^paupiette/i, "pièce", "piece", 120], [/^0103/, /^tomate/i, "pièce", "piece", 120], [/^0103/, /^terrine/i, "tranche", "slice", 60],
  [/^0103/, /^(fromage pané|bouchées|haché|carpaccio|moules farcies|poulet, manchons)/i, "portion", "portion", 100], [/^0103/, /^(poisson|saumon|langue|soufflé|piperade|riste|tripes|porc au)/i, "portion", "portion", 200],
  [/^0103/, /./, "portion", "portion", 300],
  [/^0104/, /^pizza/i, "part (¼ de pizza)", "slice (¼ pizza)", 110], [/^0104/, /^(crêpe|ficelle)/i, "crêpe", "crêpe", 150],
  [/^0104/, /^(burrito|fajita)/i, "pièce", "piece", 180], [/^0104/, /^(tarte|tourte|flammen|pissal|tielle|pastilla)/i, "part", "slice", 130],
  [/^0105/, /double|croque/i, "pièce", "piece", 180], [/^0105/, /burger/i, "burger", "burger", 150],
  [/^0105/, /baguette/i, "sandwich", "sandwich", 220], [/^0105/, /^sandwich grec/i, "sandwich", "sandwich", 300], [/^0105/, /panini/i, "panini", "panini", 200],
  [/^0105/, /^sandwich/i, "sandwich", "sandwich", 160], [/^0105/, /^wrap/i, "wrap", "wrap", 200], [/^0105/, /bagnat/i, "sandwich", "sandwich", 250], [/^0105/, /^toasts/i, "pièce", "piece", 15],
  [/^0105/, /./, "part", "slice", 120],
  [/^0106/, /^(nem|rouleau)/i, "pièce", "piece", 60], [/^0106/, /samou?ss/i, "samoussa", "samosa", 40], [/^0106/, /^spécialité chinoise/i, "pièce", "piece", 25],
  [/^0106/, /^cake/i, "tranche", "slice", 50], [/^0106/, /^beignet/i, "pièce", "piece", 30], [/^0106/, /./, "pièce", "piece", 120],
  // légumes, pommes de terre, légumes secs
  [/^0202/, /tapioca/i, null], [/^0202/, /chips/i, "poignée", "handful", 30], [/^0202/, /frite/i, "portion", "portion", 150], [/^0202/, /./, "portion", "portion", 200],
  [/^0201/, /^tomate cerise/i, "tomate cerise", "cherry tomato", 15], [/^0201/, /^tomate.*(séch|confit)/i, "pièce", "piece", 8], [/^0201/, /^tomate.*crue/i, "tomate", "tomato", 120],
  [/^0201/, /^carotte.*crue/i, "carotte", "carrot", 100], [/^0201/, /^avocat/i, "demi-avocat", "half avocado", 75], [/^0201/, /^(ail\b|échalote)/i, null],
  [/^0201/, /^oignon.*cru/i, "oignon", "onion", 100], [/^0201/, /^(salade|laitue|mâche|roquette|cresson|scarole|frisée|mesclun|batavia|feuille de chêne)/i, "portion", "portion", 50],
  [/^0201/, /séché|germ|piment|raifort|gingembre/i, null], [/^0201/, /./, "portion", "portion", 150],
  [/^0203/, /sec|sèche/i, "portion", "portion", 60, "cru"], [/^0203/, /./, "portion", "portion", 150],
  // fruits
  [/^0204/, /sirop|jus d'ananas/i, "portion", "portion", 120], [/^0204/, /^(compote|purée)/i, "pot", "pot", 100], [/^0204/, /salade de fruits|macédoine/i, "bol", "bowl", 150],
  [/^0204/, /^abricot.*sec/i, "abricot sec", "dried apricot", 8], [/^0204/, /^pruneau/i, "pruneau", "prune", 10], [/^0204/, /^datte/i, "datte", "date", 8],
  [/^0204/, /^pomme, sèche|^banane.*sèche|^pêche.*sèche|^mélange|goji|canneberge|^raisin sec|séché/i, "poignée", "handful", 30],
  [/^0204/, /^abricot/i, "abricot", "apricot", 40], [/^0204/, /^banane/i, "banane", "banana", 120], [/^0204/, /^citron vert/i, "citron vert", "lime", 60], [/^0204/, /^citron/i, "citron", "lemon", 100],
  [/^0204/, /^clémentine/i, "clémentine", "clementine", 60], [/^0204/, /^figue/i, "figue", "fig", 50], [/^0204/, /^kiwi/i, "kiwi", "kiwi", 75], [/^0204/, /^litchi/i, "litchi", "lychee", 10],
  [/^0204/, /^nectarine/i, "nectarine", "nectarine", 130], [/^0204/, /^orange/i, "orange", "orange", 150], [/^0204/, /^(pomelo|pamplemousse)/i, "demi-pamplemousse", "half grapefruit", 150],
  [/^0204/, /^pêche/i, "pêche", "peach", 130], [/^0204/, /^poire/i, "poire", "pear", 150], [/^0204/, /^pomme/i, "pomme", "apple", 150], [/^0204/, /mirabelle/i, "poignée", "handful", 80], [/^0204/, /^prune/i, "prune", "plum", 35],
  [/^0204/, /^(kaki|coing|goyave|anone|carambole)/i, "fruit", "fruit", 150], [/^0204/, /passion/i, "fruit", "fruit", 20], [/^0204/, /^nèfle/i, null],
  [/^0204/, /^(fraise|framboise|myrtille|mûre|cassis|groseille|ceris|raisin|grenade|ananas|mangue|papaye|melon|pastèque|rhubarbe)/i, "portion", "portion", 120],
  [/^0205/, /^(beurre de|tahin|chia|lin\b|chanvre|luzerne|sésame|pignon|tournesol|courge)/i, "cuillère à soupe", "tablespoon", 15], [/^0205/, /coco|soja/i, null], [/^0205/, /châtaigne/i, "portion", "portion", 100], [/^0205/, /./, "poignée", "handful", 30],
  // céréales, pains, biscuits salés
  [/^0301/, /son |germe|poudre/i, null], [/^0301/, /^gnocchi/i, "portion", "portion", 200], [/^0301/, /précuit|à cuire/i, "portion", "portion", 70], [/^0301/, /cuit|cuisin/i, "portion", "portion", 180], [/^0301/, /./, "portion", "portion", 70],
  [/^0302/, /^biscotte/i, "biscotte", "rusk", 8], [/^0302/, /^blinis/i, "blini", "blini", 16], [/^0302/, /^cracker/i, "cracker", "cracker", 5], [/^0302/, /^croûton/i, "poignée", "handful", 15],
  [/^0302/, /^galette/i, "galette soufflée", "rice cake", 8], [/^0302/, /^gressin/i, "gressin", "breadstick", 5], [/^0302/, /^petit pain grillé|^tartine/i, "tranche", "slice", 10], [/^0302/, /^muffin/i, "muffin", "muffin", 65],
  [/^0302/, /bagel/i, "bagel", "bagel", 85], [/^0302/, /panini/i, "pain", "bun", 90], [/^0302/, /burger/i, "pain", "bun", 60], [/^0302/, /^tortilla/i, "tortilla", "tortilla", 60], [/^0302/, /bretzel/i, "bretzel", "pretzel", 80],
  [/^0302/, /^pain de mie/i, "tranche", "slice", 28], [/^0302/, /grillé|^toast/i, "tranche", "slice", 20], [/^0302/, /./, "tranche", "slice", 35],
  [/^0303/, /^gressin/i, "gressin", "breadstick", 5], [/^0303/, /./, "poignée", "handful", 30],
  [/^0305/, /brick|filo/i, "feuille", "sheet", 17],
  // viandes, charcuterie, poissons, œufs
  [/^040[12]/, /^(poule|poulet).*aile/i, "aile", "wing", 40], [/^040[12]/, /^poulet.*pilon/i, "pilon", "drumstick", 70], [/^040[12]/, /haché/i, "steak haché", "burger patty", 100],
  [/^040[12]/, /./, "portion", "portion", 120, "cuit"], [/^040[12]/, /./, "portion", "portion", 150],
  [/^040[34]/, /saucisse.*(cocktail|apéritif)/i, "pièce", "piece", 8], [/^040[34]/, /chipolata/i, "chipolata", "chipolata", 45], [/^040[34]/, /merguez/i, "merguez", "merguez", 45], [/^040[34]/, /knack|strasbourg|francfort/i, "saucisse", "sausage", 40],
  [/^040[34]/, /^chair à saucisse/i, "portion", "portion", 100], [/^040[34]/, /^saucisse de foie/i, "tranche", "slice", 15],
  [/^040[34]/, /saucisse|andouillette|boudin|crépinette|paupiette/i, "pièce", "piece", 110], [/^040[34]/, /saucisson sec|salami|chorizo|rosette|jésus|coppa|bresaola|pancetta/i, "tranche", "slice", 8],
  [/^040[34]/, /cordon bleu|pané/i, "pièce", "piece", 100], [/^040[34]/, /nugget|croquette/i, "nugget", "nugget", 20], [/^040[34]/, /lardon|dés de/i, "portion", "portion", 50],
  [/^040[34]/, /jambon (cru|sec|de bayonne|de parme|serrano)|bacon|viande des grisons|viande séchée|speck/i, "tranche", "slice", 15], [/^040[34]/, /jambon|blanc de|dinde|poulet|rôti/i, "tranche", "slice", 40],
  [/^040[34]/, /mortadelle|saucisson|andouille|cervelas/i, "tranche", "slice", 15], [/^040[34]/, /rillettes|pâté|mousse|confit de foie|terrine|foie gras|galantine|ballottine|fromage de tête|museau/i, "tranche", "slice", 40],
  [/^040[34]/, /./, "portion", "portion", 100],
  [/^0405/, /./, "portion", "portion", 120], [/^0406/, /./, "portion", "portion", 150],
  [/^040[78]/, /huître/i, "huître", "oyster", 12], [/^040[78]/, /./, "portion", "portion", 100],
  [/^0409/, /^accra|croquette|beignet/i, "pièce", "piece", 20], [/^0409/, /surimi/i, "bâtonnet", "stick", 16], [/^0409/, /bâtonnet/i, "bâtonnet", "stick", 28], [/^0409/, /^anchois/i, "filet", "fillet", 4], [/^0409/, /œufs de|caviar|tarama|rillettes|beurre|mousse/i, "cuillère à soupe", "tablespoon", 15],
  [/^0409/, /^(haddock|hareng)/i, "portion", "portion", 80], [/^0409/, /fumé|gravlax/i, "tranche", "slice", 35], [/^0409/, /pané|quenelle/i, "pièce", "piece", 100], [/^0409/, /conserve|sardine|thon|maquereau/i, "petite boîte égouttée", "small can, drained", 100], [/^0409/, /./, "portion", "portion", 120],
  [/^0410/, /blanc d'œuf/i, "blanc d'œuf", "egg white", 33], [/^0410/, /jaune d'œuf/i, "jaune d'œuf", "egg yolk", 17], [/^0410/, /caille/i, "œuf de caille", "quail egg", 10], [/^0410/, /oie|cane|dinde/i, null],
  [/^0410/, /^tortilla/i, "part", "slice", 120], [/^0410/, /brouillé/i, "portion (2 œufs)", "portion (2 eggs)", 120], [/^0410/, /omelette/i, "omelette (2 œufs)", "omelette (2 eggs)", 120], [/^0410/, /^œuf/i, "œuf", "egg", 50],
  // laitages
  [/^0501/, /concentré/i, "cuillère à soupe", "tablespoon", 15], [/^0501/, /./, "verre (20 cl)", "glass (20 cl)", 200],
  [/^0502/, /^clafoutis|^gâteau|^flan pât/i, "part", "slice", 120], [/^0502/, /à boire/i, "bouteille (10 cl)", "bottle (10 cl)", 100], [/^0502/, /petit[- ]suisse/i, "petit-suisse", "petit-suisse", 60], [/^0502/, /faisselle/i, "faisselle", "pot", 100],
  [/^0502/, /fromage blanc|riche en protéines/i, "pot individuel", "single pot", 100], [/^0502/, /yaourt|lait fermenté|soja|laitière/i, "pot", "pot", 125], [/^0502/, /./, "pot", "pot", 100],
  [/^0503/, /^(emmental|mélange).*râpé/i, "cuillère à soupe râpé", "tablespoon grated", 7], [/^0503/, /blanc|frais|tartiner|fondu|ricotta|mascarpone|cottage/i, "portion", "portion", 25], [/^0503/, /mozzarella/i, "demi-boule", "half ball", 62], [/^0503/, /./, "portion", "portion", 30],
  [/^0504/, /./, "cuillère à soupe", "tablespoon", 15],
  // boissons
  [/^0601/, /./, "verre (20 cl)", "glass (20 cl)", 200], [/^0602/, /^(boisson concentrée|sirop)/i, null], [/^0602/, /poudre/i, "cuillère à soupe", "tablespoon", 10], [/^0602/, /^jus de citron/i, "cuillère à soupe", "tablespoon", 15],
  [/^0602/, /^cola|gazeuse|énergisante/i, "canette (33 cl)", "can (33 cl)", 330], [/^0602/, /^boisson/i, "verre (20 cl)", "glass (20 cl)", 200], [/^0602/, /moulu|feuille/i, null], [/^0602/, /expresso|espresso/i, "tasse", "cup", 50], [/^0602/, /café|thé|infusion|tisane|chocolat|cacao|chicorée/i, "tasse", "cup", 200],
  [/^0602/, /cola|soda|limonade|gazeu|tonic|bitter|énergisante/i, "canette (33 cl)", "can (33 cl)", 330], [/^0602/, /./, "verre (20 cl)", "glass (20 cl)", 200],
  [/^0603/, /bière|panaché/i, "demi (25 cl)", "half pint (25 cl)", 250], [/^0603/, /cidre/i, "bolée (20 cl)", "bowl (20 cl)", 200], [/^0603/, /champagne|mousseux|effervescent/i, "coupe (10 cl)", "glass (10 cl)", 100],
  [/^0603/, /à diluer/i, "dose (2 cl)", "shot (2 cl)", 20], [/^0603/, /cocktail|pétillant|sangria|punch|kir/i, "verre (12,5 cl)", "glass (12.5 cl)", 125], [/^0603/, /^vin(?!aigre)/i, "verre (12,5 cl)", "glass (12.5 cl)", 125], [/^0603/, /./, "verre (4 cl)", "glass (4 cl)", 40],
  // sucré
  [/^0701/, /miel|sirop|caramel/i, "cuillère à café", "teaspoon", 10], [/^0701/, /./, "cuillère à café", "teaspoon", 5],
  [/^0702/, /pâte à tartiner/i, "cuillère à soupe", "tablespoon", 15], [/^0702/, /^barre/i, "barre", "bar", 45], [/^0702/, /bouchée|rocher/i, "pièce", "piece", 12], [/^0702/, /cacahuète|dragéif/i, "poignée", "handful", 30], [/^0702/, /./, "carré", "square", 5],
  [/^0703/, /chewing/i, "pièce", "piece", 2], [/^0703/, /chouchou|praline/i, "poignée", "handful", 30], [/^0703/, /marron|nougat|pâte de fruits|calisson|fruit confit/i, "pièce", "piece", 15], [/^0703/, /pastille/i, "pastille", "mint", 1], [/^0703/, /./, "bonbon", "sweet", 5],
  [/^0704/, /./, "cuillère à soupe", "tablespoon", 15],
  [/^0705/, /amandes/i, "pièce", "piece", 90], [/^0705/, /croissant/i, "croissant", "croissant", 45], [/^0705/, /chouquette/i, "chouquette", "chouquette", 10], [/^0705/, /raisins \(vien/i, "pain aux raisins", "pain aux raisins", 100], [/^0705/, /pain au lait/i, "pain au lait", "milk bun", 35], [/^0705/, /couronne|panettone/i, "part", "slice", 80], [/^0705/, /./, "tranche", "slice", 40],
  [/^0706/, /^cookie/i, "cookie", "cookie", 25], [/^0706/, /génoise|moelleux/i, "pièce", "piece", 25], [/^0706/, /goûter|\(sandwiché\)/i, "biscuit", "biscuit", 20], [/^0706/, /petit déjeuner/i, "biscuit", "biscuit", 13], [/^0706/, /dentelle|gaufrette|cône|cigarette/i, "pièce", "piece", 6], [/^0706/, /tartelette|florentin|meringue|macaron/i, "pièce", "piece", 15], [/^0706/, /galette de (maïs|riz)/i, "galette soufflée", "rice cake", 15], [/^0706/, /./, "biscuit", "biscuit", 9],
  [/^0707/, /./, "bol", "bowl", 40], [/^0708/, /./, "barre", "bar", 25],
  [/^0709/, /^crêpe fourrée/i, "crêpe", "crêpe", 80], [/^0709/, /^crêpe/i, "crêpe", "crêpe", 50], [/^0709/, /sarrasin/i, "galette", "wrap", 80], [/^0709/, /éclair/i, "éclair", "éclair", 80], [/^0709/, /^madeleine/i, "madeleine", "madeleine", 25], [/^0709/, /^muffin/i, "muffin", "muffin", 90], [/^0709/, /^pancake/i, "pancake", "pancake", 40],
  [/^0709/, /^gaufre (crou|fine)/i, "gaufre", "waffle", 25], [/^0709/, /^gaufre/i, "gaufre", "waffle", 60], [/^0709/, /^beignet/i, "pièce", "piece", 60], [/^0709/, /^macaron/i, "macaron", "macaron", 20], [/^0709/, /financier|^rocher|^barre/i, "pièce", "piece", 30], [/^0709/, /pain d'épices|\bcake|quatre-quarts|marbré|yaourt|moelleux (nature|au citron|aux)/i, "tranche", "slice", 40], [/^0709/, /canelé|baklava/i, "pièce", "piece", 50], [/^0709/, /./, "part", "slice", 100],
  [/^0801/, /mini/i, "pièce", "piece", 25], [/^080[12]/, /barre/i, "barre", "bar", 45], [/^080[12]/, /cône|bâtonnet/i, "pièce", "piece", 70], [/^080[12]/, /\bpot\b/i, "pot", "pot", 70], [/^080[12]/, /./, "boule", "scoop", 50], [/^0803/, /./, "portion", "portion", 100],
  // matières grasses, sauces, aides culinaires
  [/^0901|^0903/, /./, "noisette", "knob", 10], [/^0902/, /./, "cuillère à soupe", "tablespoon", 10],
  [/^1001/, /tomate|bolognaise|coulis/i, "portion", "portion", 80], [/^1001/, /./, "cuillère à soupe", "tablespoon", 15],
  [/^1002/, /^cornichon/i, "cornichon", "gherkin", 10], [/^1002/, /^olive/i, "olive", "olive", 4], [/^1002/, /moutarde/i, "cuillère à café", "teaspoon", 5], [/^1002/, /vinaigre/i, "cuillère à soupe", "tablespoon", 15], [/^1009/, /./, "portion", "portion", 100], [/^1010/, /./, "cuillère à soupe", "tablespoon", 20],
];
const units = [], out = {}, view = {}, none = [];
for (const [name, , , , , , , g] of foods){
  const r = RULES.find(([a, b, , , , c]) => a.test(g) && b.test(name) && (!c || (c === "cuit") === COOKED.test(name)));
  if (!r || !r[2]){ none.push(g + " " + name); continue; }
  const u = [r[2], r[3], r[4]], k = JSON.stringify(u);
  let i = units.findIndex(x => JSON.stringify(x) === k); if (i < 0) i = units.push(u) - 1;
  out[name] = i; (view[k] = view[k] || []).push(name);
}
const json = JSON.stringify({ u: units, f: out });
fs.writeFileSync(path.join(D, "portions.json"), json);
if (process.env.VOIR){ for (const k in view) console.log(`${k} (${view[k].length})\n   ` + view[k].filter((x, i) => i % Math.ceil(view[k].length / 14) === 0).map(x => x.slice(0, 44)).join(" ; ")); console.log("SANS (" + none.length + ")\n" + none.filter(x => !/^10|^030[45]|^090/.test(x)).map(x => x.slice(0, 60)).join(" ; ")); }
console.log(Object.keys(out).length, "aliments avec une portion,", none.length, "sans, md5", crypto.createHash("md5").update(json).digest("hex"));
