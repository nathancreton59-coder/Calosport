// Calosport — recettes pour sportifs (rédigées pour Calosport, déc. 2026).
// Les calories et macros par part sont calculées à partir des quantités d'ingrédients (valeurs pour 100 g,
// moyennes des tables nutritionnelles, aliments crus sauf mention). À faire relire par un diététicien.

// kcal, protéines, glucides, lipides pour 100 g
const NUTRI = {
  avoine: [370, 13.5, 58.7, 7], lait: [46, 3.3, 4.8, 1.6], banane: [90, 1.1, 20.5, 0.3], oeuf: [140, 12.5, 0.7, 9.7],
  blanc_oeuf: [48, 10.5, 0.7, 0.2], pain_complet: [245, 9.5, 41, 3.3], fromage_blanc: [50, 7.5, 4, 0.2], skyr: [62, 10.5, 4, 0.2],
  miel: [320, 0.4, 80, 0], fruits_rouges: [50, 1, 10, 0.3], whey: [380, 78, 7, 5], beurre_cacahuete: [600, 25, 13, 50],
  amandes: [600, 21, 8, 52], poulet: [110, 23, 0, 1.8], dinde: [105, 23, 0, 1.5], boeuf_5: [125, 21, 0, 5],
  saumon: [200, 20, 0, 13], thon: [110, 25, 0, 1], cabillaud: [80, 18, 0, 0.7], jambon: [110, 20, 1, 3],
  riz: [355, 7.5, 78, 0.8], pates: [355, 12.5, 71, 1.8], quinoa: [360, 14, 60, 6], semoule: [360, 12, 73, 1.5],
  patate_douce: [86, 1.6, 20, 0.1], pomme_de_terre: [80, 2, 17, 0.1], lentilles_corail: [330, 24, 48, 1.3],
  pois_chiches: [140, 7.5, 20, 2.5], haricots_rouges: [120, 8.5, 17, 0.5], brocoli: [35, 3, 4, 0.4], courgette: [17, 1.2, 2.5, 0.3],
  poivron: [30, 1, 5, 0.3], oignon: [40, 1.1, 8, 0.1], tomate: [18, 0.9, 3, 0.2], tomates_concassees: [25, 1.3, 4, 0.2],
  epinards: [25, 3, 1.5, 0.4], carotte: [37, 0.8, 7.5, 0.2], salade: [15, 1.3, 1.5, 0.2], concombre: [13, 0.6, 2, 0.1],
  avocat: [165, 2, 2, 15], huile: [900, 0, 0, 100], lait_coco_leger: [110, 1, 3, 10], sauce_soja: [60, 8, 5, 0.5],
  feta: [260, 15, 1, 21], mozzarella_light: [165, 19, 1.5, 9], emmental: [380, 28, 0, 29], parmesan: [400, 33, 0, 29],
  tortilla: [300, 8.5, 50, 7], pain_burger: [270, 9, 49, 4.5], cacao: [230, 20, 25, 14], chocolat_noir: [580, 8, 33, 43],
  pomme: [52, 0.3, 12, 0.2], chia: [490, 17, 8, 31], mais: [85, 3, 15, 1.2], tofu: [125, 13, 1.5, 7.5],
  haricots_verts: [31, 1.8, 4.5, 0.2], champignons: [22, 3, 1, 0.3], nouilles: [370, 13, 70, 3], pesto: [450, 5, 6, 45],
  potiron: [26, 1, 5, 0.1], endive: [17, 1, 2.5, 0.2], biere: [43, 0.5, 3.5, 0], pain_epices: [330, 4, 75, 1.5],
  galette_riz: [385, 8, 80, 3], houmous: [300, 8, 15, 23], noix: [650, 15, 7, 65], yaourt_grec: [120, 6, 4, 9.5],
  cottage: [100, 11.5, 3, 4.5], boudoirs: [390, 8, 82, 4], creme_legere: [165, 3, 4, 15], boeuf_braise: [140, 22, 0, 6],
  aubergine: [25, 1, 4, 0.2], maizena: [350, 0.3, 87, 0.1], eau: [0, 0, 0, 0], pain_mie_complet: [250, 9, 43, 4], haricots_blancs: [110, 7, 16, 0.6],
};

// Poids une fois cuit / poids cru (pour estimer le poids d'une part dans l'assiette) ; 1 si absent
const COOK = {
  riz: 2.6, pates: 2.2, quinoa: 2.7, semoule: 2.3, lentilles_corail: 2.3, nouilles: 2.3,
  poulet: 0.75, dinde: 0.75, boeuf_5: 0.75, boeuf_braise: 0.7, saumon: 0.8, cabillaud: 0.8, tofu: 0.9,
  pomme_de_terre: 0.9, patate_douce: 0.85, courgette: 0.7, poivron: 0.75, oignon: 0.6, epinards: 0.3,
  brocoli: 0.9, carotte: 0.9, tomates_concassees: 0.7, champignons: 0.6, haricots_verts: 0.9, potiron: 0.85,
  endive: 0.6, aubergine: 0.65, biere: 0.4, lait_coco_leger: 0.8,
};

