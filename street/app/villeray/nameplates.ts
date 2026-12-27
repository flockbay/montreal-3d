/** Size of a street-name plate of the city, in metres. */
export const plate = { width: 0.9, height: 0.2 } as const;

/** Widths of the parts that every name plate shares, in metres. */
export const plateParts = { emblem: 0.245, end: 0.07 } as const;

/** The most room a name can take between the emblem and the free end. */
export const longestName = plate.width - plateParts.emblem - plateParts.end;

const ways = /^(Rue|Avenue|Boulevard|Place|Chemin|Ruelle|Croissant|Allée|Terrasse|Montée|Cours|Cercle|Promenade|Impasse|Carré|Circuit|Côte|Passage)\s+(.*?)(?:\s+(Est|Ouest))?$/;
const particle = /^(?:de l['’]|de la |des |du |de )/;

/**
 * What a plate says: a small line with the kind of way, its particle and its side of the city,
 * and the name itself below. A particle that is a capital belongs to the name.
 */
export function nameLines(name: string): [small: string[], large: string] {
  const parts = name.match(ways);
  if (!parts) return [[], name];
  const [, way, rest, side] = parts;
  const link = rest.match(particle)?.[0] ?? "";
  const small = [link ? `${way} ${link.trim()}` : way];
  if (side) small.push(side.toLowerCase());
  return [small, rest.slice(link.length)];
}

export type Strip = {
  part: "emblem" | "name" | "blank" | "end";
  /** From the left edge of the face that is looked at, in metres. */
  from: number;
  to: number;
  /** The part is drawn for the other end of a plate. */
  mirrored: boolean;
};

/** The parts of one face from left to right. The emblem always hangs beside the post. */
export function plateStrips(nameWidth: number, postOnLeft: boolean): Strip[] {
  const { emblem, end } = plateParts;
  const blank = Math.max(0, longestName - nameWidth);
  const row: [Strip["part"], number][] = postOnLeft
    ? [["emblem", emblem], ["name", nameWidth], ["blank", blank], ["end", end]]
    : [["end", end], ["name", nameWidth], ["blank", blank], ["emblem", emblem]];
  let from = 0;
  return row
    .filter(([, wide]) => wide > 0)
    .map(([part, wide]) => ({
      part,
      from,
      to: (from += wide),
      mirrored: part !== "name" && !postOnLeft,
    }));
}
