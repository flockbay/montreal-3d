/**
 * Which models stand for each kind of car that the map knows, and how many of a hundred of them.
 * The map keeps the length of every bay, so a kind only takes models that fit the same bay.
 */
export const mix: Record<string, Record<string, number>> = {
  hatch: { hatch: 73, micra: 26.3, beetle: 0.7 },
  sedan: { sedan: 34, civic: 26, camry: 20, tesla: 13, executive: 5.5, coupe: 1, fastback: 0.35, supercar: 0.15 },
  crossover: { crossover: 40, tucson: 29, escape: 24, "coupe-suv": 7 },
  suv: { suv: 88, offroad: 12 },
  minivan: { minivan: 100 },
  pickup: { pickup: 80, oldpickup: 20 },
  van: { van: 60, cargo: 40 },
  citycar: { citycar: 75, micra: 25 },
};
/** How many of a thousand cars on the road are one of these instead. None of them fits a bay. */
export const onTheRoad: Record<string, number> = {
  bus: 60,
  boxtruck: 22,
  police: 14,
  schoolbus: 12,
  garbage: 8,
  dump: 8,
  ambulance: 6,
  firetruck: 4,
};

const share = (list: [string, number][], luck: number) => {
  let left = luck * list.reduce((sum, [, many]) => sum + many, 0);
  return list.find(([, many]) => (left -= many) < 0)?.[0];
};
/** The model of a car of some kind. Those that are not there leave their share to the others. */
export function modelOf(kind: string, moving: boolean, luck: number, there: (model: string) => boolean) {
  if (moving) {
    const large = Object.entries(onTheRoad).filter(([model]) => there(model));
    const rest = 1000 - large.reduce((sum, [, many]) => sum + many, 0);
    const one = share([...large, ["", rest]], (luck * 131) % 1);
    if (one) return one;
  }
  return share(Object.entries(mix[kind] ?? {}).filter(([model]) => there(model)), (luck * 53) % 1) ?? kind;
}

/** Vehicles that always wear the same colours: body, second colour and the lights on the roof. */
export const liveries: Record<string, { body: string; coat: string; beacons?: "red" | "both" }> = {
  bus: { body: "#e9ecee", coat: "#0b63ad" },
  schoolbus: { body: "#e0a008", coat: "#0b0b0b" },
  police: { body: "#eceeef", coat: "#12336e", beacons: "both" },
  ambulance: { body: "#d3dc22", coat: "#e9ecee", beacons: "red" },
  firetruck: { body: "#b0100f", coat: "#e9ecee", beacons: "red" },
  boxtruck: { body: "#e3e5e4", coat: "#e3e5e4" },
  garbage: { body: "#17573a", coat: "#e4e6e6" },
  dump: { body: "#c9601c", coat: "#e4e6e6" },
};

/** The two colours of the companies that own the trucks: of the load, and of the cab. */
export const companies = [
  ["#8e9593", "#a0141a"],
  ["#1c6b3a", "#e6e9ea"],
  ["#e6e9ea", "#173f86"],
  ["#d8dbd9", "#e6e9ea"],
  ["#2f7d33", "#2f7d33"],
  ["#c9601c", "#e6e9ea"],
] as const;
