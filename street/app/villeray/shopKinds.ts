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
  // A shop whose name tells no trade.
  "neutral",
] as const;
export type Kind = (typeof kinds)[number];

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Words that name a trade and nothing else. A brand or a doubtful word is left out,
// because the window would then show a trade that the shop may not have.
const trades: [Kind, RegExp][] = [
  ["bakery", /boulangeries?|boulanger|patisseries?|patissier/],
  ["butcher", /boucheries?|boucher|charcuteries?/],
  ["cafe", /cafe(?! internet)|caffe|cafeteria/],
  ["bar", /taverne|brasserie|pub|buvette|(?<!gaz |sushi |salad )bar(?! (a|au|laitier|optique)\b)/],
  ["restaurant", /restaurants?|resto|pizzeria|pizzas?|sushis?|rotisserie|bistrot?|trattoria|creperie/],
  ["grocery", /depanneur|epicerie|supermarche|alimentation/],
  ["fruit", /fruiterie|fruits (et|&) legumes/],
  ["pharmacy", /pharmacie|pharmaciens?|pharmacienne/],
  ["fabric", /textiles?|tissus?|mercerie|rideaux|accessoires de couture/],
  ["cleaner", /nettoyeurs?|nettoyage a sec|buanderie|lavoir|teinturerie/],
  ["cobbler", /cordonnerie|cordonnier|chaussures/],
  ["hair", /coiffure|coiffeurs?|coiffeuses?|barbier|barber ?shop/],
  ["beauty", /ongles|onglerie|manucure|esthetique(?! auto)|estheticienne|(salon|institut) de beaute/],
  ["clinic", /clinique|dentiste|dentaire|denturologiste|physiotherapie|optometristes?|opticiens?|veterinaire|osteopathie|osteopathe|chiropraticien/],
  ["daycare", /garderie|cpe|centre de la petite enfance/],
  ["flowers", /fleuristes?/],
  ["jewels", /bijouterie|joaillerie|horlogerie|bijoux/],
  ["books", /librairie/],
  ["hardware", /quincaillerie/],
  ["bicycles", /velos?|bicycles?|bicyclettes?/],
  ["electronics", /electronique|informatique/],
  ["furniture", /meubles|ameublement|matelas/],
  ["office", /notaires?|avocate?s?|comptables?|assurances?|agence de voyages?|immobilier|banque|caisse populaire/],
  ["studio", /yoga|pilates|(studio|ecole) de danse/],
  ["clothes", /vetements?|friperie|lingerie/],
].map(([kind, words]) => [kind as Kind, new RegExp(`\\b(?:${(words as RegExp).source})\\b`)]);

/** The trade that a real name says outright, or nothing. The first trade in the words counts. */
export function tradeOf(words: string): Kind | undefined {
  const text = plain(words);
  let best: Kind | undefined,
    first = Infinity;
  for (const [kind, pattern] of trades) {
    const at = text.search(pattern);
    if (at >= 0 && at < first) [first, best] = [at, kind];
  }
  return best;
}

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
/** A trade common on these streets, for a shop window without any name. */
export const commonTrade = (seed: number) => common[seed % common.length];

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
  neutral: ["Commerce"],
};
/** The plain French word for a kind of shop. Never a made-up brand. */
export const nounOf = (kind: Kind, seed: number) =>
  nouns[kind][seed % nouns[kind].length];

// What the glass of a shop without a name says in small letters. A named shop never shows these.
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
  clothes: ["Nouveautés", "Pour elle et lui"],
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
  neutral: [],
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
  neutral: "screened",
} as const satisfies Record<Kind, string>;
