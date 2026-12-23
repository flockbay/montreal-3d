import { flowing, glassHouse, views, type CarModel } from "./carShapes.ts";

// One sheet holds the drawing of every model: glass, lamps, joints and trim.
export const sheet = { width: 4096, height: 2048, cell: 1024 };
const fine = 160,
  coarse = 100;
const lampPixels = [112, 160];
export const plateGrid = { columns: 4, rows: 4, width: 104, height: 54 };

type Spot = [x: number, y: number];

/** Pixel of the sheet for a point of a view, in metres. */
export function onSheet(
  model: CarModel,
  index: number,
  view: number,
  [u, v]: Spot,
): Spot {
  const x = (index % 4) * sheet.cell,
    y = Math.floor(index / 4) * sheet.cell;
  const h = model.length / 2,
    w = model.width / 2;
  const swatch = (i: number): Spot => [x + 690 + i * 60, y + 750];
  switch (view) {
    case views.side:
      return [x + 8 + (u + h) * fine, y + 388 - v * fine];
    case views.front:
      return [x + 8 + (u + w) * fine, y + 780 - v * fine];
    case views.rear:
      return [x + 344 + (u + w) * fine, y + 780 - v * fine];
    case views.top:
      return [x + 8 + (u + h) * coarse, y + 904 + v * coarse];
    case views.wheel:
      return [x + 790 + u * 100, y + 520 + v * 100];
    case views.plate:
      return [
        x + 602 + u * plateGrid.width,
        y + 800 + (1 - v) * plateGrid.height,
      ];
    // Lamps lie on their side: along the car is down the sheet.
    case views.headLamp:
      return [x + 904 + v * lampPixels[0], y + 396 + u * lampPixels[1]];
    case views.tailLamp:
      return [x + 904 + v * lampPixels[0], y + 566 + u * lampPixels[1]];
    case views.black:
      return swatch(0);
    case views.paint:
      return swatch(1);
    case views.tyre:
      return swatch(2);
    default:
      return swatch(3);
  }
}

type Finish = "paint" | "gloss" | "satin" | "matte" | "metal" | "chrome";
// Red: share of the car's paint. Green: polish. Blue: metal.
const finishes: Record<Finish, string> = {
  paint: "#ffff00",
  gloss: "rgb(0,255,0)",
  satin: "rgb(0,70,0)",
  matte: "rgb(0,0,0)",
  metal: "rgb(0,60,190)",
  chrome: "rgb(0,160,255)",
};

