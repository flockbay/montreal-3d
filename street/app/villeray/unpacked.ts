import { fromColumns, inColumns } from "./columns.ts";
import { bring, fileOf } from "./files.ts";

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

/** Reads a map file that a place may do without, or gives nothing. */
export async function perhaps(path: string, signal?: AbortSignal): Promise<any | undefined> {
  const file = await bring(fileOf(path), { signal });
  return file.ok ? unpacked(file) : undefined;
}
