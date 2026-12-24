import { fromColumns, inColumns } from "./columns.ts";

/** Reads a map file: records in columns from a finished build, in JSON from the sources. */
export async function unpacked(file: Response): Promise<any> {
  const bytes = new Uint8Array(
    await new Response(
      file.body!.pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer(),
  );
  return inColumns(bytes)
    ? fromColumns(bytes)
    : JSON.parse(new TextDecoder().decode(bytes));
}