// cat : petit-dej | plat | collation | dessert — tags : seche, masse, maintien, vegetarien, budget
// ing : [clé NUTRI, grammes, libellé affiché]
const RECIPES = [
  { id: "porridge-banane", nom: "Porridge banane et beurre de cacahuète", emoji: "🥣", cat: "petit-dej", temps: 10, parts: 1, tags: ["masse", "maintien", "vegetarien", "budget"],
    ing: [["avoine", 70, "70 g de flocons d'avoine"], ["lait", 250, "250 ml de lait demi-écrémé"], ["banane", 120, "1 banane"], ["beurre_cacahuete", 15, "1 c. à soupe de beurre de cacahuète"]],
    etapes: ["Verse les flocons et le lait dans une casserole.", "Fais cuire 4-5 min à feu moyen en remuant, jusqu'à ce que ça épaississe.", "Ajoute la banane en rondelles et le beurre de cacahuète sur le dessus."] },
  { id: "pancakes-proteines", nom: "Pancakes protéinés", emoji: "🥞", cat: "petit-dej", temps: 15, parts: 1, tags: ["seche", "maintien", "vegetarien"],
    ing: [["avoine", 60, "60 g de flocons d'avoine"], ["blanc_oeuf", 150, "150 g de blancs d'œufs (5 blancs)"], ["banane", 100, "1 petite banane"], ["whey", 20, "20 g de whey vanille"]],
    etapes: ["Mixe tous les ingrédients jusqu'à obtenir une pâte lisse.", "Dans une poêle antiadhésive chaude, verse de petites louches de pâte.", "Retourne quand des bulles apparaissent (environ 1 min 30 par face). Donne 4 à 5 pancakes."] },
  { id: "omelette-epinards", nom: "Omelette épinards et feta", emoji: "🍳", cat: "petit-dej", temps: 10, parts: 1, tags: ["seche", "vegetarien"],
    ing: [["oeuf", 165, "3 œufs"], ["epinards", 80, "80 g d'épinards frais"], ["feta", 30, "30 g de feta"], ["huile", 5, "1 c. à café d'huile d'olive"]],
    etapes: ["Fais tomber les épinards 1 min dans la poêle avec l'huile.", "Ajoute les œufs battus, sel et poivre.", "Émiette la feta dessus, plie l'omelette quand le dessous est pris."] },
  { id: "overnight-oats", nom: "Overnight oats au chocolat", emoji: "🫙", cat: "petit-dej", temps: 5, parts: 1, tags: ["maintien", "vegetarien"], nuit: true,
    ing: [["avoine", 60, "60 g de flocons d'avoine"], ["lait", 150, "150 ml de lait"], ["skyr", 150, "150 g de skyr"], ["cacao", 10, "2 c. à café de cacao non sucré"], ["miel", 10, "1 c. à café de miel"]],
    etapes: ["Mélange tout dans un bocal.", "Ferme et laisse au frigo toute la nuit.", "Le matin, mélange et déguste froid."] },
  { id: "bowl-skyr", nom: "Bowl skyr, fruits rouges et amandes", emoji: "🍓", cat: "petit-dej", temps: 5, parts: 1, tags: ["seche", "vegetarien"],
    ing: [["skyr", 250, "250 g de skyr"], ["fruits_rouges", 100, "100 g de fruits rouges (surgelés ok)"], ["amandes", 15, "15 g d'amandes"], ["miel", 10, "1 c. à café de miel"]],
    etapes: ["Verse le skyr dans un bol.", "Ajoute les fruits rouges, les amandes concassées et le miel."] },
  { id: "tartines-avocat", nom: "Tartines avocat et œufs", emoji: "🥑", cat: "petit-dej", temps: 10, parts: 1, tags: ["maintien", "vegetarien"],
    ing: [["pain_complet", 80, "2 tranches de pain complet"], ["avocat", 70, "1/2 avocat"], ["oeuf", 110, "2 œufs"]],
    etapes: ["Fais cuire les œufs 6 min dans l'eau bouillante (mollets) ou au plat.", "Toaste le pain et écrase l'avocat dessus avec sel, poivre et un filet de citron.", "Pose les œufs sur les tartines."] },
  { id: "poulet-curry", nom: "Poulet curry et riz basmati", emoji: "🍛", cat: "plat", temps: 25, parts: 2, tags: ["masse"],
    ing: [["poulet", 300, "300 g de blanc de poulet"], ["riz", 150, "150 g de riz basmati (cru)"], ["lait_coco_leger", 200, "200 ml de lait de coco léger"], ["oignon", 100, "1 oignon"], ["tomates_concassees", 200, "200 g de tomates concassées"], ["huile", 10, "1 c. à soupe d'huile"]],
    etapes: ["Lance la cuisson du riz.", "Fais revenir l'oignon émincé dans l'huile, puis le poulet en dés 5 min.", "Ajoute 2 c. à café de curry, les tomates et le lait de coco. Laisse mijoter 10 min.", "Sers avec le riz."] },
  { id: "bolognaise", nom: "Pâtes bolognaise maison", emoji: "🍝", cat: "plat", temps: 30, parts: 3, tags: ["masse", "budget"],
    ing: [["pates", 300, "300 g de pâtes (crues)"], ["boeuf_5", 400, "400 g de bœuf haché 5 %"], ["tomates_concassees", 400, "400 g de tomates concassées"], ["oignon", 100, "1 oignon"], ["carotte", 100, "1 carotte"], ["huile", 10, "1 c. à soupe d'huile d'olive"], ["parmesan", 30, "30 g de parmesan"]],
    etapes: ["Fais revenir l'oignon et la carotte râpée dans l'huile 3 min.", "Ajoute la viande, fais-la dorer, puis les tomates, sel, poivre, herbes. Mijote 15 min.", "Cuis les pâtes, mélange avec la sauce et parsème de parmesan."] },
  { id: "saumon-patate-douce", nom: "Saumon, patate douce et brocolis", emoji: "🐟", cat: "plat", temps: 30, parts: 2, tags: ["maintien"],
    ing: [["saumon", 300, "2 pavés de saumon (300 g)"], ["patate_douce", 400, "2 patates douces moyennes"], ["brocoli", 300, "300 g de brocolis"], ["huile", 10, "1 c. à soupe d'huile d'olive"]],
    etapes: ["Coupe les patates douces en cubes, mélange avec l'huile et enfourne 25 min à 200 °C.", "Ajoute le saumon sur la plaque pour les 12 dernières minutes.", "Fais cuire les brocolis 6 min à la vapeur."] },
  { id: "chili", nom: "Chili con carne", emoji: "🌶️", cat: "plat", temps: 40, parts: 4, tags: ["masse", "budget"],
    ing: [["boeuf_5", 500, "500 g de bœuf haché 5 %"], ["haricots_rouges", 400, "1 boîte de haricots rouges égouttés"], ["tomates_concassees", 400, "400 g de tomates concassées"], ["oignon", 150, "1 gros oignon"], ["poivron", 150, "1 poivron"], ["riz", 240, "240 g de riz (cru)"], ["huile", 10, "1 c. à soupe d'huile"]],
    etapes: ["Fais revenir oignon et poivron dans l'huile, puis la viande.", "Ajoute cumin, paprika, piment, les tomates et les haricots. Mijote 25 min.", "Sers avec le riz."] },
  { id: "wraps-poulet", nom: "Wraps poulet et crudités", emoji: "🌯", cat: "plat", temps: 15, parts: 2, tags: ["seche"],
    ing: [["tortilla", 120, "2 grandes tortillas"], ["poulet", 250, "250 g de blanc de poulet"], ["salade", 60, "1 poignée de salade"], ["tomate", 100, "1 tomate"], ["mais", 60, "60 g de maïs"], ["skyr", 60, "60 g de skyr (sauce)"], ["huile", 5, "1 c. à café d'huile"]],
    etapes: ["Fais griller le poulet en lamelles avec l'huile et des épices.", "Mélange le skyr avec sel, poivre, ail et ciboulette pour la sauce.", "Garnis les tortillas et roule-les bien serré."] },
  { id: "salade-quinoa", nom: "Salade quinoa, pois chiches et feta", emoji: "🥗", cat: "plat", temps: 20, parts: 2, tags: ["maintien", "vegetarien"],
    ing: [["quinoa", 120, "120 g de quinoa (cru)"], ["pois_chiches", 240, "1 boîte de pois chiches égouttés"], ["concombre", 150, "1/2 concombre"], ["tomate", 150, "2 tomates"], ["feta", 60, "60 g de feta"], ["huile", 15, "1 c. à soupe d'huile d'olive"]],
    etapes: ["Cuis le quinoa 12 min, rince-le à l'eau froide.", "Coupe concombre et tomates en dés.", "Mélange tout avec l'huile, du citron, sel et poivre. Émiette la feta."] },
  { id: "dahl", nom: "Dahl de lentilles corail", emoji: "🍲", cat: "plat", temps: 30, parts: 3, tags: ["maintien", "vegetarien", "budget"],
    ing: [["lentilles_corail", 250, "250 g de lentilles corail"], ["lait_coco_leger", 200, "200 ml de lait de coco léger"], ["tomates_concassees", 400, "400 g de tomates concassées"], ["oignon", 100, "1 oignon"], ["epinards", 100, "100 g d'épinards"], ["huile", 10, "1 c. à soupe d'huile"], ["riz", 180, "180 g de riz (cru)"]],
    etapes: ["Fais revenir l'oignon dans l'huile avec curry, cumin et gingembre.", "Ajoute les lentilles rincées, les tomates, le lait de coco et 400 ml d'eau. Cuis 20 min.", "Ajoute les épinards en fin de cuisson et sers avec le riz."] },
  { id: "burger", nom: "Burger maison", emoji: "🍔", cat: "plat", temps: 20, parts: 2, tags: ["masse"],
    ing: [["pain_burger", 140, "2 pains burger"], ["boeuf_5", 300, "2 steaks de bœuf 5 % (150 g)"], ["emmental", 40, "2 tranches d'emmental"], ["salade", 30, "salade"], ["tomate", 80, "1 tomate"], ["oignon", 40, "1/2 oignon rouge"]],
    etapes: ["Fais cuire les steaks à la poêle 3 min par face, pose le fromage dessus à la fin.", "Toaste les pains.", "Monte les burgers : salade, tomate, steak, oignon."] },
  { id: "riz-cantonais", nom: "Riz cantonais au poulet", emoji: "🍚", cat: "plat", temps: 20, parts: 2, tags: ["masse", "budget"],
    ing: [["riz", 150, "150 g de riz (cru, idéalement cuit la veille)"], ["poulet", 250, "250 g de poulet"], ["oeuf", 110, "2 œufs"], ["mais", 80, "80 g de maïs"], ["carotte", 80, "1 carotte"], ["sauce_soja", 20, "2 c. à soupe de sauce soja"], ["huile", 10, "1 c. à soupe d'huile"]],
    etapes: ["Fais sauter le poulet en dés dans l'huile, réserve.", "Brouille les œufs dans la même poêle, ajoute la carotte râpée et le maïs.", "Ajoute le riz cuit, le poulet et la sauce soja, fais sauter 3 min."] },
  { id: "cabillaud-courgettes", nom: "Cabillaud, riz et courgettes", emoji: "🐠", cat: "plat", temps: 25, parts: 2, tags: ["seche"],
    ing: [["cabillaud", 350, "2 dos de cabillaud (350 g)"], ["riz", 140, "140 g de riz (cru)"], ["courgette", 400, "2 courgettes"], ["tomate", 100, "1 tomate"], ["huile", 10, "1 c. à soupe d'huile d'olive"]],
    etapes: ["Lance la cuisson du riz.", "Fais revenir les courgettes en rondelles et la tomate dans l'huile 10 min.", "Pose le cabillaud dessus, couvre et cuis 8 min. Citron, sel, poivre."] },
  { id: "gratin-thon", nom: "Gratin de pâtes au thon", emoji: "🧀", cat: "plat", temps: 35, parts: 3, tags: ["masse", "budget"],
    ing: [["pates", 270, "270 g de pâtes (crues)"], ["thon", 280, "2 boîtes de thon au naturel égoutté"], ["tomates_concassees", 400, "400 g de tomates concassées"], ["mozzarella_light", 125, "1 mozzarella allégée"], ["oignon", 80, "1 petit oignon"]],
    etapes: ["Cuis les pâtes 2 min de moins qu'indiqué.", "Mélange-les avec le thon, les tomates et l'oignon émincé dans un plat.", "Couvre de mozzarella et enfourne 15 min à 200 °C."] },
  { id: "poelee-dinde", nom: "Poêlée de dinde et légumes", emoji: "🥘", cat: "plat", temps: 20, parts: 2, tags: ["seche", "budget"],
    ing: [["dinde", 300, "300 g d'escalope de dinde"], ["poivron", 200, "1 poivron"], ["courgette", 200, "1 courgette"], ["oignon", 80, "1 oignon"], ["pomme_de_terre", 400, "400 g de pommes de terre"], ["huile", 10, "1 c. à soupe d'huile"]],
    etapes: ["Cuis les pommes de terre en cubes 10 min à l'eau.", "Fais dorer la dinde en lanières dans l'huile, ajoute les légumes émincés.", "Ajoute les pommes de terre, paprika, sel, poivre, et fais sauter 5 min."] },
  { id: "tofu-saute", nom: "Tofu sauté, riz et brocolis", emoji: "🥦", cat: "plat", temps: 20, parts: 2, tags: ["vegetarien", "maintien"],
    ing: [["tofu", 300, "300 g de tofu ferme"], ["riz", 140, "140 g de riz (cru)"], ["brocoli", 300, "300 g de brocolis"], ["sauce_soja", 25, "2 c. à soupe de sauce soja"], ["huile", 10, "1 c. à soupe d'huile"]],
    etapes: ["Lance le riz et cuis les brocolis 5 min à la vapeur.", "Fais dorer le tofu en cubes dans l'huile 8 min.", "Ajoute les brocolis et la sauce soja, mélange et sers sur le riz."] },
  { id: "hachis-parmentier", nom: "Hachis parmentier léger", emoji: "🥔", cat: "plat", temps: 45, parts: 4, tags: ["maintien", "budget"],
    ing: [["boeuf_5", 500, "500 g de bœuf haché 5 %"], ["pomme_de_terre", 1000, "1 kg de pommes de terre"], ["lait", 150, "150 ml de lait"], ["oignon", 100, "1 oignon"], ["carotte", 150, "2 carottes"], ["emmental", 60, "60 g d'emmental râpé"]],
    etapes: ["Cuis les pommes de terre 20 min, écrase-les avec le lait chaud.", "Fais revenir l'oignon, les carottes râpées et la viande.", "Viande au fond du plat, purée dessus, emmental, 15 min à 200 °C."] },
  { id: "shakshuka", nom: "Shakshuka", emoji: "🍅", cat: "plat", temps: 25, parts: 2, tags: ["seche", "vegetarien", "budget"],
    ing: [["oeuf", 220, "4 œufs"], ["tomates_concassees", 400, "400 g de tomates concassées"], ["poivron", 200, "1 poivron"], ["oignon", 100, "1 oignon"], ["huile", 10, "1 c. à soupe d'huile d'olive"], ["pain_complet", 100, "100 g de pain complet"]],
    etapes: ["Fais revenir oignon et poivron dans l'huile 5 min.", "Ajoute les tomates, cumin, paprika, et laisse mijoter 10 min.", "Creuse 4 trous, casse les œufs dedans, couvre 6 min. Sers avec le pain."] },
  { id: "couscous", nom: "Couscous poulet et légumes", emoji: "🫕", cat: "plat", temps: 40, parts: 3, tags: ["masse", "maintien"],
    ing: [["semoule", 210, "210 g de semoule"], ["poulet", 400, "400 g de poulet"], ["pois_chiches", 240, "1 boîte de pois chiches"], ["carotte", 200, "2 carottes"], ["courgette", 250, "1 courgette"], ["tomates_concassees", 200, "200 g de tomates concassées"], ["huile", 10, "1 c. à soupe d'huile"]],
    etapes: ["Fais dorer le poulet dans l'huile avec ras el hanout.", "Ajoute les légumes en morceaux, les tomates et 500 ml d'eau. Mijote 25 min, puis les pois chiches.", "Prépare la semoule avec le même volume d'eau bouillante, et sers."] },
  { id: "smoothie-whey", nom: "Smoothie banane, avoine et whey", emoji: "🥤", cat: "collation", temps: 5, parts: 1, tags: ["masse"],
    ing: [["lait", 300, "300 ml de lait"], ["banane", 120, "1 banane"], ["whey", 30, "30 g de whey"], ["avoine", 30, "30 g de flocons d'avoine"], ["beurre_cacahuete", 15, "1 c. à soupe de beurre de cacahuète"]],
    etapes: ["Mets tout dans un blender.", "Mixe 30 secondes, c'est prêt."] },
  { id: "energy-balls", nom: "Energy balls avoine et chocolat", emoji: "🍫", cat: "collation", temps: 15, parts: 5, tags: ["masse", "vegetarien"], unite: "2 boules",
    ing: [["avoine", 120, "120 g de flocons d'avoine"], ["beurre_cacahuete", 80, "80 g de beurre de cacahuète"], ["miel", 50, "50 g de miel"], ["chocolat_noir", 40, "40 g de chocolat noir en pépites"], ["whey", 30, "30 g de whey"]],
    etapes: ["Mélange tous les ingrédients dans un saladier.", "Forme 10 boules avec les mains.", "Laisse 30 min au frigo. Se garde 5 jours."] },
  { id: "fromage-blanc-cacao", nom: "Fromage blanc protéiné au cacao", emoji: "🍮", cat: "collation", temps: 3, parts: 1, tags: ["seche", "vegetarien", "budget"],
    ing: [["fromage_blanc", 250, "250 g de fromage blanc 0 %"], ["cacao", 8, "1 c. à soupe de cacao non sucré"], ["miel", 10, "1 c. à café de miel"]],
    etapes: ["Mélange le fromage blanc avec le cacao et le miel.", "Tu peux ajouter quelques fruits rouges."] },
  { id: "muffins-oeufs", nom: "Muffins aux œufs, jambon et légumes", emoji: "🧁", cat: "collation", temps: 25, parts: 3, tags: ["seche"], unite: "2 muffins",
    ing: [["oeuf", 330, "6 œufs"], ["jambon", 100, "2 tranches de jambon"], ["poivron", 100, "1/2 poivron"], ["epinards", 60, "1 poignée d'épinards"], ["emmental", 40, "40 g d'emmental râpé"]],
    etapes: ["Bats les œufs, ajoute le jambon et les légumes coupés fin, l'emmental, sel, poivre.", "Remplis 6 moules à muffins.", "Enfourne 18 min à 180 °C. Se garde 3 jours au frigo."] },
  { id: "banana-bread", nom: "Banana bread protéiné", emoji: "🍌", cat: "dessert", temps: 50, parts: 8, tags: ["maintien", "vegetarien"], unite: "1 tranche",
    ing: [["banane", 300, "3 bananes bien mûres"], ["avoine", 150, "150 g de flocons d'avoine mixés"], ["oeuf", 110, "2 œufs"], ["whey", 60, "60 g de whey"], ["skyr", 150, "150 g de skyr"], ["miel", 30, "30 g de miel"], ["chocolat_noir", 30, "30 g de pépites de chocolat noir"]],
    etapes: ["Écrase les bananes, ajoute œufs, skyr et miel.", "Ajoute l'avoine mixée, la whey, 1 sachet de levure et les pépites.", "Verse dans un moule à cake, 40 min à 180 °C. Coupe en 8 tranches."] },
  { id: "mug-cake", nom: "Mug cake chocolat protéiné", emoji: "☕", cat: "dessert", temps: 5, parts: 1, tags: ["seche"],
    ing: [["whey", 30, "30 g de whey chocolat"], ["avoine", 20, "20 g de flocons d'avoine mixés"], ["oeuf", 55, "1 œuf"], ["lait", 50, "50 ml de lait"], ["cacao", 8, "1 c. à soupe de cacao"], ["chocolat_noir", 10, "1 carré de chocolat noir"]],
    etapes: ["Mélange tout dans une grande tasse, enfonce le carré de chocolat au centre.", "Micro-ondes 1 min à 1 min 30 (800 W)."] },
  { id: "pudding-chia", nom: "Pudding de chia aux fruits rouges", emoji: "🫐", cat: "dessert", temps: 5, parts: 2, tags: ["maintien", "vegetarien"], nuit: true,
    ing: [["chia", 40, "40 g de graines de chia"], ["lait", 300, "300 ml de lait"], ["fruits_rouges", 150, "150 g de fruits rouges"], ["miel", 15, "1 c. à soupe de miel"]],
    etapes: ["Mélange les graines de chia, le lait et le miel dans 2 verrines.", "Laisse au frigo au moins 4 h (ou la nuit).", "Ajoute les fruits rouges au moment de servir."] },
  { id: "pommes-four", nom: "Pommes au four, skyr et amandes", emoji: "🍎", cat: "dessert", temps: 25, parts: 2, tags: ["seche", "vegetarien", "budget"],
    ing: [["pomme", 300, "2 pommes"], ["skyr", 200, "200 g de skyr"], ["amandes", 20, "20 g d'amandes effilées"], ["miel", 15, "1 c. à soupe de miel"]],
    etapes: ["Coupe les pommes en quartiers, saupoudre de cannelle, 20 min à 180 °C.", "Sers tiède sur le skyr, avec les amandes et le miel."] },
  // ---------- ajoutées le 14 déc. 2026 ----------
  { id: "oeufs-brouilles", nom: "Œufs brouillés et toasts complets", emoji: "🍞", cat: "petit-dej", temps: 10, parts: 1, tags: ["maintien", "vegetarien", "budget"],
    ing: [["oeuf", 165, "3 œufs"], ["pain_complet", 80, "2 tranches de pain complet"], ["tomate", 100, "1 tomate"], ["huile", 5, "1 c. à café d'huile ou de beurre"]],
    etapes: ["Bats les œufs avec sel et poivre.", "Cuis-les à feu doux dans la poêle huilée en remuant sans arrêt, retire-les encore crémeux.", "Sers sur les toasts avec la tomate en tranches."] },
  { id: "yaourt-grec-noix", nom: "Yaourt grec, miel et noix", emoji: "🍯", cat: "collation", temps: 3, parts: 1, tags: ["maintien", "vegetarien"],
    ing: [["yaourt_grec", 150, "150 g de yaourt grec"], ["miel", 10, "1 c. à café de miel"], ["noix", 15, "15 g de cerneaux de noix"]],
    etapes: ["Verse le yaourt dans un bol, ajoute le miel et les noix concassées."] },
  { id: "galettes-riz-cacahuete", nom: "Galettes de riz, beurre de cacahuète et banane", emoji: "🍘", cat: "collation", temps: 3, parts: 1, tags: ["masse", "vegetarien", "budget"],
    ing: [["galette_riz", 30, "3 galettes de riz"], ["beurre_cacahuete", 20, "20 g de beurre de cacahuète"], ["banane", 100, "1 petite banane"]],
    etapes: ["Tartine les galettes de beurre de cacahuète.", "Ajoute la banane en rondelles. Idéal 1 h avant l'entraînement."] },
  { id: "houmous-crudites", nom: "Houmous et crudités", emoji: "🥕", cat: "collation", temps: 5, parts: 1, tags: ["seche", "vegetarien"],
    ing: [["houmous", 60, "60 g de houmous"], ["carotte", 100, "1 carotte"], ["concombre", 100, "1/3 de concombre"], ["poivron", 80, "1/2 poivron"]],
    etapes: ["Coupe les légumes en bâtonnets.", "Trempe-les dans le houmous."] },
  { id: "cottage-tartines", nom: "Tartines cottage cheese et concombre", emoji: "🥒", cat: "collation", temps: 5, parts: 1, tags: ["seche", "vegetarien"],
    ing: [["pain_complet", 60, "2 petites tranches de pain complet"], ["cottage", 150, "150 g de cottage cheese"], ["concombre", 80, "quelques rondelles de concombre"]],
    etapes: ["Étale le cottage cheese sur le pain.", "Ajoute le concombre, sel, poivre et ciboulette."] },
  { id: "steak-haricots-verts", nom: "Steak haché, haricots verts et pommes de terre", emoji: "🥩", cat: "plat", temps: 25, parts: 1, tags: ["maintien", "budget"],
    ing: [["boeuf_5", 150, "1 steak haché 5 % (150 g)"], ["haricots_verts", 200, "200 g de haricots verts"], ["pomme_de_terre", 250, "250 g de pommes de terre"], ["huile", 5, "1 c. à café d'huile"]],
    etapes: ["Cuis les pommes de terre 20 min à l'eau (ou vapeur) et les haricots verts 10 min.", "Saisis le steak 2-3 min par face dans l'huile.", "Assaisonne et sers."] },
  { id: "salade-nicoise", nom: "Salade niçoise", emoji: "🥗", cat: "plat", temps: 20, parts: 2, tags: ["seche"],
    ing: [["thon", 140, "1 boîte de thon au naturel égoutté"], ["oeuf", 110, "2 œufs durs"], ["pomme_de_terre", 250, "250 g de pommes de terre"], ["haricots_verts", 150, "150 g de haricots verts"], ["tomate", 200, "2 tomates"], ["salade", 80, "salade"], ["huile", 15, "1 c. à soupe d'huile d'olive"]],
    etapes: ["Cuis pommes de terre, haricots verts et œufs (10 min pour des œufs durs).", "Laisse refroidir, coupe en morceaux.", "Assemble avec la salade, les tomates et le thon. Huile, vinaigre, sel, poivre."] },
  { id: "pates-pesto-poulet", nom: "Pâtes au pesto et poulet", emoji: "🌿", cat: "plat", temps: 20, parts: 2, tags: ["masse"],
    ing: [["pates", 180, "180 g de pâtes (crues)"], ["poulet", 250, "250 g de blanc de poulet"], ["pesto", 40, "2 c. à soupe de pesto"], ["tomate", 150, "10 tomates cerises"], ["parmesan", 15, "15 g de parmesan"]],
    etapes: ["Cuis les pâtes.", "Fais dorer le poulet en dés à la poêle.", "Mélange pâtes, poulet, pesto et tomates cerises coupées, parsème de parmesan."] },
  { id: "risotto-champignons", nom: "Risotto poulet et champignons", emoji: "🍄", cat: "plat", temps: 35, parts: 3, tags: ["maintien"],
    ing: [["riz", 240, "240 g de riz à risotto"], ["poulet", 300, "300 g de poulet"], ["champignons", 250, "250 g de champignons"], ["oignon", 80, "1 oignon"], ["parmesan", 30, "30 g de parmesan"], ["huile", 10, "1 c. à soupe d'huile d'olive"]],
    etapes: ["Fais revenir l'oignon et le poulet en dés dans l'huile, puis les champignons.", "Ajoute le riz, nacre-le 1 min, puis verse 1 L de bouillon chaud louche par louche en remuant (18 min).", "Hors du feu, ajoute le parmesan."] },
  { id: "wok-boeuf", nom: "Wok de bœuf aux légumes et nouilles", emoji: "🥢", cat: "plat", temps: 20, parts: 2, tags: ["masse"],
    ing: [["boeuf_5", 250, "250 g de bœuf en lanières"], ["nouilles", 140, "140 g de nouilles"], ["poivron", 150, "1 poivron"], ["carotte", 100, "1 carotte"], ["brocoli", 150, "150 g de brocolis"], ["sauce_soja", 25, "2 c. à soupe de sauce soja"], ["huile", 10, "1 c. à soupe d'huile"]],
    etapes: ["Cuis les nouilles selon le paquet.", "Saisis le bœuf 2 min dans le wok très chaud, réserve.", "Fais sauter les légumes 5 min, remets le bœuf, ajoute les nouilles et la sauce soja."] },
  { id: "poke-saumon", nom: "Poke bowl au saumon", emoji: "🍣", cat: "plat", temps: 20, parts: 2, tags: ["maintien"],
    ing: [["riz", 140, "140 g de riz (cru)"], ["saumon", 200, "200 g de saumon frais (qualité sashimi) ou cuit"], ["avocat", 100, "1 avocat"], ["concombre", 150, "1/2 concombre"], ["mais", 80, "80 g de maïs"], ["sauce_soja", 20, "2 c. à soupe de sauce soja"]],
    etapes: ["Cuis le riz et laisse-le tiédir (poids du riz cuit : environ 360 g).", "Coupe saumon, avocat et concombre en dés.", "Dresse dans des bols et arrose de sauce soja."] },
  { id: "quiche-sans-pate", nom: "Quiche sans pâte jambon et légumes", emoji: "🥧", cat: "plat", temps: 45, parts: 4, tags: ["seche"],
    ing: [["oeuf", 275, "5 œufs"], ["lait", 300, "300 ml de lait"], ["jambon", 150, "3 tranches de jambon"], ["courgette", 200, "1 courgette"], ["emmental", 60, "60 g d'emmental râpé"], ["maizena", 15, "2 c. à soupe de maïzena (facultatif)"]],
    etapes: ["Bats les œufs avec le lait, sel, poivre, muscade.", "Ajoute le jambon et la courgette en dés, l'emmental.", "Verse dans un moule et enfourne 35 min à 180 °C."] },
  { id: "lasagnes-legeres", nom: "Lasagnes légères", emoji: "🍝", cat: "plat", temps: 60, parts: 4, tags: ["masse", "budget"],
    ing: [["pates", 200, "200 g de feuilles de lasagne"], ["boeuf_5", 400, "400 g de bœuf haché 5 %"], ["tomates_concassees", 600, "600 g de tomates concassées"], ["oignon", 100, "1 oignon"], ["fromage_blanc", 250, "250 g de fromage blanc 0 % (à la place de la béchamel)"], ["mozzarella_light", 125, "1 mozzarella allégée"]],
    etapes: ["Prépare une sauce bolognaise : oignon, viande, tomates, 15 min.", "Mélange le fromage blanc avec sel, poivre et muscade.", "Alterne pâtes, sauce et fromage blanc dans un plat, finis par la mozzarella. 35 min à 180 °C."] },
  { id: "ratatouille-oeufs", nom: "Ratatouille et œufs au plat", emoji: "🍆", cat: "plat", temps: 40, parts: 2, tags: ["seche", "vegetarien", "budget"],
    ing: [["aubergine", 250, "1 aubergine"], ["courgette", 250, "1 courgette"], ["poivron", 150, "1 poivron"], ["tomates_concassees", 400, "400 g de tomates concassées"], ["oignon", 100, "1 oignon"], ["huile", 15, "1 c. à soupe d'huile d'olive"], ["oeuf", 220, "4 œufs"]],
    etapes: ["Coupe les légumes en dés et fais-les revenir dans l'huile 10 min.", "Ajoute les tomates, herbes de Provence, sel, poivre. Mijote 20 min.", "Cuis les œufs au plat et sers-les sur la ratatouille."] },
  { id: "soupe-lentilles", nom: "Soupe de légumes et lentilles", emoji: "🥣", cat: "plat", temps: 35, parts: 3, tags: ["seche", "vegetarien", "budget"],
    ing: [["lentilles_corail", 150, "150 g de lentilles corail"], ["carotte", 200, "2 carottes"], ["potiron", 300, "300 g de potiron ou butternut"], ["oignon", 100, "1 oignon"], ["huile", 10, "1 c. à soupe d'huile"], ["eau", 800, "1 L d'eau + 1 cube de bouillon"]],
    etapes: ["Fais revenir l'oignon dans l'huile, ajoute les légumes en morceaux et les lentilles.", "Couvre avec l'eau et le bouillon, cuis 25 min.", "Mixe et rectifie l'assaisonnement."] },
  { id: "tortilla-espagnole", nom: "Tortilla espagnole (omelette aux pommes de terre)", emoji: "🍳", cat: "plat", temps: 30, parts: 3, tags: ["vegetarien", "budget", "maintien"],
    ing: [["oeuf", 330, "6 œufs"], ["pomme_de_terre", 500, "500 g de pommes de terre"], ["oignon", 100, "1 oignon"], ["huile", 15, "1 c. à soupe d'huile d'olive"]],
    etapes: ["Coupe les pommes de terre en fines tranches et fais-les cuire 15 min à la poêle avec l'oignon et l'huile, à couvert.", "Verse les œufs battus salés dessus, cuis 6 min à feu doux.", "Retourne avec une assiette et cuis encore 3 min."] },
  { id: "croque-proteine", nom: "Croque-monsieur protéiné", emoji: "🥪", cat: "plat", temps: 15, parts: 1, tags: ["maintien"],
    ing: [["pain_mie_complet", 100, "4 tranches de pain de mie complet"], ["jambon", 80, "2 tranches de jambon"], ["emmental", 30, "30 g d'emmental"], ["fromage_blanc", 40, "2 c. à soupe de fromage blanc 0 %"]],
    etapes: ["Tartine le pain de fromage blanc, ajoute jambon et emmental.", "Referme et cuis 8 min au four à 200 °C ou à l'appareil à croque."] },
  { id: "tacos-poulet", nom: "Tacos de poulet, haricots et maïs", emoji: "🌮", cat: "plat", temps: 20, parts: 2, tags: ["masse"],
    ing: [["tortilla", 180, "4 petites tortillas"], ["poulet", 250, "250 g de poulet"], ["haricots_rouges", 150, "150 g de haricots rouges"], ["mais", 80, "80 g de maïs"], ["tomate", 100, "1 tomate"], ["skyr", 60, "60 g de skyr (crème)"]],
    etapes: ["Fais griller le poulet en lanières avec paprika et cumin.", "Réchauffe haricots et maïs.", "Garnis les tortillas, ajoute tomate en dés et skyr."] },
  { id: "endives-jambon", nom: "Endives au jambon (version légère)", emoji: "🧀", cat: "plat", temps: 50, parts: 3, tags: ["seche", "budget"],
    ing: [["endive", 600, "6 endives"], ["jambon", 180, "6 tranches de jambon"], ["lait", 400, "400 ml de lait demi-écrémé"], ["maizena", 30, "30 g de maïzena"], ["emmental", 60, "60 g d'emmental râpé"]],
    etapes: ["Cuis les endives 20 min à la vapeur, presse-les pour enlever l'eau.", "Fais une béchamel légère : lait + maïzena, sel, poivre, muscade, en remuant jusqu'à épaississement.", "Roule chaque endive dans une tranche de jambon, nappe de sauce, emmental, 20 min à 200 °C."] },
  { id: "carbonade-legere", nom: "Carbonade flamande légère", emoji: "🍺", cat: "plat", temps: 150, parts: 4, tags: ["masse"],
    ing: [["boeuf_braise", 600, "600 g de bœuf à braiser"], ["oignon", 300, "3 oignons"], ["biere", 330, "33 cl de bière brune"], ["pain_epices", 40, "1 tranche de pain d'épices"], ["huile", 10, "1 c. à soupe d'huile"], ["pomme_de_terre", 800, "800 g de pommes de terre"]],
    etapes: ["Fais dorer la viande en cubes dans l'huile, puis les oignons émincés.", "Ajoute la bière, le pain d'épices émietté, thym, laurier. Couvre et mijote 2 h à feu doux.", "Sers avec les pommes de terre vapeur (plutôt que des frites)."] },
  { id: "tiramisu-proteine", nom: "Tiramisu protéiné", emoji: "🍰", cat: "dessert", temps: 15, parts: 4, tags: ["maintien", "vegetarien"], nuit: true,
    ing: [["skyr", 400, "400 g de skyr"], ["boudoirs", 60, "8 biscuits boudoirs"], ["miel", 30, "30 g de miel"], ["cacao", 10, "cacao non sucré"], ["oeuf", 55, "1 œuf (jaune seulement, facultatif)"]],
    etapes: ["Mélange le skyr avec le miel (et le jaune d'œuf).", "Trempe rapidement les boudoirs dans un café froid, dispose-les dans des verrines.", "Couvre de crème au skyr, saupoudre de cacao. Au frigo au moins 4 h."] },
  { id: "crumble-pommes", nom: "Crumble pommes et avoine", emoji: "🥧", cat: "dessert", temps: 35, parts: 4, tags: ["maintien", "vegetarien", "budget"],
    ing: [["pomme", 600, "4 pommes"], ["avoine", 80, "80 g de flocons d'avoine"], ["amandes", 30, "30 g de poudre d'amande"], ["miel", 30, "30 g de miel"], ["huile", 20, "20 g de beurre ou d'huile de coco"]],
    etapes: ["Coupe les pommes en dés dans un plat, ajoute de la cannelle.", "Mélange avoine, amande, miel et beurre du bout des doigts, émiette sur les pommes.", "Enfourne 25 min à 180 °C."] },
];

