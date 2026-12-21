if (m.stairwellFlight || m.stairwellFlights?.length) {
  for (const stair of m.stairwellFlights ?? [m]) {
    const { closed, beam, height } = stair.stairwellFlight;
    const iron = stair.iron ?? m.iron ?? "#777368";
    const run = stair.flight.map((pair) =>
      pair.map(([x, y, z]) => vec(x - w / 2, y, z)),
    );
    const n = run.length - 1,
      thickness = 0.045;
    const lift = (p, dy) => vec(p.x, p.y + dy, p.z);
    const sides = [0, 1].map(
      (k) =>
        new T.CatmullRomCurve3(
          run.map((edge) => edge[k]),
          false,
          "catmullrom",
        ),
    );

    // A strip shares normals along the sweep, with sharp corners across its width.
    function strip(sections, color) {
      const positions = [],
        indices = [];
      for (const [p, q] of sections) {
        const i = positions.length / 3;
        positions.push(...p.toArray(), ...q.toArray());
        if (i) indices.push(i - 2, i - 1, i, i, i - 1, i + 1);
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute(
        "position",
        new T.Float32BufferAttribute(positions, 3),
      );
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      solid(geometry, { color, roughness: 0.78, side: T.DoubleSide });
    }

    for (let i = 0; i < n; i++) {
      const [a, b] = run[i],
        [c, d] = run[i + 1];
      const y = c.y;
      const tread = [a, b, d, c].map((p) => new T.Vector2(p.x, -p.z));
      const board = solid(
        new T.ExtrudeGeometry(new T.Shape(tread), {
          depth: thickness,
          bevelEnabled: false,
        }),
        { color: "#675d50", roughness: 0.84 },
      );
      board.rotation.x = -Math.PI / 2;
      board.position.y = y - thickness;
      if (closed)
        strip(
          [
            i === 0 ? [a, b] : [lift(a, -thickness), lift(b, -thickness)],
            [lift(a, y - a.y), lift(b, y - b.y)],
          ],
          "#8b8070",
        );
    }

    for (let k = 0; k < 2; k++) {
      const side = sides[k],
        steps = 6 * n;
      const sections = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = side.getPoint(t);
        const across = sides[1 - k].getPoint(t).sub(p).normalize();
        const a = lift(p, 0.012).addScaledVector(across, -0.042);
        const b = lift(p, 0.012).addScaledVector(across, 0.042);
        sections.push([a, b, lift(b, -0.315), lift(a, -0.315)]);
      }
      for (let j = 0; j < 4; j++)
        strip(
          sections.map((s) => [s[j], s[(j + 1) % 4]]),
          beam,
        );
      for (const [a, b, c, d] of [sections[0], sections[steps]])
        strip(
          [
            [a, b],
            [d, c],
          ],
          beam,
        );

      const handrail = new T.CatmullRomCurve3(
        side.points.map((p) => lift(p, height)),
        false,
        "catmullrom",
      );
      solid(new T.TubeGeometry(handrail, steps, 0.021, 8), {
        color: iron,
        roughness: 0.53,
        metalness: 0.18,
      });
      const count = Math.ceil(side.getLength() / 0.105);
      for (let i = 0; i <= count; i++) {
        const p = side.getPointAt(i / count);
        const gauge =
          i === 0 || i === count ? 0.043 : i % 9 === 0 ? 0.03 : 0.014;
        rod(p.toArray(), lift(p, height).toArray(), gauge, iron);
      }
    }
  }
}
