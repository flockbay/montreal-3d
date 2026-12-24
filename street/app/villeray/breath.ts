/**
 * Lets the page draw in the middle of long work: `due` says when the work has held it for longer
 * than a part of a frame, and `take` gives it a turn.
 */
export function breath(most = 7) {
  let since = performance.now();
  return {
    due: () => performance.now() - since > most,
    async take() {
      await new Promise((next) => setTimeout(next));
      since = performance.now();
    },
  };
}
