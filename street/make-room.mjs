// Lets nothing that the map places by itself stand inside something else. It corrects the published
// lists in their place and changes nothing the second time. It asks the homes that `homes.mjs` wrote
// for their driveways, so it runs after it.
import { files } from "./here.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { besideWalls } from "./clashes/crowns.mjs";
import { room } from "./clashes/room.mjs";
import { placed } from "./clashes/things.mjs";
import { onTheWay } from "./clashes/traffic.mjs";
import { read, world } from "./clashes/world.mjs";

const map = world(),
  forest = read("greenery/forest");
const { lists, told } = room(map, placed());
// A long truck or a bus swings wide in a turn. Whoever parked in its way is gone.
const hit = new Set(onTheWay(lists).flatMap(({ kind, name }) => (kind === "car" ? [name.split(" ").at(-1)] : [])));
lists.life.cars = lists.life.cars.filter(([x, z]) => !hit.has(`${x},${z}`));
if (hit.size) told["car in the way of traffic left out"] = hit.size;
const write = (name, value) => {
  const file = new URL(`${name}.bin`, files),
    bytes = gzipSync(JSON.stringify(value), { level: 9 });
  if (!bytes.equals(readFileSync(file))) writeFileSync(file, bytes);
};
write("district/streetlife", lists.life);
write("district/lanes", lists.lanes);
write("greenery/yard-trees", lists.yardTrees);
write("greenery/forest", { ...forest, beds: lists.beds, besideWalls: besideWalls(map, forest.records) });
console.log("Room made:", Object.entries(told).map(([what, many]) => `${many} ${what}`).join(", ") || "nothing stood in anything");
