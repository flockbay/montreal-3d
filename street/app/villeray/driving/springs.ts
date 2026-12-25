/** Something held by a spring: it follows where it should be, and swings past it when damped lightly. */
export function spring(at = 0, pace = 6, damping = 1) {
  let speed = 0;
  return {
    get at() {
      return at;
    },
    /** Goes on for a moment towards a place that may itself move. */
    follow(to: number, dt: number, quick = pace) {
      const steps = Math.max(1, Math.ceil(dt * 120)),
        step = dt / steps;
      for (let i = 0; i < steps; i++) {
        speed += (quick * quick * (to - at) - 2 * damping * quick * speed) * step;
        at += speed * step;
      }
      return at;
    },
    kick(by: number) {
      speed += by;
    },
    /** Keeps it within reach of a place, where it hits a stop. */
    within(low: number, high: number) {
      if (at >= low && at <= high) return;
      at = Math.max(low, Math.min(high, at));
      speed *= -0.2;
    },
    set(to: number) {
      at = to;
      speed = 0;
    },
  };
}
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** The shortest way round from one direction to another. */
export const turnBetween = (from: number, to: number) => {
  const d = (to - from) % (2 * Math.PI);
  return d > Math.PI ? d - 2 * Math.PI : d < -Math.PI ? d + 2 * Math.PI : d;
};
