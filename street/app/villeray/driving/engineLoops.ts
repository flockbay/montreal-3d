import { sheet } from "./soundSheet.ts";
import type { SoundName } from "./sounds.ts";

/** The engines that were recorded. */
export type Motor = "small" | "van";
type Loop = { name: SoundName; turns: number };
export type Voicing = { gain: number; rate: number };

const kinds = (motor: Motor, kind: "on" | "off"): Loop[] =>
  (Object.entries(sheet.places) as [SoundName, readonly number[]][])
    .filter(([name]) => name.startsWith(`${motor}-${kind}-`))
    .map(([name, [, , turns]]) => ({ name, turns }))
    .sort((a, b) => a.turns - b.turns);

const smooth = (t: number) => {
  const s = Math.max(0, Math.min(1, t));
  return s * s * (3 - 2 * s);
};

/** A diesel turns more slowly than the small engine that the gauges tell of. */
export const turnsOf = (motor: Motor, share: number) =>
  motor === "van" ? 850 + share * 2450 : 850 + share * 5450;

/**
 * The recordings of an engine at steady speeds, pulling and pushed. For any speed the two nearest
 * play at the pitch of that speed, equally loud together as one alone.
 */
export function engineLoops(motor: Motor) {
  const idle = (Object.keys(sheet.places) as SoundName[]).find((n) =>
    n.startsWith(`${motor}-idle-`),
  )!;
  const rest = { name: idle, turns: sheet.places[idle][2]! };
  const on = [rest, ...kinds(motor, "on")],
    off = [rest, ...kinds(motor, "off")];
  const loops = [...new Set([...on, ...off])];
  const voices = loops.map((): Voicing => ({ gain: 0, rate: 1 }));
  const share = (row: Loop[], turns: number, whole: number, power: number[]) => {
    let i = row.findIndex((l) => l.turns > turns);
    if (i < 0) i = row.length;
    const low = row[Math.max(0, i - 1)],
      high = row[Math.min(row.length - 1, i)];
    const t =
      low === high ? 0 : Math.log(turns / low.turns) / Math.log(high.turns / low.turns);
    power[loops.indexOf(low)] += whole * (1 - smooth(t));
    if (high !== low) power[loops.indexOf(high)] += whole * smooth(t);
  };
  return {
    names: loops.map((l) => l.name),
    /** How each recording plays at an engine speed and a load from 0 to 1. */
    at(turns: number, load: number): readonly Voicing[] {
      const power = loops.map(() => 0),
        pull = smooth(load * 1.6);
      share(on, turns, pull, power);
      share(off, turns, 1 - pull, power);
      loops.forEach((l, i) => {
        voices[i].gain = Math.sqrt(power[i]);
        voices[i].rate = turns / l.turns;
      });
      return voices;
    },
  };
}
