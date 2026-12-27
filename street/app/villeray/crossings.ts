import * as T from "three";

// How much further than its limit something keeps the level it has.
const slack = 1.12;
/**
 * Which of the levels of detail something so many metres away deserves. It keeps the one it has
 * until it is well past the limit, so nothing goes back and forth.
 */
export function levelAt(away: number, limits: readonly number[], last = limits.length) {
  let level = 0;
  while (level < limits.length && away >= limits[level] * (level >= last ? slack : 1)) level++;
  return level;
}

/**
 * How much further than in a laptop's window something can stand to look as large, for a window so
 * many points high that shows so many degrees from top to bottom.
 */
export const viewScale = (high: number, angle: number, resolution = 1) =>
  T.MathUtils.clamp((high * Math.max(0.7, resolution)) / Math.tan(T.MathUtils.degToRad(angle / 2)) / 1262, 0.6, 1.6);

/** The share of each pixel's four samples that a coming shape has, at an age between 0 and 1. */
export const shareAt = (age: number) => (age >= 1 ? 1 : (Math.floor(Math.max(0, age) * 3) + 1) / 4);

/** Two shapes of the same thing, of which one takes over from the other. */
export type Crossing = {
  /** The share of the samples that the coming one has. */
  readonly share: number;
  readonly over: boolean;
  finish: () => void;
};

/** Draws a mesh into its share of the samples of each pixel, or into the others when it is `leaving`. Says how to undo that. */
export function shareOut(mesh: T.Object3D, crossing: Pick<Crossing, "share">, leaving: boolean) {
  const hooks = ["onBeforeRender", "onAfterRender"] as const;
  const own = hooks.map((hook) => (Object.hasOwn(mesh, hook) ? mesh[hook] : undefined));
  const [before, after] = hooks.map((hook) => mesh[hook]);
  mesh.onBeforeRender = function (render, ...rest) {
    before.call(this, render, ...rest);
    const gl = render.getContext();
    gl.enable(gl.SAMPLE_COVERAGE);
    gl.sampleCoverage(crossing.share, leaving);
  };
  mesh.onAfterRender = function (render, ...rest) {
    const gl = render.getContext();
    gl.disable(gl.SAMPLE_COVERAGE);
    after.call(this, render, ...rest);
  };
  return () =>
    hooks.forEach((hook, i) => {
      if (own[i]) mesh[hook] = own[i];
      else delete (mesh as Partial<T.Object3D>)[hook];
    });
}

/**
 * Lets one shape take over from another within `span` milliseconds. Each pixel has four samples
 * of its own. Both shapes are drawn, and share these out between them: that needs no other
 * program, no sorting and no noise, and nothing behind them shines through.
 */
export function crossings(span = 420) {
  type Running = Crossing & { step: (now: number) => void };
  const running = new Set<Running>();
  return {
    start(leaving: T.Object3D[], coming: T.Object3D[], done?: () => void): Crossing {
      let began: number | undefined,
        share = shareAt(0),
        over = false;
      const undo: (() => void)[] = [];
      const crossing: Running = {
        get share() {
          return share;
        },
        get over() {
          return over;
        },
        step(now) {
          began ??= now;
          share = shareAt((now - began) / span);
          if (share === 1) crossing.finish();
        },
        finish() {
          if (over) return;
          over = true;
          share = 1;
          running.delete(crossing);
          for (const back of undo) back();
          for (const part of leaving) part.visible = false;
          done?.();
        },
      };
      for (const [parts, away] of [[leaving, true], [coming, false]] as const)
        for (const part of parts) {
          part.visible = true;
          part.traverse((o) => {
            if ((o as T.Mesh).isMesh) undo.push(shareOut(o, crossing, away));
          });
        }
      running.add(crossing);
      return crossing;
    },
    /** Moves them all on, before each frame. Says whether any goes on after it. */
    step(now: number) {
      for (const crossing of [...running]) crossing.step(now);
      return running.size > 0;
    },
    get busy() {
      return running.size > 0;
    },
  };
}
export type Crossings = ReturnType<typeof crossings>;
