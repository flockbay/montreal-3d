/**
 * Which models stand for each kind of car that the map knows, and how many of a hundred of them.
 * The map keeps the length of every bay, so a kind only takes models that fit the same bay.
 */
export const mix: Record<string, Record<string, number>> = {
  hatch: { hatch: 100 },
  sedan: { sedan: 50, camry: 25, tesla: 25 },
  crossover: { crossover: 67, escape: 33 },
  suv: { suv: 100 },
  minivan: { minivan: 100 },
  pickup: { pickup: 100 },
  van: { van: 100 },
  citycar: { citycar: 100 },
};
/** How many of a thousand cars on the road are one of these instead. None of them fits a bay. */
export const onTheRoad: Record<string, number> = {};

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
  return share(Object.entries(mix[kind]).filter(([model]) => there(model)), (luck * 53) % 1) ?? kind;
}

/** Vehicles that always wear the same colours: body, second colour and the lights on the roof. */
export const liveries: Record<string, { body: string; coat: string; beacons?: "red" | "both" }> = {
  bus: { body: "#e9ecee", coat: "#0b63ad" },
  schoolbus: { body: "#d99a06", coat: "#0b0b0b" },
  police: { body: "#eceeef", coat: "#12336e", beacons: "both" },
  ambulance: { body: "#e8c21a", coat: "#e9ecee", beacons: "red" },
  firetruck: { body: "#a30d0d", coat: "#e9ecee", beacons: "red" },
  garbage: { body: "#17573a", coat: "#e4e6e6" },
};