// Calories et macros d'une part (arrondies)
function recipePerPortion(r){
  const t = [0, 0, 0, 0];
  let grams = 0, plate = 0;
  r.ing.forEach(([key, g]) => {
    const n = NUTRI[key];
    if (!n) return;
    for (let i = 0; i < 4; i++) t[i] += n[i] * g / 100;
    grams += g;
    plate += g * (r.cru ? 1 : (COOK[key] || 1));
  });
  // plate : poids d'une part dans l'assiette, arrondi à 10 g (estimation)
  return { kcal: Math.round(t[0] / r.parts), p: Math.round(t[1] / r.parts), g: Math.round(t[2] / r.parts), l: Math.round(t[3] / r.parts),
    grams: Math.round(grams / r.parts), plate: Math.round(plate / r.parts / 10) * 10 };
}

// ---------- Allergies et régimes (chantier 24) ----------
// Pour chaque restriction (clé enregistrée dans profiles.diet_prefs), les ingrédients NUTRI qui la contiennent.
// Choix prudents (ex. avoine comptée avec le gluten, chocolat noir avec le lait, nouilles et pain burger avec l'œuf).
// C'est une aide, pas une garantie : les produits du commerce peuvent contenir des traces (vérifier les étiquettes).
const DIET_ALLERGENS = {
  gluten: ["avoine", "pain_complet", "pates", "semoule", "tortilla", "pain_burger", "nouilles", "pain_epices", "boudoirs", "pain_mie_complet", "biere", "sauce_soja"],
  lactose: ["lait", "fromage_blanc", "skyr", "whey", "feta", "mozzarella_light", "emmental", "parmesan", "yaourt_grec", "cottage", "creme_legere", "pesto", "chocolat_noir"],
  porc: ["jambon"],
  fruits_coque: ["amandes", "noix", "beurre_cacahuete", "pesto"],
  oeuf: ["oeuf", "blanc_oeuf", "boudoirs", "nouilles", "pain_burger"],
  poisson: ["saumon", "thon", "cabillaud"],
};
// Libellés : préférence (Réglages, filtres) et mention « Contient » sur les recettes
const DIET_LABELS = {
  gluten: ["🌾 Sans gluten", "gluten"], lactose: ["🥛 Sans lactose", "lait / lactose"], porc: ["🐖 Sans porc", "porc"],
  fruits_coque: ["🥜 Sans fruits à coque ni arachide", "fruits à coque / arachide"], oeuf: ["🥚 Sans œuf", "œuf"],
  poisson: ["🐟 Sans poisson ni fruits de mer", "poisson / fruits de mer"], vegetarien: ["🌱 Végétarien", "viande ou poisson"],
};
const DIET_KEYS = ["gluten", "lactose", "porc", "fruits_coque", "oeuf", "poisson", "vegetarien"];
// Restrictions d'une recette Calosport (liste de clés de DIET_ALLERGENS) ; null pour « Mes recettes » (ingrédients inconnus)
function recipeAllergens(r){
  if (!r || r.own || !r.ing) return null;
  const keys = new Set(r.ing.map(i => i[0]));
  return Object.keys(DIET_ALLERGENS).filter(a => DIET_ALLERGENS[a].some(k => keys.has(k)));
}
// La recette respecte-t-elle les préférences (tableau de clés) ? Mes recettes : jamais garanti → false si une préférence est choisie
function recipeFitsDiet(r, prefs){
  if (!prefs || !prefs.length) return true;
  const al = recipeAllergens(r);
  if (!al) return false;
  if (prefs.includes("vegetarien") && !(r.tags || []).includes("vegetarien")) return false;
  return !prefs.some(p => al.includes(p));
}
const _tr = (s, v) => typeof t === "function" ? t(s, v) : s;
// « gluten, lait / lactose » : ce que contient la recette (seulement les clés de « only » si donné)
function allergenText(r, only){
  let al = recipeAllergens(r) || [];
  if (only && only.includes("vegetarien") && !(r.tags || []).includes("vegetarien")) al = [...al.filter(a => a !== "poisson"), "vegetarien"];
  if (only) al = al.filter(a => only.includes(a));
  return al.map(a => _tr(DIET_LABELS[a][1])).join(", ");
}
// « Sans gluten, Végétarien » : préférences choisies
function dietPrefsText(prefs){
  return DIET_KEYS.filter(k => prefs.includes(k)).map(k => _tr(DIET_LABELS[k][0].replace(/^\S+\s/, ""))).join(", ");
}

// Version gratuite (plus.js) : ces 12 recettes, les mêmes que la page publique recettes-sportives.html (outils/recettes-publiques.js).
// Les autres montrent leurs calories, macros et allergènes ; ingrédients et étapes sont dans Calosport+. « Mes recettes » : toujours ouvertes.
const FREE_RECIPES = new Set(["porridge-banane", "pancakes-proteines", "overnight-oats", "poulet-curry", "chili", "wraps-poulet", "dahl", "poelee-dinde",
  "saumon-patate-douce", "energy-balls", "fromage-blanc-cacao", "banana-bread"]);
function recipeLocked(r){ return !r.own && !FREE_RECIPES.has(r.id) && typeof plusLocked === "function" && plusLocked("recipes"); }

// Pour la recherche partout (search.js), qui charge ce fichier à part sur les autres pages
window.CALO_RECIPES = { list: RECIPES, fits: recipeFitsDiet };
