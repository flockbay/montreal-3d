import type { BusLine } from "./lines.ts";

/** Civil days since 1970, then the STM service IDs in effect on each day. */
export type Calendar = [first: number, days: number[][]];
/** Metres along the route at each stop. Each trip gives departure seconds, then seconds between stops. */
type Timetable = [line: number, stops: number[], services: Record<number, number[][]>][];
export type Trip = { start: number; end: number; stops: number[]; times: number[] };
type Passage = { trip: Trip; s: number };
const day = 86400;

function serviceOn([first, days]: Calendar, date: number) {
  let i = date - first;
  // Outside the feed, use the nearest available occurrence of this weekday.
  if (i < 0) i += 7 * Math.ceil(-i / 7);
  if (i >= days.length) i -= 7 * Math.ceil((i - days.length + 1) / 7);
  return days[i] ?? [];
}

function departures(calendar: Calendar, patterns: Timetable, date: number) {
  const trips: Trip[] = [];
  // Trips listed at 25:00 belong to the previous service day.
  for (const d of [date - 1, date]) {
    for (const id of serviceOn(calendar, d)) {
      for (const [, stops, services] of patterns) {
        for (const row of services[id] ?? []) {
          let t = d * day;
          const times = row.map((elapsed) => (t += elapsed));
          if (t >= date * day && times[0] < (date + 1) * day)
            trips.push({ start: times[0], end: t, stops, times });
        }
      }
    }
  }
  return trips.sort((a, b) => a.start - b.start);
}

/** Scheduled position between two successive stops. Once in traffic the driver obeys the lights. */
function metres({ times, stops }: Trip, now: number) {
  let i = 1;
  while (i < times.length && times[i] <= now) i++;
  if (i === times.length) return stops[i - 1];
  const fraction = (now - times[i - 1]) / (times[i] - times[i - 1]);
  return stops[i - 1] + (stops[i] - stops[i - 1]) * fraction;
}

/** The mapped post and the STM stop may be on opposite sides of a crossing. */
export const callsAt = (trip: Trip, along: number) => trip.stops.some((s) => Math.abs(s - along) <= 30);

export function busService(calendar: Calendar, read: (number: string) => Promise<Timetable>) {
  const loading = new Map<string, Promise<void>>();
  const patterns = new Map<number, Timetable>();
  const daily = new Map<number, { date: number; trips: Trip[]; now: number; here: Passage[] }>();
  return {
    load(number: string) {
      let request = loading.get(number);
      if (!request) {
        request = read(number).then((rows) => {
          for (const row of rows) {
            const group = patterns.get(row[0]) ?? [];
            group.push(row);
            patterns.set(row[0], group);
          }
        });
        loading.set(number, request);
      }
      return request;
    },
    at({ index }: BusLine, now: number): readonly Passage[] {
      const ways = patterns.get(index);
      if (!ways) return [];
      const date = Math.floor(now / day);
      let list = daily.get(index);
      if (!list || list.date !== date) {
        list = { date, trips: departures(calendar, ways, date), now: NaN, here: [] };
        daily.set(index, list);
      }
      if (list.now !== now) {
        list.now = now;
        list.here = [];
        for (const trip of list.trips) {
          if (trip.start > now) break;
          if (now <= trip.end) list.here.push({ trip, s: metres(trip, now) });
        }
      }
      return list.here;
    },
  };
}

export type BusService = ReturnType<typeof busService>;
