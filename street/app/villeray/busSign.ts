/** Parts of the plate at a bus stop, in metres. */
export const busParts = { width: 0.34, head: 0.075, row: 0.091, foot: 0.052, rows: 3 } as const;

/** The faces of one plate from top to bottom, each with the height of its middle above the lower edge. */
export function busStack(calls: string[]) {
  const { head, row, foot, rows } = busParts;
  const lines = [...calls, ...Array<string>(Math.max(0, rows - calls.length)).fill("")];
  const tall = head + foot + lines.length * row;
  let top = tall;
  const parts = [["busHead", head], ...lines.map((c) => ["bus " + c, row] as const), ["busFoot", foot]] as const;
  return { tall, parts: parts.map(([face, high]) => ({ face, at: (top -= high) + high / 2 })) };
}
