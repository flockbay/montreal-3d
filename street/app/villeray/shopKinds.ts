// What a shop sells decides its display, its furniture and the words around its door.
export const kinds = [
  "cafe",
  "restaurant",
  "bar",
  "bakery",
  "grocery",
  "fruit",
  "butcher",
  "hair",
  "beauty",
  "cleaner",
  "pharmacy",
  "clinic",
  "office",
  "clothes",
  "fabric",
  "jewels",
  "cobbler",
  "flowers",
  "books",
  "hardware",
  "bicycles",
  "electronics",
  "furniture",
  "daycare",
  "studio",
  "goods",
] as const;
export type Kind = (typeof kinds)[number];

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// The first match wins, so a narrow trade comes before a broad one.
const signs: [Kind, RegExp][] = [
  ["bicycles", /velo|bicycl|cyclerie/],
  ["fruit", /fruit|legume|jardin du parc/],
  ["bakery", /boulang|patiss|pain\b|gateau|viennois|chocol|creme glac|cremerie|ptit atelier|baguette/],
  ["butcher", /bouch|charcut|poisson|fromag|poulet cru/],
  ["cafe", /\bcaf+[eè]\b|cafe|espresso|starbucks|tim hortons|cafeteria|\bthe\b|bubble tea/],
  ["bar", /\bbar\b|brasserie|pub\b|taverne|biere artis|billard|buvette/],
  ["restaurant", /restaurant|pizz|sushi|pho\b|poke|taco|tortas|grillade|trattoria|cantine|dejeuner|cuisine|resto|burger|deli\b|sandwich|casse.croute|shawarma|kebab|bistro|traiteur|dumpling|rotisserie|crepe|lokma|cone|mcdonald/],
  ["grocery", /depanneur|epicer|marche\b|superm|alimenta|tabagie|couche.tard|biere|vins?\b|sqdc|\bmaxi\b|convenience|iga\b|metro\b/],
  ["pharmacy", /pharma|jean coutu|proximed|sante naturelle|naturiste/],
  ["fabric", /textile|tissu|draper|rideau|couture|coudre|laine|mercerie|decorabi|corseti/],
  ["cleaner", /nettoy|buand|lavo|teintur|tailleur|dry clean|pressing|retouche/],
  ["cobbler", /cordonn|chaussure|soulier/],
  ["hair", /coiff|barb|coupe\b|hair|salon d(e|u) cheveux/],
  ["beauty", /ongle|beaute|esthet|spa\b|tatou|tattoo|piercing|epilation|massoth|bronz|sourcil|parfum|nail/],
  ["clinic", /clinique|dent|physio|medic|veterin|osteo|denturo|optic|optom|lunett|visuel|audio|oreille|orthop|sante|chiro|posture|sourire|naturop/],
  ["daycare", /garderie|cpe\b|petits|academie|enfant|momes|coccinelle|papillon/],
  ["flowers", /fleur|floral/],
  ["jewels", /bijou|\bor\b|diamant|horlog|montre|comptant|beads|billes/],
  ["books", /librair|livre|papeterie|bouquin|imprim/],
  ["hardware", /quincail|peinture|plomb|electrique|vitrerie|serrur|reno|outil|pneu|pompe/],
  ["electronics", /electron|mobile|cellul|informatique|ordinateur|laptop|phone|fido|rogers|bell\b|telus|videotron|radio|internet/],
  ["furniture", /meuble|matelas|mobilier|galerie|art\b|cadres|encadr|piano|lutherie|decor|electromen|antiqu/],
  ["office", /notaire|avocat|impot|comptab|assur|immobil|immigration|voyage|caisse|banque|bureau|services? financ|cpa\b|transfert|syndicat|association|eglise|temple|mosquee|conduite|architect/],
  ["studio", /yoga|danse|studio|boxe|karate|gym|atelier|ecole|centre/],
  ["clothes", /boutique|vetement|mode\b|moda|chandail|robe|fourrur|friperie|lingerie|select|couturier|jeans/],
];

// The city's own classes of use, for a shop whose name says nothing.
const uses: Record<string, Kind[]> = {
  A: ["grocery", "bakery", "grocery"],
  B: ["clothes", "goods", "books"],
  C: ["furniture", "goods"],
  D: ["restaurant", "cafe", "restaurant"],
  E: ["cleaner", "office", "goods"],
  F: ["clinic", "office"],
  G: ["office"],
  H: ["hair", "beauty"],
  I: ["office", "studio"],
};
const common: Kind[] = [
  "grocery",
  "hair",
  "cafe",
  "cleaner",
  "restaurant",
  "clothes",
  "bakery",
  "cobbler",
  "flowers",
  "pharmacy",
  "books",
  "office",
];

