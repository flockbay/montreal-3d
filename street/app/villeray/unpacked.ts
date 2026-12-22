// The browser inflates and parses the packed map files outside the drawing thread.
export function unpacked(file: Response) {
  return new Response(
    file.body!.pipeThrough(new DecompressionStream("gzip")),
  ).json();
}
