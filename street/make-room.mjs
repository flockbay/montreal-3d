// Lets nothing that the map places by itself stand inside something else. It corrects the published
// lists in their place and changes nothing the second time. It asks the homes that `homes.mjs` wrote
// for their driveways, so it runs after it.
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { room } from "./clashes/room.mjs";
import { placed } from "./clashes/things.mjs";
import { read, world } from "./clashes/world.mjs";

const { lists, told } = room(world(), placed());
const write = (name, value) => {
  const file = new URL(`public/${name}.bin`, import.meta.url),
    bytes = gzipSync(JSON.stringify(value), { level: 9 });
  if (!bytes.equals(readFileSync(file))) writeFileSync(file, bytes);
};
write("district/streetlife", lists.life);
write("district/lanes", lists.lanes);
write("greenery/yard-trees", lists.yardTrees);
write("greenery/forest", { ...read("greenery/forest"), beds: lists.beds });
console.log("Room made:", Object.entries(told).map(([what, many]) => `${many} ${what}`).join(", ") || "nothing stood in anything");
