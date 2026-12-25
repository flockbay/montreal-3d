// The longest a frame at the wheel should last, in milliseconds: sixty a second, with some room.
const longest = 16.9;

/**
 * Chooses the refreshes of the screen that get a frame at the wheel. The eye follows a street that
 * comes in even steps, and stumbles over steps that are now short, now long. So a fast screen gets
 * every second or third refresh, about sixty a second, and a machine that misses that beat too
 * often gets half of it, which it can hold.
 */
export function cadence() {
  let tick = 0,
    drawn = 0,
    refresh = 1000 / 60,
    halved = false,
    // The share of late frames of late.
    late = 0,
    since = 0,
    // How long half the beat is kept before the full one is tried again.
    rest = 20000;
  const gaps: number[] = [];
  const full = () => refresh * Math.max(1, Math.floor(longest / refresh));
  const span = () => full() * (halved ? 2 : 1);
  return {
    /** How long a frame is meant to last, in milliseconds. */
    get span() {
      return span();
    },
    /** Whether the refresh at this time gets a frame. Away from the wheel each of them does. */
    due(time: number, driving: boolean) {
      const gap = time - tick;
      tick = time;
      if (gap > 2 && gap < 60) {
        gaps.push(gap);
        if (gaps.length > 40) gaps.shift();
        // Late frames stretch most of the gaps, so the shorter ones tell the screen's own beat.
        if (gaps.length === 40) refresh = gaps.slice().sort((a, b) => a - b)[6];
      }
      const took = time - drawn;
      if (!driving) {
        drawn = time;
        late = 0;
        return true;
      }
      if (took < span() - refresh / 2) return false;
      drawn = time;
      if (took > 400) return true;
      // The screen's beat is not known yet.
      if (gaps.length < 40) return true;
      late += (Number(took > span() + refresh / 2) - late) / 60;
      if (halved ? time - since > rest : late > 0.4 && full() * 2 < 36) {
        // The full beat did not hold for long, so it is tried less often.
        if (!halved && time - since < rest) rest = Math.min(320000, rest * 2);
        halved = !halved;
        since = time;
        // A full beat that is only tried has to hold at once.
        late = halved ? 0 : 0.25;
      }
      return true;
    },
  };
}