function random(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Draws the sheet twice: what colour each point has, and how it shines. */
export function carSheets(models: CarModel[], scale: number) {
  const canvases = [0, 1].map(() => {
    const c = document.createElement("canvas");
    c.width = sheet.width * scale;
    c.height = sheet.height * scale;
    return c;
  });
  const pens = canvases.map((c) => c.getContext("2d")!);
  // Paint is black on the colour sheet, and its shade is the red of the other one,
  // so that no pale rim appears where the two filter into each other.
  function inks(colour: string | CanvasGradient, finish: Finish) {
    if (finish !== "paint" || typeof colour !== "string")
      return [colour, finishes[finish]];
    const hex = colour.length < 6 ? colour.replace(/\w/g, "$&$&") : colour;
    const shade = hex.slice(1, 3),
      alpha = hex.slice(7);
    return ["#000000" + alpha, `#${shade}ff00${alpha}`];
  }
  for (const [i, pen] of pens.entries()) {
    pen.scale(scale, scale);
    pen.fillStyle = inks("#ffffff", "paint")[i];
    pen.fillRect(0, 0, sheet.width, sheet.height);
    pen.lineJoin = pen.lineCap = "round";
  }
  function shape(
    points: Spot[],
    colour: string | CanvasGradient,
    finish: Finish,
    line = 0,
    round = 0,
  ) {
    for (const [i, pen] of pens.entries()) {
      pen.beginPath();
      if (round) {
        const n = points.length;
        for (let k = 0; k < n; k++) {
          const a = points[k],
            b = points[(k + 1) % n],
            z = points[(k + n - 1) % n];
          const toward = (p: Spot): Spot => {
            const l = Math.hypot(p[0] - a[0], p[1] - a[1]);
            const t = Math.min(0.5, round / l);
            return [a[0] + (p[0] - a[0]) * t, a[1] + (p[1] - a[1]) * t];
          };
          const s = toward(z),
            e = toward(b);
          if (k) pen.lineTo(...s);
          else pen.moveTo(...s);
          pen.quadraticCurveTo(...a, ...e);
        }
        pen.closePath();
      } else {
        points.forEach((p, k) => (k ? pen.lineTo(...p) : pen.moveTo(...p)));
        if (!line) pen.closePath();
      }
      const ink = inks(colour, finish)[i];
      if (line) {
        if (round) pen.closePath();
        pen.strokeStyle = ink;
        pen.lineWidth = line;
        pen.stroke();
      } else {
        pen.fillStyle = ink;
        pen.fill();
      }
    }
  }
  function disc(
    [x, y]: Spot,
    r: number,
    colour: string | CanvasGradient,
    finish: Finish,
  ) {
    for (const [i, pen] of pens.entries()) {
      pen.fillStyle = inks(colour, finish)[i];
      pen.beginPath();
      pen.arc(x, y, r, 0, 7);
      pen.fill();
    }
  }
  const shade = (a: Spot, b: Spot, ...stops: string[]) => {
    const g = pens[0].createLinearGradient(...a, ...b);
    stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
    return g;
  };
  const gap = "#1b1c1e";

  models.forEach((m, index) => {
    const at = (view: number) => (u: number, v: number) =>
      onSheet(m, index, view, [u, v]);
    const side = at(views.side),
      front = at(views.front),
      rear = at(views.rear),
      top = at(views.top);
    const w = m.width / 2,
      x = (u: number) => m.length / 2 - u,
      belt = (u: number) => flowing(m.shoulder, u);
    const { windshield, hatchback, share, roofline } = glassHouse(m);
    const van = m.name === "van",
      pickup = m.name === "pickup";
    const tint = van || pickup ? "#0d0f10" : "#0b0c0d";
    const steps = [0.03, 0.2, 0.4, 0.6, 0.75, 0.87];

    // Side: glass between slim pillars, doors, handles and lamps that wrap around.
    const lift = 0.03;
    const height = (u: number, g: number) =>
      belt(u) + (roofline(u) - belt(u)) * g;
    const a = (g: number) => windshield(g) + 0.27 - 0.06 * g;
    const b = (g: number) =>
      Math.min(m.glassEnd + 0.12 * (1 - g), hatchback(g) - 0.24);
    const window: Spot[] = [
      ...steps.map((g) => side(x(a(g)), height(a(g), g) + lift * (1 - g))),
      ...[0.3, 0.6].map((t) => {
        const u = a(0.87) + (b(0.87) - a(0.87)) * t;
        return side(x(u), height(u, 0.88));
      }),
      ...[...steps]
        .reverse()
        .map((g) => side(x(b(g)), height(b(g), g) + lift * (1 - g))),
    ];
    shape(window, "#090a0b", "satin", 9, 5);
    const [wx, wy] = side(0, belt(m.length / 2) + 0.5);
    shape(
      window,
      shade([wx, wy], [wx, wy + 90], "#101214", "#17191b", "#0c0d0e"),
      "gloss",
      0,
      5,
    );
    for (const pen of [pens[0]]) {
      // Seats, only just visible through the tint.
      pen.save();
      pen.beginPath();
      window.forEach((p, k) => (k ? pen.lineTo(...p) : pen.moveTo(...p)));
      pen.clip();
      pen.fillStyle = "#24272a";
      for (const s of [
        m.pillars[0] - 0.22,
        (m.pillars[1] ?? m.pillars[0]) - 0.1,
      ]) {
        const [px, py] = side(x(s), belt(s));
        pen.beginPath();
        pen.roundRect(px - 13, py - 34, 26, 60, 9);
        pen.roundRect(px - 8, py - 56, 17, 20, 6);
        pen.fill();
      }
      pen.fillStyle = "#2c2f31";
      const [px, py] = side(x(windshield(0.1) + 0.55), belt(1.4));
      pen.beginPath();
      pen.ellipse(px, py - 2, 5, 17, 0.4, 0, 7);
      pen.fill();
      pen.restore();
    }
    for (const u of m.pillars)
      if (u < m.glassEnd - 0.05)
        shape(
          [side(x(u), height(u, 0.02)), side(x(u + 0.04), height(u, 0.85))],
          "#0a0b0c",
          "satin",
          12,
        );
    const sill = m.sill + 0.09;
    const door = (from: number, to: number, slant = 0) => {
      const f = side(x(from), belt(from) - 0.01),
        g = side(x(to), belt(to) - 0.01);
      const low = side(x(from + slant), sill),
        far = side(x(to), sill);
      shape([f, low, far, g], gap, "satin", 1.7);
      const hy = belt(to) - (van ? 0.24 : 0.125);
      const [hx, hv] = side(x(to - 0.2), hy);
      shape(
        [
          [hx - 16, hv],
          [hx + 16, hv],
        ],
        "#00000030",
        "paint",
        9,
      );
      shape(
        [
          [hx - 14, hv - 1],
          [hx + 14, hv - 1],
        ],
        "#ffffff",
        index % 3 === 1 ? "chrome" : "paint",
        5,
      );
      shape(
        [
          [hx - 14, hv + 3],
          [hx + 14, hv + 3],
        ],
        "#555",
        "paint",
        1.4,
      );
    };
    const clear = m.axles.map((c) => [c - m.wheel - 0.1, c + m.wheel + 0.1]);
    const first = clear[0][1] + 0.1;
    door(first, m.pillars[0] + 0.03, 0.02);
    if (m.pillars.length > 1) {
      const end = Math.min(m.pillars[1] + 0.28, clear[1][1] - 0.35);
      const [p, q, r, s] = [
        side(x(m.pillars[0] + 0.06), sill),
        side(x(clear[1][0] - 0.06), sill),
        side(x(clear[1][0] + 0.02), 0.62),
        side(x(end), belt(end)),
      ];
      shape(
        [side(x(m.pillars[0] + 0.05), belt(2)), p, q, r, s],
        gap,
        "satin",
        1.7,
      );
      const [hx, hv] = side(x(end - 0.2), belt(end) - 0.125);
      shape(
        [
          [hx - 14, hv],
          [hx + 14, hv],
        ],
        "#00000030",
        "paint",
        9,
      );
      shape(
        [
          [hx - 13, hv - 1],
          [hx + 13, hv - 1],
        ],
        "#fff",
        index % 3 === 1 ? "chrome" : "paint",
        5,
      );
    }
    if (van)
      for (const u of [2.3, 3.55, 5.5])
        shape([side(x(u), sill), side(x(u), 2.15)], "#77797b", "paint", 2);
    if (pickup) {
      shape([side(x(3.82), 0.62), side(x(3.82), 1.24)], gap, "satin", 2.4);
      shape(
        [side(x(3.85), 1.235), side(x(5.72), 1.245)],
        "#101112",
        "satin",
        6,
      );
    }
    // Fuel door.
    const fuel = clear[1][1] + (pickup ? -1.4 : 0.02);
    if (!van)
      shape(
        [
          side(x(fuel), belt(4) - 0.16),
          side(x(fuel + 0.15), belt(4) - 0.16),
          side(x(fuel + 0.15), belt(4) - 0.3),
          side(x(fuel), belt(4) - 0.3),
        ],
        "#555",
        "paint",
        1.2,
        4,
      );
    // Sill, bumpers and arch trim.
    shape(
      [
        side(x(0), m.sill + 0.05),
        side(x(m.length), m.sill + 0.05),
        side(x(m.length), -0.1),
        side(x(0), -0.1),
      ],
      "#141516",
      "matte",
    );
    if (m.cladding)
      for (const c of m.axles) {
        const p = side(x(c), m.wheel);
        disc(p, (m.wheel + 0.115) * 160, "#1b1c1d", "satin");
        shape(
          [
            side(x(first - 0.1), sill + 0.05),
            side(x(clear[1][0]), sill + 0.05),
            side(x(clear[1][0]), sill - 0.1),
            side(x(first - 0.1), sill - 0.1),
          ],
          "#1b1c1d",
          "satin",
        );
      }
    for (const c of m.axles) {
      const p = side(x(c), m.wheel);
      disc(p, (m.wheel + 0.05) * 160, "#050505", "matte");
      disc(p, m.wheel * 156, "#131313", "matte");
      disc(p, m.wheel * 104, index % 2 ? "#85898c" : "#6b6f73", "metal");
      disc(p, m.wheel * 26, "#2a2b2c", "satin");
    }
    const lampTop = Math.min(belt(0.12) - 0.02, belt(0) + 0.05),
      lampDeep = van ? 0.17 : 0.145;
    const swept = pickup || van ? 0.17 : 0.46;
    const clearLamp = (p: Spot, q: Spot) =>
      shade(p, q, "#d5d9db", "#6d7275", "#c4c8ca", "#3a3d40");
    shape(
      [
        side(x(-0.02), lampTop - 0.03),
        side(x(swept * 0.85), lampTop - 0.01),
        side(x(swept * 0.72), lampTop - lampDeep * 0.55),
        side(x(-0.02), lampTop - lampDeep * 0.85),
      ],
      clearLamp(side(x(0), 0), side(x(swept), 0)),
      "gloss",
      0,
      5,
    );
    const joint = belt(0) - (pickup || van || index === 3 ? 0.36 : 0.25);
    shape([side(x(-0.05), joint), side(x(0.42), joint)], gap, "paint", 1.6);
    const end = m.length,
      tailTop = van ? 1.75 : pickup ? belt(end) - 0.05 : belt(end) - 0.04,
      tailLow = van
        ? 1.15
        : pickup
          ? 0.86
          : tailTop - (index === 1 ? 0.17 : 0.3);
    const tailWrap = van || pickup ? 0.1 : index === 1 ? 0.34 : 0.24;
    shape(
      [
        side(x(end + 0.02), tailTop - 0.05),
        side(x(end - tailWrap * 0.8), tailTop - 0.06),
        side(x(end - tailWrap * 0.6), tailLow + 0.05),
        side(x(end + 0.02), tailLow),
      ],
      shade(
        side(0, tailTop),
        side(0, tailLow),
        "#6d0a0c",
        "#8f1113",
        "#3f0506",
      ),
      "gloss",
      0,
      5,
    );
    shape(
      [side(x(end + 0.05), 0.53), side(x(clear[1][1] + 0.02), 0.53)],
      gap,
      "paint",
      1.6,
    );

    // Front: windshield, grille, lamps and bumper.
    const pane = (
      draw: typeof front,
      line: (g: number) => number,
      from: number,
      to: number,
      narrower: number,
    ) => {
      const edge = [
        from,
        from + (to - from) * 0.33,
        from + (to - from) * 0.66,
        to,
      ].map((g): Spot => [w * share(g) * narrower, height(line(g), g)]);
      return [
        ...edge.map(([z, y]) => draw(z, y)),
        ...[...edge].reverse().map(([z, y]) => draw(-z, y)),
      ];
    };
    const screen = pane(front, windshield, -0.02, 0.93, 0.905);
    shape(screen, "#08090a", "gloss", 8, 8);
    const [sx, sy] = front(0, height(windshield(0.9), 0.9)),
      [, sb] = front(0, belt(windshield(0)));
    shape(
      screen,
      shade([sx, sy], [sx, sb], "#08090a", "#121416", "#1a1d1f"),
      "gloss",
      0,
      8,
    );
    for (const z of [-0.38, 0.38]) {
      const [px, py] = front(z, belt(1) + 0.02);
      pens[0].fillStyle = "#23262a";
      pens[0].beginPath();
      pens[0].roundRect(px - 32, py - 36, 64, 50, 16);
      pens[0].roundRect(px - 14, py - 54, 28, 22, 8);
      pens[0].fill();
    }
    shape(
      [
        front(-0.1, roofline(windshield(1)) - 0.13),
        front(0.1, roofline(windshield(1)) - 0.13),
      ],
      "#020202",
      "satin",
      8,
    );
    const nose = belt(0);
    const upright = pickup || van || index === 3;
    const grille: Spot[] = upright
      ? [
          front(-0.5, nose - 0.07),
          front(0.5, nose - 0.07),
          front(0.46, nose - 0.32),
          front(-0.46, nose - 0.32),
        ]
      : [
          front(-0.46, nose - 0.1),
          front(0.46, nose - 0.1),
          front(0.36, nose - 0.19),
          front(-0.36, nose - 0.19),
        ];
    if (index !== 7) {
      shape(grille, "#0b0c0d", "satin", 0, 7);
      for (let k = 1; k < (upright ? 6 : 3); k++) {
        const y = nose - (upright ? 0.07 : 0.1) - k * (upright ? 0.042 : 0.03);
        shape(
          [front(-0.42, y), front(0.42, y)],
          "#2c2e30",
          index % 2 ? "chrome" : "satin",
          2,
        );
      }
      shape(grille, "#9b9fa2", index % 2 ? "chrome" : "satin", 2.4, 7);
    }
    const [ex, ey] = front(0, nose - (upright ? 0.19 : 0.145));
    disc([ex, ey], 7.5, "#b9bdc0", "chrome");
    for (const s of [1, -1]) {
      const l: Spot[] = [
        front(s * (w + 0.03), lampTop - 0.02),
        front(s * (w - (upright ? 0.33 : 0.42)), lampTop - 0.05),
        front(s * (w - (upright ? 0.32 : 0.4)), lampTop - lampDeep * 0.75),
        front(s * (w + 0.03), lampTop - lampDeep * 0.8),
      ];
      shape(
        l,
        clearLamp(front(s * (w - 0.45), 0), front(s * w, 0)),
        "gloss",
        0,
        5,
      );
      const [fx, fy] = front(s * (w - 0.27), 0.38 + (m.sill - 0.2));
      disc([fx, fy], 11, "#151617", "satin");
      disc([fx, fy], 5, "#aab0b4", "gloss");
    }
    shape(
      [
        front(-0.55, 0.42 + m.sill - 0.2),
        front(0.55, 0.42 + m.sill - 0.2),
        front(0.62, 0.27 + m.sill - 0.2),
        front(-0.62, 0.27 + m.sill - 0.2),
      ],
      "#0d0e0f",
      "satin",
      0,
      6,
    );
    for (const draw of [front, rear])
      shape(
        [
          draw(-w - 0.05, m.sill + 0.045),
          draw(w + 0.05, m.sill + 0.045),
          draw(w + 0.05, -0.1),
          draw(-w - 0.05, -0.1),
        ],
        "#141516",
        "matte",
      );
    if (van || m.cladding)
      shape(
        [
          front(-w - 0.05, 0.5),
          front(w + 0.05, 0.5),
          front(w + 0.05, 0.42),
          front(-w - 0.05, 0.42),
        ],
        "#1a1b1c",
        "satin",
      );
    shape([front(-w, joint), front(w, joint)], gap, "paint", 1.6);

    // Rear: window, lamps, plate recess and bumper.
    const back = pane(
      rear,
      hatchback,
      van ? 0.3 : 0.06,
      0.86,
      van ? 0.8 : 0.84,
    );
    if (van) {
      for (const s of [1, -1]) {
        const p: Spot[] = [
          rear(s * 0.08, 2.0),
          rear(s * 0.62, 2.0),
          rear(s * 0.68, 1.45),
          rear(s * 0.08, 1.45),
        ];
        shape(p, "#0c0d0e", "gloss", 0, 9);
      }
      shape([rear(0, 2.2), rear(0, 0.55)], gap, "paint", 2.2);
    } else {
      shape(back, "#070809", "gloss", 8, 8);
      shape(back, "#0f1113", "gloss", 0, 8);
      if (!pickup && index !== 1)
        shape(
          [rear(-0.1, belt(end) + 0.1), rear(0.34, belt(end) + 0.17)],
          "#050505",
          "satin",
          3,
        );
    }
    const plateAt = pickup || van ? 0.62 : belt(end) - 0.3;
    shape(
      [
        rear(-0.27, plateAt + 0.125),
        rear(0.27, plateAt + 0.125),
        rear(0.23, plateAt - 0.105),
        rear(-0.23, plateAt - 0.105),
      ],
      pickup || van ? "#1a1b1c" : "#9a9a9a",
      pickup || van ? "satin" : "paint",
      0,
      6,
    );
    shape(
      [rear(-0.24, plateAt + 0.135), rear(0.24, plateAt + 0.135)],
      "#c3c7c9",
      index % 2 ? "chrome" : "paint",
      4,
    );
    for (const s of [1, -1]) {
      const inner = van || pickup ? 0.17 : index === 1 ? 0.48 : 0.36;
      const l: Spot[] = [
        rear(s * (w + 0.03), tailTop - 0.05),
        rear(s * (w - inner), tailTop - 0.07),
        rear(s * (w - inner * 0.86), tailLow + 0.07),
        rear(s * (w + 0.03), tailLow),
      ];
      shape(
        l,
        shade(
          rear(0, tailTop),
          rear(0, tailLow),
          "#6d0a0c",
          "#8f1113",
          "#3f0506",
        ),
        "gloss",
        0,
        5,
      );
      const mid = (tailTop + tailLow) / 2;
      shape(
        [rear(s * (w - inner * 0.7), mid), rear(s * (w - 0.05), mid)],
        "#d9c7c2",
        "gloss",
        6,
      );
      shape(
        [rear(s * (w - 0.12), 0.42), rear(s * (w - 0.34), 0.42)],
        "#7c0f10",
        "gloss",
        5,
      );
    }
    shape([rear(-w, 0.53), rear(w, 0.53)], gap, "paint", 1.8);
    shape(
      [
        rear(-0.62, m.sill + 0.2),
        rear(0.62, m.sill + 0.2),
        rear(0.56, m.sill + 0.03),
        rear(-0.56, m.sill + 0.03),
      ],
      "#141516",
      "satin",
      0,
      8,
    );
    disc(rear(0.44, m.sill + 0.07), 5, "#6f7375", "chrome");

    // Top: the dark trough with the wipers, and the roof.
    const h0 = m.cabin[0];
    shape(
      [top(x(h0 + 0.05), -w * 0.86), top(x(h0 + 0.05), w * 0.86)],
      "#0e0f10",
      "satin",
      9,
    );
    if (index === 3 || index === 0 || index === 7)
      shape(
        [
          top(x(m.cabin[1] + 0.2), -0.42),
          top(x(m.cabin[1] + 0.95), -0.42),
          top(x(m.cabin[1] + 0.95), 0.42),
          top(x(m.cabin[1] + 0.2), 0.42),
        ],
        "#0c0d0e",
        "gloss",
        0,
        6,
      );
    if (pickup)
      shape(
        [
          top(x(3.86), -w * 0.86),
          top(x(5.68), -w * 0.86),
          top(x(5.68), w * 0.86),
          top(x(3.86), w * 0.86),
        ],
        "#17181a",
        "satin",
      );

    // Lamps close by: housings with their bowls and bars of light.
    const lens = (view: number) => {
      const area = at(view);
      const along = lampPixels[1] / (m.name === "van" ? 0.6 : 0.8),
        high = lampPixels[0] / (upright ? 0.2 : 0.15);
      return {
        field(t0: number, v0: number, t1: number, v1: number): Spot[] {
          return [area(t0, v0), area(t1, v0), area(t1, v1), area(t0, v1)];
        },
        bowl(
          t: number,
          v: number,
          radius: number,
          ...rings: [number, string][]
        ) {
          const [px, py] = area(t, v);
          for (const [share, colour] of rings)
            shape(
              Array.from({ length: 28 }, (_, k): Spot => {
                const q = (k / 28) * Math.PI * 2;
                return [
                  px + Math.cos(q) * radius * share * high,
                  py + Math.sin(q) * radius * share * along,
                ];
              }),
              colour,
              "gloss",
            );
        },
        span: (t: number): [Spot, Spot] => [area(t, 0), area(t, 1)],
        ends: [area(0, 0.5), area(1, 0.5)] as [Spot, Spot],
      };
    };
    const head = lens(views.headLamp),
      stop = lens(views.tailLamp);
    shape(head.field(-0.02, -0.02, 1.02, 1.02), "#0b0c0d", "gloss");
    shape(
      head.field(0.02, 0.07, 0.99, 0.94),
      shade(...head.ends, "#25282b", "#3b3f42", "#8d9497", "#5c6265"),
      "gloss",
    );
    shape(
      head.field(0.05, 0.12, 0.62, 0.72),
      shade(...head.span(0.3), "#0e0f11", "#1c1e21"),
      "gloss",
      0,
      6,
    );
    const bowl: [number, string][] = [
      [1.25, "#6f7679"],
      [1.08, "#14161a"],
      [0.9, "#a9b1b5"],
      [0.62, "#dfe6e9"],
      [0.34, "#59626a"],
    ];
    head.bowl(0.2, 0.42, upright ? 0.052 : 0.038, ...bowl);
    if (index % 3 !== 1)
      head.bowl(0.45, 0.42, upright ? 0.045 : 0.032, ...bowl);
    shape(head.field(0.05, 0.78, 0.86, 0.88), "#e9eff2", "gloss", 0, 3);
    shape(head.field(0.72, 0.2, 0.9, 0.66), "#a8561a", "gloss", 0, 5);

    shape(stop.field(-0.02, -0.02, 1.02, 1.02), "#120304", "gloss");
    shape(
      stop.field(0.02, 0.05, 0.98, 0.95),
      shade(...stop.ends, "#57080b", "#7d0d10", "#4a0608"),
      "gloss",
    );
    shape(stop.field(0.06, 0.66, 0.9, 0.86), "#b3191b", "gloss", 0, 5);
    shape(stop.field(0.08, 0.72, 0.86, 0.79), "#d6403a", "gloss", 0, 3);
    shape(stop.field(0.06, 0.16, 0.34, 0.52), "#c9ccca", "gloss", 0, 5);
    shape(
      stop.field(0.42, 0.16, 0.9, 0.52),
      index % 2 ? "#8c1113" : "#a4531c",
      "gloss",
      0,
      5,
    );

    // Rim.
    const hub = onSheet(m, index, views.wheel, [0, 0]);
    disc(hub, 104, "#101010", "matte");
    disc(hub, 70, "#0b0b0b", "matte");
    disc(hub, 40, "#3c3d3e", "metal");
    const spokes = [10, 5, 5, 6, 7, 6, 8, 5][index];
    const alloy = [
      "#8d9194",
      "#a4a8ab",
      "#7c8083",
      "#a9adb0",
      "#9da1a4",
      "#8b8f92",
      "#7e8184",
      "#aeb2b5",
    ][index];
    if (van) {
      disc(hub, 66, "#8a8d90", "metal");
      for (let k = 0; k < 8; k++) {
        const t = (k / 8) * Math.PI * 2;
        disc(
          [hub[0] + Math.cos(t) * 46, hub[1] + Math.sin(t) * 46],
          9,
          "#0a0a0a",
          "matte",
        );
      }
    } else
      for (let k = 0; k < spokes; k++) {
        const t = (k / spokes) * Math.PI * 2;
        const ray = (r: number, off: number): Spot => {
          const c = Math.cos(t),
            s = Math.sin(t);
          return [hub[0] + c * r - s * off, hub[1] + s * r + c * off];
        };
        const g = 62 / spokes + 3;
        if (index % 2)
          for (const o of [-1, 1])
            shape(
              [
                ray(12, o * 2),
                ray(66, o * g - 3),
                ray(66, o * g + 3),
                ray(12, o * 6),
              ],
              alloy,
              "metal",
            );
        else
          shape(
            [
              ray(12, -g * 0.6),
              ray(66, -g * 0.8),
              ray(66, g * 0.8),
              ray(12, g * 0.6),
            ],
            alloy,
            "metal",
          );
      }
    for (const [r, l] of [[67, 7]] as const)
      shape(
        Array.from({ length: 49 }, (_, k): Spot => [
          hub[0] + r * Math.cos((k / 48) * 6.2832),
          hub[1] + r * Math.sin((k / 48) * 6.2832),
        ]),
        alloy,
        "metal",
        l,
      );
    disc(hub, 15, alloy, "metal");
    disc(hub, 8, "#2b2d2f", "satin");

    // Plain samples for parts without a drawing.
    const samples: [string, Finish][] = [
      ["#0a0a0a", "matte"],
      ["#ffffff", "paint"],
      ["#161616", "matte"],
      ["#8f9396", "metal"],
    ];
    samples.forEach(([c, f], i) => {
      const [px, py] = onSheet(
        m,
        index,
        [views.black, views.paint, views.tyre, views.metal][i],
        [0, 0],
      );
      shape(
        [
          [px - 24, py - 14],
          [px + 24, py - 14],
          [px + 24, py + 14],
          [px - 24, py + 14],
        ],
        c,
        f,
      );
    });
    // Québec plates: blue on white, three letters and three figures in either order.
    const dice = random(index * 977 + 5),
      letters = "ABCDEFGHJKLMNPQRSTVWXYZ";
    for (let k = 0; k < plateGrid.columns * plateGrid.rows; k++) {
      const [px, py] = onSheet(m, index, views.plate, [
        k % 4,
        1 - Math.floor(k / 4),
      ]);
      const word = Array.from(
        { length: 3 },
        () => letters[Math.floor(dice() * letters.length)],
      ).join("");
      const text =
        dice() < 0.55
          ? `${word[0]}${10 + Math.floor(dice() * 89)} ${word}`
          : `${100 + Math.floor(dice() * 899)} ${word}`;
      const { width: pw, height: ph } = plateGrid;
      shape(
        [
          [px, py],
          [px + pw, py],
          [px + pw, py + ph],
          [px, py + ph],
        ],
        "#e9ebec",
        "satin",
      );
      const pen = pens[0];
      pen.fillStyle = "#1d3f8f";
      pen.textAlign = "center";
      pen.font = "600 10px Helvetica, Arial, sans-serif";
      pen.fillText("Québec", px + pw / 2, py + 11);
      pen.font = "700 25px 'Arial Narrow', Helvetica, Arial, sans-serif";
      pen.fillText(text, px + pw / 2, py + 35, pw - 10);
      pen.font = "500 8px Helvetica, Arial, sans-serif";
      pen.fillText("Je me souviens", px + pw / 2, py + 47);
    }
  });
  return { colour: canvases[0], finish: canvases[1] };
}
