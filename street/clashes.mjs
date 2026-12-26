// Finds what stands inside something else, over the whole map: stairs, balconies, fences, trees, cars,
// poles, bins and buildings. Usage:
//   node clashes.mjs                         how many clashes there are of each class
//   node clashes.mjs "car x gallery" [many]  examples of one class, with the address of each on the page
//   node clashes.mjs traffic                 what cars, trucks and buses touch on their way
import { audit } from "./clashes/audit.mjs";
import { onTheWay } from "./clashes/traffic.mjs";

const [wanted, many = 12] = process.argv.slice(2);
const found = wanted === "traffic" ? undefined : audit();
if (!found) {
  for (const { vehicle, on, name, deep, at } of onTheWay()) console.log(`${deep.toFixed(2)} m  ${vehicle} in a ${on}  ${name}  ?at=${at.map((v) => v.toFixed(1)).join()},14,0.5,1`);
} else if (wanted) {
  const list = found.get(wanted) ?? [];
  console.log(`${wanted}: ${list.length}`);
  for (let i = 0; i < Math.min(many, list.length); i++) {
    const { deep, names, at } = list[Math.floor((i * list.length) / Math.min(many, list.length))];
    console.log(`${deep.toFixed(2)} m  ${names.join("  in  ")}  ?at=${at.map((v) => v.toFixed(1)).join()},12,0.5,1`);
  }
} else {
  const rows = [...found].sort((a, b) => b[1].length - a[1].length);
  for (const [name, list] of rows) console.log(String(list.length).padStart(5), name, ` deepest ${Math.max(...list.map((c) => c.deep)).toFixed(2)} m`);
  console.log(String(rows.reduce((n, [, l]) => n + l.length, 0)).padStart(5), "in all");
}
