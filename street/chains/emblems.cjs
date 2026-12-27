// The signs of the well-known shops, lettered and drawn anew after street photos of them.
// Each is a row of parts up to 112 high on nothing: `emblems.ts` holds the colour of the board behind it.
const { words } = require("./parts.cjs");

const row = (...parts) => ({ sign: parts });
const stack = (lines, more = "") => `<span style="display:flex;flex-direction:column;align-items:center;${more}">${lines.join("")}</span>`;
const svg = (w, h, inside, high = 104) => `<svg viewBox="0 0 ${w} ${h}" style="height:${high}px;overflow:visible">${inside}</svg>`;
const rim = (color, size) => `-webkit-text-stroke:${size}px ${color};paint-order:stroke fill;padding:0 ${size}px;`;
const brush = "400 $ 'Brush Script MT'",
  pen = "400 $ 'Snell Roundhand'",
  bold = "800 $ Arial",
  tight = "400 $ bebas",
  roman = "700 $ Georgia";

const flag = `<span style="display:flex;height:88px">${["#1f8a4c", "#f4f2ea", "#a0121d"].map((c) => `<span style="width:26px;height:88px;background:${c}"></span>`).join("")}</span>`;
const fruit = (list) => svg(530, 112, list.map(([x, y, r, c, light]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.32}" r="${r * 0.3}" fill="${light}" opacity=".55"/>`).join(""), 112);
const crown = (color, high = 40) => svg(60, 40, `<path d="M4 36 L0 8 L16 22 L30 2 L44 22 L60 8 L56 36Z" fill="${color}"/>`, high);
const wheat = (color, flip) => svg(90, 40, `<g fill="${color}"${flip ? ' transform="translate(90 0) scale(-1 1)"' : ""}><path d="M0 24 Q30 34 62 20" stroke="${color}" stroke-width="3" fill="none"/>${[0, 1, 2, 3].map((i) => `<ellipse cx="${50 + i * 10}" cy="${15 - i}" rx="8" ry="4" transform="rotate(-35 ${50 + i * 10} ${15 - i})"/><ellipse cx="${52 + i * 10}" cy="${26 - i * 1.5}" rx="8" ry="4" transform="rotate(25 ${52 + i * 10} ${26 - i * 1.5})"/>`).join("")}</g>`, 44);
const minaret = svg(46, 100, `<g fill="#f0eee8"><path d="M4 100V46h8V30q5-14 10 0v16h2V30q5-14 10 0v16h8v54H28V78q-5-12-10 0v22Z"/><circle cx="17" cy="16" r="3"/><circle cx="29" cy="16" r="3"/></g>`, 104);
const heart = (high) => svg(40, 36, `<path d="M20 35 C-12 12 6 -8 20 8 C34 -8 52 12 20 35Z" fill="#a0121d" stroke="#f0b73c" stroke-width="2"/>`, high);
const rooster = svg(80, 100, `<path d="M22 34 Q8 60 30 82 Q52 96 68 74 Q80 52 70 26 Q62 52 46 50 Q48 30 38 22Z" fill="#f2b81f"/><path d="M58 60 Q70 46 70 26" stroke="#d98a12" stroke-width="4" fill="none"/><path d="M48 66 Q62 58 64 40" stroke="#d98a12" stroke-width="4" fill="none"/><path d="M20 22 Q14 6 24 10 Q26 -4 34 7 Q44 0 42 18 Q30 12 20 22Z" fill="#d8232a"/><circle cx="29" cy="25" r="13" fill="#f2b81f"/><path d="M17 24 L6 30 L18 33Z" fill="#e8801c"/><path d="M20 35 q-2 12 6 10 q3-6 0-12Z" fill="#d8232a"/><circle cx="27" cy="23" r="2.4" fill="#222"/>`, 112);
const curl = (color) => svg(60, 100, `<path d="M56 6 Q14 0 10 40 Q8 66 30 60 Q42 54 32 44 M10 40 Q0 80 24 96 Q44 98 40 82" stroke="${color}" stroke-width="6" fill="none" stroke-linecap="round"/>`, 100);

module.exports = {
  milano: row(
    fruit([[30, 70, 44, "#e8842a", "#ffd9a0"], [100, 34, 38, "#f2c230", "#fff2b8"], [160, 88, 42, "#e0522a", "#ffb48a"], [232, 40, 46, "#f0a02c", "#ffe0a4"], [300, 92, 36, "#c4281f", "#ff9a86"], [340, 30, 40, "#7aa83a", "#d6ee9c"], [400, 80, 44, "#e8842a", "#ffd9a0"], [460, 24, 40, "#d23a22", "#ff9a86"], [500, 88, 36, "#f2c230", "#fff2b8"]]),
    words("Milano", 132, brush, "#b00c20", rim("#fff", 13) + "margin:0 -190px;position:relative;z-index:2;"),
    fruit([[20, 40, 42, "#f0a02c", "#ffe0a4"], [80, 88, 40, "#c4281f", "#ff9a86"], [140, 30, 40, "#f2c230", "#fff2b8"], [200, 84, 44, "#e8842a", "#ffd9a0"], [270, 30, 36, "#c4281f", "#ff9a86"], [335, 78, 44, "#d23a22", "#ff9a86"], [395, 30, 36, "#6a9a34", "#d6ee9c"], [450, 84, 42, "#f0a02c", "#ffe0a4"], [505, 30, 34, "#e0522a", "#ffb48a"]]),
  ),
  "caffe-italia": row(flag, words("Caffè Italia", 104, "italic " + brush, "#a0121d", "letter-spacing:3px;margin:0 26px;"), flag),
  "roi-smoked-meat": row(`<span style="position:relative;display:flex">${words("Le Roi du Smoked Meat", 116, brush, "#a90a14", rim("#a90a14", 2))}<span style="position:absolute;left:214px;top:-14px;transform:rotate(-8deg)">${crown("#a90a14", 24)}</span></span>`),
  "vices-versa": row(words("Vices", 92, "400 $ Luminari", "#7b7466"), words("&amp;", 112, "400 $ Luminari", "#5f594e"), words("Versa", 92, "400 $ Luminari", "#7b7466")),
  dante: row(words("DANTE", 118, "italic 900 $ 'Arial Black'", "#f3d72a", "letter-spacing:-6px;"), words("DEPUIS 1956", 38, "italic 700 $ Arial", "#f3d72a", "align-self:flex-end;margin-bottom:14px;")),
  "montreal-plaza": row(svg(60, 84, `<g fill="none" stroke="#ff4438" stroke-width="5" stroke-linejoin="round"><rect x="4" y="4" width="52" height="76"/><path d="M14 62V24l11 20 11-20v38M42 24q12 0 0 18"/></g>`)),
  paolino: row(stack([words("Paolino", 92, brush, "#f2f0ea"), words("CUISINE ITALIENNE", 20, "400 $ Arial", "#f2f0ea", "letter-spacing:4px;")])),
  "bombay-mahal": row(stack([words("Restaurant", 44, "700 $ 'Trattatello'", "#1d8f9a", rim("#fff", 5) + "margin-bottom:-8px;"), words("Bombay Mahal", 84, "400 $ 'Herculanum'", "#64102a", rim("#fff", 9))])),
  "punjab-palace": row(stack([words("RESTAURANT", 32, tight, "#d63a63", "letter-spacing:7px;align-self:flex-start;"), words("PUNJAB PALACE", 64, "900 $ 'Arial Black'", "#ead9b0", "letter-spacing:2px;margin:-10px 0 -8px;"), words("CUISINE INDIENNE", 32, tight, "#d63a63", "letter-spacing:7px;align-self:flex-end;")])),
  "chand-palace": row(stack([crown("#701320", 34), words("CP", 66, "700 $ Copperplate", "#701320", "margin-top:-4px;")]), stack([words("RESTAURANT", 24, "700 $ Arial", "#54565a", "letter-spacing:3px;"), words("CHAND PALACE", 72, "700 $ Copperplate", "#701320", rim("#701320", 3)), words("CUISINE INDIENNE / INDIAN CUISINE", 21, "700 $ Arial", "#54565a")])),
  "pakwan-express": row(minaret, stack([crown("#f0eee8", 26), `<span style="display:flex;align-items:baseline">${words("PAKWAN E", 66, roman, "#f0eee8")}${words("X", 82, "italic 700 $ Georgia", "#d8262e")}${words("PRESS", 66, roman, "#f0eee8")}</span>`]), minaret),
  sana: row(heart(84), stack([words("Restaurant et Sucreries", 28, "700 $ Georgia", "#f2d9d0"), words("Sana", 86, "italic 700 $ Georgia", "#f0b73c", rim("#7d1f1c", 4))]), heart(48)),
  rossy: row(`<span style="display:flex">${words("R", 118, bold, "#ae101c", "display:inline-block;transform:scaleX(-1);")}${words("R", 118, bold, "#2c62b8", "margin-left:-6px;")}</span>`, words("ROSSY", 118, bold, "#ae101c", "margin-left:20px;")),
  salateen: row(stack([words("Restaurant Salateen", 72, "italic 700 $ Georgia", "#f6ecd4", rim("#5d1417", 4)), words("Cuisine pakistanaise, indienne et bangladaise", 27, "700 $ Arial", "#f6ecd4")])),
  "pizza-desi": row(words("PIZZA DESI", 112, "900 $ 'Arial Black'", "#f4f2ea", rim("#1d1e20", 8) + "letter-spacing:-3px;")),
  maison: row(stack([words("Restaurant", 52, "400 $ Futura", "#f4f2ea"), words("MAISON", 58, "700 $ 'Herculanum'", "#f4f2ea", "margin-top:-6px;")])),
  "indian-curry": row(words("Indian", 104, "400 $ 'Luminari'", "#5a3d24", rim("#5a3d24", 2)), words("CURRY", 88, "400 $ 'Herculanum'", "#5a3d24", rim("#5a3d24", 2))),
  riviera: row(words("Riviera", 118, brush, "#f6f3ea", rim("#f6f3ea", 2) + "transform:rotate(-5deg);")),
  omonia: row(words("www.omonia.ca", 28, "700 $ Arial", "#27457f"), `<span style="display:flex;align-items:center">${words("O", 124, "italic 900 $ 'Arial Black'", "#a01320", "margin:-22px -14px -22px 0;position:relative;z-index:2;")}${stack([words("MONIA", 62, "italic 900 $ 'Arial Black'", "#a01320", "border:6px solid #27457f;border-radius:8px;padding:0 16px 0 20px;"), words("VEAU DE LAIT DU QUÉBEC", 20, "italic 700 $ Arial", "#27457f", "margin-top:4px;")])}</span>`, words("514 273-2600", 28, "700 $ Arial", "#27457f")),
  raffin: row(words("Raffin", 118, "700 $ 'Trattatello'", "#a3222a", rim("#a3222a", 3))),
  hamel: row(words("La fromagerie", 84, "400 $ Optima", "#efe9d2"), words("HAMEL", 92, "400 $ Optima", "#efe9d2")),
  varsovie: row(words("Charcuterie", 86, pen, "#7e1c26", rim("#7e1c26", 2)), words("Varsovie", 96, "800 $ 'Gill Sans'", "#7e1c26")),
  "premiere-moisson": row(words("PREMIÈRE MOISSON", 92, roman, "#f0ece0"), wheat("#f0ece0")),
  "moisson-p": row(stack([words("P", 128, "700 $ Didot", "#f0ece0", "margin:-14px 0 -20px;")]), wheat("#f0ece0")),
  boulangerie: row(wheat("#f0ece0", true), words("BOULANGERIE", 92, roman, "#f0ece0"), wheat("#f0ece0")),
  monaco: row(svg(420, 100, `<path d="M4 88 L10 26 L34 42 Q70 0 130 6 L276 6 L228 60 L400 60 L400 92 L150 92 L200 34 L128 34 Q84 32 62 62 L84 78Z" fill="#efe3c2" stroke="#8a7a5c" stroke-width="4"/>${Array.from({ length: 24 }, (_, i) => { const [x, y] = i < 11 ? [110 + i * 13, 20] : [178 + (i - 11) * 17, 76]; return `<circle cx="${x}" cy="${y}" r="4.5" fill="#ffd45a"/>`; }).join("")}`, 108)),
  corvette: row(words("La CORVETTE", 112, "italic 900 $ 'Arial Black'", "#a80f1a", rim("#fff", 10) + "letter-spacing:-2px;")),
  "au-coq": row(rooster, stack([words("AU COQ", 78, "900 $ 'Arial Black'", "#f7f4ea", rim("#22304f", 9) + "letter-spacing:-3px;"), `<span style="width:180px;height:9px;border-radius:9px;background:#f2b81f;margin-top:4px"></span>`])),
  "beaubien-deli": row(curl("#f6f0e2"), stack([words("Beaubien Déli", 84, "700 $ 'Snell Roundhand'", "#f6f0e2"), words("RESTAURANT", 24, "700 $ Arial", "#f6f0e2", "letter-spacing:6px;")]), curl("#f6f0e2")),
  baptiste: row(stack([words("Chez", 34, brush, "#f3f1ea"), words("Baptiste", 92, brush, "#f3f1ea", "margin-top:-18px;")]), stack([words("PUB DE QUARTIER", 38, tight, "#1f2124", "background:#f3f1ea;padding:4px 12px 0;"), words("BIÈRES | VINS | SCOTCHS", 28, tight, "#f3f1ea", "margin-top:8px;"), words("★ LICENCE COMPLÈTE ★", 24, tight, "#f3f1ea", "margin-top:4px;")])),
  "dairy-queen": row(stack([words("DAIRY", 56, "italic 900 $ 'Arial Black'", "#f7f4ea", "margin-bottom:-6px;"), words("QUEEN", 56, "italic 900 $ 'Arial Black'", "#f7f4ea")])),
  "patisserie-rosemont": row(stack([words("PATISSERIE ROSEMONT", 56, "italic 900 $ 'Arial Black'", "#a11a14", rim("#fff", 4)), words("BOULANGERIE SPÉCIALITÉ POLONAISE", 32, bold, "#2f5a94", "margin-top:4px;")])),
  maciocia: row(svg(90, 90, `<g fill="none" stroke="#f3f0ea" stroke-width="5"><path d="M12 14 Q2 30 22 32 M78 14 Q88 30 68 32 M24 28 Q45 14 66 28 L62 62 Q45 84 28 62Z"/><circle cx="37" cy="42" r="2"/><circle cx="53" cy="42" r="2"/></g>`, 84), stack([words("Boucherie", 56, brush, "#e5444a", rim("#fff", 5)), words("Mario Maciocia", 56, brush, "#e5444a", rim("#fff", 5) + "margin-top:-10px;")])),
  safir: row(svg(70, 100, `<path d="M10 58 Q12 92 40 92 Q62 92 60 58Z" fill="#fff"/><path d="M34 50 Q14 34 34 20 Q46 10 36 0 Q58 14 42 28 Q30 38 44 50Z" fill="#fff"/>`), words("Café Safir", 104, bold, "#ffffff")),
  fennec: row(svg(90, 80, `<path d="M8 40 Q12 72 40 72 Q66 72 68 40Z" fill="#f0e6d8"/><path d="M68 46 q18 0 10 14 q-6 8-16 4" stroke="#f0e6d8" stroke-width="6" fill="none"/><path d="M30 34 q-8-12 2-20 M46 34 q-8-12 2-20" stroke="#c9b8a0" stroke-width="5" fill="none"/>`, 92), stack([words("Café-Resto", 82, brush, "#e08a3a"), words("Le Fennec", 34, brush, "#f0dcc0", "margin-top:-10px;")])),
  "dore-mie": row(wheat("#f1ead6", true), stack([words("DORÉ-MIE", 80, roman, "#f1ead6"), words("BOULANGERIE · BOUCHERIE · ÉPICERIE", 23, "700 $ Georgia", "#d98a5a")]), svg(100, 100, `<circle cx="50" cy="50" r="46" fill="none" stroke="#f1ead6" stroke-width="5"/><path d="M22 62 Q20 38 50 34 Q82 38 78 62Z" fill="#f1ead6"/><path d="M36 58l8-18M52 58l6-18" stroke="#26272a" stroke-width="4"/>`)),
  walima: row(curl("#f0c14a"), stack([words("BOUCHERIE", 68, bold, "#fff6e2"), words("CHARCUTERIE · ÉPICERIE · POULET RÔTI", 21, "700 $ Arial", "#fff6e2")]), words("Walima", 124, brush, "#fff6e2"), `<span style="transform:scaleX(-1)">${curl("#f0c14a")}</span>`),
  parisienne: row(words("BOULANGERIES", 48, roman, "#f7f3e8"), svg(112, 112, `<circle cx="56" cy="56" r="54" fill="#f7f3e8" stroke="#b99a5a" stroke-width="4"/><path d="M56 14 L50 44 L42 62 H48 Q56 50 64 62 H70 L62 44Z" fill="#a0121d"/><text x="56" y="82" font-family="Georgia" font-weight="700" font-size="14" text-anchor="middle" fill="#222">LA PARISIENNE</text>`, 116), words("PÂTISSERIES", 48, roman, "#f7f3e8")),
};