/** From its words first, then from the city's class of use, then something common on these streets. */
export function kindOf(words: string, use: string | undefined, seed: number): Kind {
  const text = plain(words);
  for (const [kind, pattern] of signs) if (pattern.test(text)) return kind;
  const choices = (use && uses[use]) || common;
  return choices[seed % choices.length];
}

const nouns: Record<Kind, string[]> = {
  cafe: ["Café"],
  restaurant: ["Restaurant"],
  bar: ["Bar"],
  bakery: ["Boulangerie", "Pâtisserie", "Boulangerie Pâtisserie"],
  grocery: ["Dépanneur", "Épicerie", "Marché"],
  fruit: ["Fruiterie", "Fruits et légumes"],
  butcher: ["Boucherie", "Charcuterie"],
  hair: ["Coiffure", "Barbier", "Salon de coiffure"],
  beauty: ["Esthétique", "Salon de beauté"],
  cleaner: ["Nettoyeur", "Buanderie"],
  pharmacy: ["Pharmacie"],
  clinic: ["Clinique"],
  office: ["Bureaux"],
  clothes: ["Vêtements", "Mode", "Friperie"],
  fabric: ["Tissus", "Couture"],
  jewels: ["Bijouterie"],
  cobbler: ["Cordonnerie"],
  flowers: ["Fleuriste"],
  books: ["Librairie", "Papeterie"],
  hardware: ["Quincaillerie"],
  bicycles: ["Vélos"],
  electronics: ["Électronique"],
  furniture: ["Meubles"],
  daycare: ["Garderie"],
  studio: ["Atelier"],
  goods: ["Boutique"],
};
/** The plain French word for a kind of shop. Never a made-up brand. */
export const nounOf = (kind: Kind, seed: number) =>
  nouns[kind][seed % nouns[kind].length];

// What the glass of such a shop says in small letters.
export const offers: Record<Kind, string[]> = {
  cafe: ["Espresso", "Cappuccino", "Thé", "Pâtisseries"],
  restaurant: ["Midi express", "Table d'hôte", "Pour emporter", "Livraison"],
  bar: ["Bières en fût", "Vins", "Cocktails"],
  bakery: ["Pain frais", "Croissants", "Gâteaux", "Café"],
  grocery: ["Bière", "Vin", "Loterie", "Lait et pain"],
  fruit: ["Fruits", "Légumes", "Produits frais"],
  butcher: ["Viandes", "Volailles", "Saucisses maison"],
  hair: ["Coupe", "Couleur", "Mise en plis", "Barbe"],
  beauty: ["Manucure", "Pédicure", "Soins du visage"],
  cleaner: ["Nettoyage à sec", "Chemises", "Retouches"],
  pharmacy: ["Ordonnances", "Santé", "Beauté"],
  clinic: ["Sur rendez-vous", "Nouveaux patients"],
  office: ["Sur rendez-vous", "Bienvenue"],
  clothes: ["Nouveautés", "Soldes", "Pour elle et lui"],
  fabric: ["Tissus au mètre", "Rideaux", "Fil et boutons"],
  jewels: ["Or", "Montres", "Réparations"],
  cobbler: ["Talons", "Semelles", "Clés"],
  flowers: ["Bouquets", "Plantes", "Mariages"],
  books: ["Livres neufs", "Livres usagés", "Cartes"],
  hardware: ["Peinture", "Clés", "Outils"],
  bicycles: ["Vente", "Mise au point", "Réparations"],
  electronics: ["Réparations", "Accessoires", "Écrans"],
  furniture: ["Meubles", "Lampes", "Décoration"],
  daycare: ["Places disponibles", "0 à 5 ans"],
  studio: ["Cours", "Inscriptions"],
  goods: ["Cadeaux", "Nouveautés", "Soldes"],
};

/** The display that stands for a kind behind the glass. */
export const scenes = {
  cafe: "tables",
  restaurant: "tables",
  bar: "tables",
  bakery: "bread",
  grocery: "aisles",
  fruit: "produce",
  butcher: "bread",
  hair: "chairs",
  beauty: "chairs",
  cleaner: "garments",
  pharmacy: "aisles",
  clinic: "waiting",
  office: "waiting",
  clothes: "mannequins",
  fabric: "rolls",
  jewels: "cases",
  cobbler: "shoes",
  flowers: "flowers",
  books: "books",
  hardware: "aisles",
  bicycles: "bicycles",
  electronics: "cases",
  furniture: "sofa",
  daycare: "toys",
  studio: "studio",
  goods: "cases",
} as const satisfies Record<Kind, string>;
