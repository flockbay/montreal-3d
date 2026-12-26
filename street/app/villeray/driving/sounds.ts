import { sheet } from "./soundSheet.ts";

export type SoundName = keyof typeof sheet.places;
export type Sounds = {
  buffer: AudioBuffer;
  /** The second at which a sound begins, and how long it lasts. */
  at(name: SoundName): readonly [from: number, long: number];
};

/** How far a decoder moved the sheet, found by the mark near its start. */
export function shiftOf(data: Float32Array, rate: number) {
  let loudest = 0;
  const end = Math.min(data.length, Math.floor(rate * 0.25));
  for (let i = 1; i < end; i++)
    if (Math.abs(data[i]) > Math.abs(data[loudest])) loudest = i;
  // A silent start says nothing.
  return Math.abs(data[loudest]) > 0.2 ? loudest / rate - sheet.mark : 0;
}

/** Decodes at a lower rate than the speakers have, which takes less memory. */
async function decoded(packed: ArrayBuffer, rate: number, at: BaseAudioContext) {
  let small: BaseAudioContext = at;
  try {
    small = new OfflineAudioContext(1, 1, rate);
  } catch {
    // Older browsers only have the rate of the speakers.
  }
  // Older versions of Safari answer through the callbacks alone.
  return new Promise<AudioBuffer>((done, fail) => {
    small.decodeAudioData(packed, done, fail)?.catch(fail);
  });
}

/** A recording in the first of its two formats that this browser plays. */
async function recording(at: BaseAudioContext, rate: number, from: string, edition: string) {
  const opus = new Audio().canPlayType('audio/webm; codecs="opus"');
  let failure: unknown;
  for (const kind of opus ? ["webm", "m4a"] : ["m4a", "webm"])
    try {
      const answer = await fetch(`${from}.${kind}?${edition}`);
      if (!answer.ok) throw Error(`Sounds: ${answer.status}`);
      return await decoded(await answer.arrayBuffer(), rate, at);
    } catch (e) {
      failure = e;
    }
  throw failure;
}

let kept: Promise<Sounds> | undefined;
/** All sounds, loaded once. */
export function sounds(at: BaseAudioContext, rate: number, from = "/sounds/street") {
  const load = async (): Promise<Sounds> => {
    const buffer = await recording(at, rate, from, sheet.edition);
    const shift = shiftOf(buffer.getChannelData(0), buffer.sampleRate);
    return {
      buffer,
      at(name) {
        const [start, long] = sheet.places[name];
        return [start + shift, long];
      },
    };
  };
  kept ??= load().catch((e) => {
    kept = undefined;
    throw e;
  });
  return kept;
}

/** Crickets go round every so many seconds. The file has a little more at both ends, so any start will do. */
export const cricketRound = [0.125, 12] as const;
let singing: Promise<AudioBuffer> | undefined;
/** The crickets of a summer night, loaded when the first of them falls. */
export function crickets(at: BaseAudioContext) {
  singing ??= recording(at, 24000, "/sounds/crickets", "479041");
  return singing;
}
