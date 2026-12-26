/**
 * Runs inside the page of a finished build, and finds surfaces that fight for the same pixels.
 *
 * It draws the same moment, from the same camera, several times over with a slightly different
 * near plane. That moves no edge, no leaf and no texture by any part of a pixel: all it changes is
 * how depths are rounded. So each pixel that changes shows two surfaces whose depths are too close
 * to tell apart. Then the drawing is taken apart until the two triangles are known.
 */
(() => {
  const made = { worlds: [], render: undefined, camera: undefined, picture: undefined, sheet: undefined };
  const devtools = new EventTarget();
  Object.defineProperty(window, "__THREE_DEVTOOLS__", { value: devtools });
  devtools.addEventListener("observe", ({ detail }) => {
    if (detail.isScene) return made.worlds.push(detail);
    if (!detail.isWebGLRenderer || made.render) return;
    made.render = detail;
    const sorted = detail.setOpaqueSort;
    detail.setOpaqueSort = (order) => sorted((made.order = order));
    const { render } = detail;
    detail.render = function (world, camera) {
      const target = detail.getRenderTarget();
      if (world.isScene && camera.isPerspectiveCamera && target?.samples === 4)
        Object.assign(made, { world, camera, picture: target });
      else if (world.isMesh && world.material.isShaderMaterial) made.sheet = { mesh: world, camera };
      return render.call(detail, world, camera);
    };
    detail.plain = render;
  });

  // Half floats as brightness on a scale that is about as even as the eye's.
  const even = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) {
    const e = (i >> 10) & 31,
      f = i & 1023,
      v = e ? (e === 31 ? 4 : 2 ** (e - 15) * (1 + f / 1024)) : f * 2 ** -24;
    even[i] = i & 0x8000 ? 0 : Math.pow(Math.min(v, 4) / 1.2, 1 / 2.2);
  }

  let sheets;
  /** Two sheets to draw on: one as the page's own without smoothing, one that takes a depth. */
  function ready(wide, high) {
    const { picture } = made;
    if (sheets?.wide === wide && sheets.high === high) return sheets;
    sheets?.seen.dispose();
    sheets?.told.dispose();
    const Target = picture.constructor,
      Depth = picture.depthTexture.constructor;
    const half = 1016,
      float = 1015,
      rgba = 1023;
    const seen = new Target(wide, high, { type: half, format: rgba });
    // As deep as what the page draws on.
    seen.depthTexture = new Depth(wide, high, picture.depthTexture.type);
    const told = new Target(1, 1, { type: float, format: rgba, depthBuffer: false });
    const { mesh, camera } = made.sheet;
    const material = new mesh.material.constructor({
      uniforms: { depth: { value: seen.depthTexture }, at: { value: { x: 0, y: 0, isVector2: true } } },
      vertexShader: "void main(){ gl_Position = vec4( position.xy, 0., 1. ); }",
      fragmentShader: "uniform highp sampler2D depth; uniform vec2 at; void main(){ gl_FragColor = vec4( texelFetch( depth, ivec2( at ), 0 ).r ); }",
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const quad = new mesh.constructor(mesh.geometry, material);
    quad.frustumCulled = false;
    return (sheets = { wide, high, seen, told, quad, camera, lamps: [] });
  }

  /** Whether a mesh, its parents and its material are shown at all. */
  const shown = (o) => {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
  };
  const drawnThings = () => {
    const all = [];
    made.world.traverse((o) => {
      if ((o.isMesh || o.isLine || o.isPoints) && shown(o)) all.push(o);
    });
    return all;
  };

  /** What the shape of a mesh is and where it hangs, in words that stay the same from view to view. */
  function named(o) {
    const path = [];
    for (let p = o; p && p !== made.world; p = p.parent) path.unshift(p.name || p.type);
    const m = [o.material].flat()[0];
    const map = m.map?.image?.src || m.map?.name || (m.map ? "map" : "");
    const looks = [
      m.name,
      m.type.replace("Mesh", "").replace("Material", ""),
      m.color?.getHexString?.(),
      map && map.split("/").pop(),
      m.transparent && "clear",
      m.polygonOffset && `lifted ${m.polygonOffsetFactor}/${m.polygonOffsetUnits}`,
      m.side === 2 && "both",
    ].filter(Boolean);
    const kinds = Object.keys(o.geometry.attributes).filter((k) => !/^(position|normal|uv)$/.test(k));
    return `${path.join(">")} {${looks.join(" ")}} [${kinds.join(" ")}]${o.isInstancedMesh ? "x" : ""}`;
  }

  /** Calls `work` while the page's own upkeep is held still. */
  function held(work) {
    const { render, camera } = made,
      shadows = render.shadowMap.needsUpdate,
      auto = render.autoClear,
      target = render.getRenderTarget(),
      kept = [...camera.projectionMatrix.elements];
    render.shadowMap.needsUpdate = false;
    try {
      return work();
    } finally {
      kept.forEach((v, i) => (camera.projectionMatrix.elements[i] = v));
      render.shadowMap.needsUpdate = shadows;
      render.autoClear = auto;
      render.setRenderTarget(target);
    }
  }
  /** Sets the near plane without touching where anything falls on the picture. */
  function nearer(share) {
    const { camera } = made,
      p = camera.projectionMatrix.elements,
      n = camera.near * share,
      f = camera.far;
    if (camera.reversedDepth) {
      p[10] = n / (f - n);
      p[14] = (f * n) / (f - n);
    } else {
      p[10] = -(f + n) / (f - n);
      p[14] = (-2 * f * n) / (f - n);
    }
  }
  function metres(depth) {
    const { camera } = made,
      p = camera.projectionMatrix.elements;
    if (camera.reversedDepth ? depth <= 0 : depth >= 1) return Infinity;
    return p[14] / ((camera.reversedDepth ? depth : depth * 2 - 1) + p[10]);
  }

  const shares = [1, 1.0061, 0.9893, 1.0177, 0.9791, 1.0313];
  /** Draws the picture some times over and marks what changed. */
  function changes(wide, high, least) {
    const { render, camera, world } = made,
      { seen } = ready(wide, high);
    const many = wide * high,
      low = new Float32Array(many * 3).fill(9),
      top = new Float32Array(many * 3),
      raw = new Uint16Array(many * 4),
      flips = new Uint8Array(many);
    let before;
    for (const share of shares) {
      nearer(share);
      render.setRenderTarget(seen);
      render.plain.call(render, world, camera);
      render.readRenderTargetPixels(seen, 0, 0, wide, high, raw);
      const now = new Float32Array(many * 3);
      for (let i = 0; i < many; i++) {
        let d = 0;
        for (let k = 0; k < 3; k++) {
          const v = even[raw[4 * i + k]];
          now[3 * i + k] = v;
          if (v < low[3 * i + k]) low[3 * i + k] = v;
          if (v > top[3 * i + k]) top[3 * i + k] = v;
          if (before) d = Math.max(d, Math.abs(v - before[3 * i + k]));
        }
        if (d > least) flips[i]++;
      }
      before = now;
    }
    const change = new Float32Array(many);
    for (let i = 0; i < many; i++)
      change[i] = Math.max(top[3 * i] - low[3 * i], top[3 * i + 1] - low[3 * i + 1], top[3 * i + 2] - low[3 * i + 2]);
    return { change, flips };
  }
  /** What changes when things of one material that lie at the same depth are drawn the other way round. */
  function swaps(wide, high) {
    const { render, camera, world } = made,
      { seen } = ready(wide, high);
    const many = wide * high,
      a = new Uint16Array(many * 4),
      b = new Uint16Array(many * 4);
    // three.js turns the whole list around where depths are counted down.
    const way = camera.reversedDepth ? -1 : 1;
    const order = (turned) => (p, q) =>
      way *
      (p.groupOrder - q.groupOrder ||
        p.renderOrder - q.renderOrder ||
        p.material.id - q.material.id ||
        turned * (p.z - q.z || p.id - q.id));
    const kept = made.order ?? null;
    nearer(1);
    for (const [turned, raw] of [[1, a], [-1, b]]) {
      render.setOpaqueSort(order(turned));
      render.setRenderTarget(seen);
      render.plain.call(render, world, camera);
      render.readRenderTargetPixels(seen, 0, 0, wide, high, raw);
    }
    render.setOpaqueSort(kept);
    const change = new Float32Array(many);
    for (let i = 0; i < many; i++)
      for (let k = 0; k < 3; k++) change[i] = Math.max(change[i], Math.abs(even[a[4 * i + k]] - even[b[4 * i + k]]));
    return { change, flips: new Uint8Array(many) };
  }

  /** Changed pixels that lie together, the largest patch first. */
  function patches({ change, flips }, wide, high, least) {
    const cell = 8,
      across = Math.ceil(wide / cell),
      down = Math.ceil(high / cell),
      sum = new Float32Array(across * down),
      count = new Uint32Array(across * down);
    let pixels = 0;
    for (let i = 0; i < change.length; i++)
      if (change[i] > least) {
        const c = Math.floor((i % wide) / cell) + Math.floor(i / wide / cell) * across;
        sum[c] += change[i];
        count[c]++;
        pixels++;
      }
    const label = new Int32Array(across * down).fill(-1),
      found = [];
    for (let c = 0; c < label.length; c++) {
      if (!count[c] || label[c] >= 0) continue;
      const patch = { pixels: 0, sum: 0, cells: [] },
        todo = [c];
      label[c] = found.length;
      while (todo.length) {
        const at = todo.pop(),
          x = at % across,
          y = Math.floor(at / across);
        patch.pixels += count[at];
        patch.sum += sum[at];
        patch.cells.push(at);
        for (let u = Math.max(0, x - 1); u <= Math.min(across - 1, x + 1); u++)
          for (let v = Math.max(0, y - 1); v <= Math.min(down - 1, y + 1); v++) {
            const next = u + v * across;
            if (count[next] && label[next] < 0) (label[next] = found.length), todo.push(next);
          }
      }
      found.push(patch);
    }
    found.sort((a, b) => b.pixels - a.pixels);
    /** Pixels of a patch to look into, spread over it, those that change most first. */
    const probes = (patch, many) =>
      patch.cells
        .map((c) => {
          let best = -1;
          const x0 = (c % across) * cell,
            y0 = Math.floor(c / across) * cell;
          for (let y = y0; y < Math.min(high, y0 + cell); y++)
            for (let x = x0; x < Math.min(wide, x0 + cell); x++) {
              const i = y * wide + x;
              if (change[i] > least && (best < 0 || change[i] + flips[i] > change[best] + flips[best])) best = i;
            }
          return best;
        })
        .sort((a, b) => flips[b] - flips[a] || change[b] - change[a])
        .filter((_, i, all) => i % Math.max(1, Math.floor(all.length / many)) === 0)
        .slice(0, many);
    return { found, pixels, probes };
  }

  /** A thing without what hangs from it, which has its own turn. */
  const leaf = (o) => (o.children.length ? Object.create(o, { children: { value: [] } }) : o);
  /** Draws only some things at one pixel, and says how far away the first of them is. */
  function reach(things, x, y) {
    const { render, camera, world } = made,
      { seen, told, quad, camera: flat, lamps } = sheets;
    const all = world.children;
    world.children = [...lamps, ...things.map(leaf)];
    seen.scissorTest = true;
    seen.scissor.set(x, y, 1, 1);
    render.setRenderTarget(seen);
    try {
      render.plain.call(render, world, camera);
    } finally {
      world.children = all;
      seen.scissorTest = false;
    }
    quad.material.uniforms.at.value = { x, y, isVector2: true };
    render.setRenderTarget(told);
    render.plain.call(render, quad, flat);
    const out = new Float32Array(4);
    render.readRenderTargetPixels(told, 0, 0, 1, 1, out);
    return metres(out[0]);
  }
  /** Everything that is drawn at a pixel, nearest first. */
  function layersAt(things, x, y) {
    const found = [];
    const split = (set) => {
      const away = reach(set, x, y);
      if (away === Infinity) return;
      if (set.length === 1) return found.push({ thing: set[0], away });
      split(set.slice(0, set.length >> 1));
      split(set.slice(set.length >> 1));
    };
    split(things);
    return found.sort((a, b) => a.away - b.away);
  }
  /** Draws only a stretch of the corners of a mesh while `work` goes on. */
  function limited(o, work) {
    const own = Object.hasOwn(o, "onBeforeRender") ? o.onBeforeRender : undefined,
      before = o.onBeforeRender;
    let from = 0,
      to = Infinity,
      seen;
    const { drawRange } = o.geometry,
      kept = { ...drawRange };
    o.onBeforeRender = function (...a) {
      drawRange.start = kept.start;
      drawRange.count = kept.count;
      before.apply(this, a);
      const start = drawRange.start,
        most = o.geometry.index?.count ?? o.geometry.attributes.position.count,
        end = Math.min(most, start + drawRange.count);
      seen = [start, end];
      drawRange.start = Math.max(start, from);
      drawRange.count = Math.max(0, Math.min(end, to) - drawRange.start);
    };
    try {
      return work(
        (a, b) => ((from = a), (to = b)),
        () => seen,
      );
    } finally {
      if (own) o.onBeforeRender = own;
      else delete o.onBeforeRender;
      drawRange.start = kept.start;
      drawRange.count = kept.count;
    }
  }
  /** The nearest triangles of a mesh at a pixel, with how far away each is. */
  function trianglesAt(o, x, y, within) {
    if (!o.isMesh || Array.isArray(o.material)) return [];
    return limited(o, (range, span) => {
      reach([o], x, y);
      const [start, end] = span() ?? [0, 0],
        found = [];
      let turns = 0;
      const split = (a, b) => {
        if (b <= a || found.length > 5 || turns++ > 220) return;
        range(a, b);
        const away = reach([o], x, y);
        if (away > within) return;
        if (b - a <= 3) return found.push({ from: a, away });
        const middle = a + 3 * Math.ceil((b - a) / 6);
        split(a, middle);
        split(middle, b);
      };
      split(start, end);
      return found.sort((a, b) => a.away - b.away);
    });
  }
  /** Reads the numbers of a drawn triangle back from the graphics chip. */
  function corners(o, from) {
    const { render } = made,
      gl = render.getContext();
    let read;
    const own = Object.hasOwn(o, "onAfterRender") ? o.onAfterRender : undefined;
    o.onAfterRender = () => {
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      const indexed = o.geometry.index;
      let list = [from, from + 1, from + 2];
      if (indexed) {
        const size = gl.getBufferParameter(gl.ELEMENT_ARRAY_BUFFER, gl.BUFFER_SIZE) / indexed.count;
        const got = size === 2 ? new Uint16Array(3) : new Uint32Array(3);
        gl.getBufferSubData(gl.ELEMENT_ARRAY_BUFFER, from * size, got);
        list = [...got];
      }
      read = { list, values: {} };
      const count = gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES);
      const bound = gl.getParameter(gl.ARRAY_BUFFER_BINDING);
      for (let i = 0; i < count; i++) {
        const { name } = gl.getActiveAttrib(program, i),
          at = gl.getAttribLocation(program, name);
        if (at < 0 || !gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_ENABLED)) continue;
        if (gl.getVertexAttrib(at, 0x88fe)) continue;
        const buffer = gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING),
          size = gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_SIZE),
          type = gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_TYPE),
          normalized = gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_NORMALIZED),
          offset = gl.getVertexAttribOffset(at, gl.VERTEX_ATTRIB_ARRAY_POINTER);
        const Kind = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5124: Int32Array, 5125: Uint32Array, 5126: Float32Array, 5131: Uint16Array }[type];
        const stride = gl.getVertexAttrib(at, gl.VERTEX_ATTRIB_ARRAY_STRIDE) || size * Kind.BYTES_PER_ELEMENT;
        const top = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[type] ?? 1;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        read.values[name] = list.map((v) => {
          const out = new Kind(size);
          gl.getBufferSubData(gl.ARRAY_BUFFER, v * stride + offset, out);
          return [...out].map((n) => (normalized ? n / top : n));
        });
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, bound);
    };
    try {
      reach([o], 0, 0);
    } finally {
      if (own) o.onAfterRender = own;
      else delete o.onAfterRender;
    }
    return read;
  }
  /** Which copies of an instanced mesh show at a pixel: the nearest, and the first within `slack`. */
  function copiesAt(o, x, y, near, slack) {
    const holder = o.isInstancedMesh ? [o, "count"] : o.geometry.isInstancedBufferGeometry ? [o.geometry, "instanceCount"] : undefined;
    if (!holder) return;
    const [at, name] = holder,
      all = at[name];
    if (!Number.isFinite(all)) return;
    const first = (within) => {
      let low = 0,
        high = all;
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        at[name] = middle;
        if (reach([o], x, y) <= within) high = middle;
        else low = middle;
      }
      at[name] = all;
      return low;
    };
    const own = Object.hasOwn(o, "onBeforeRender") ? o.onBeforeRender : undefined;
    const found = [...new Set([first(near + 1e-6), first(near + slack)])];
    if (own) o.onBeforeRender = own;
    return found.map((i) => ({ i, form: o.instanceMatrix?.array ? [...o.instanceMatrix.array.slice(16 * i, 16 * i + 16)].map((n) => round(n)) : undefined, tint: o.instanceColor?.array ? [...o.instanceColor.array.slice(3 * i, 3 * i + 3)].map((n) => round(n, 100)) : undefined }));
  }
  const round = (n, k = 1000) => Math.round(n * k) / k;
  function toldTriangle(o, from) {
    let read;
    try {
      read = corners(o, from);
    } catch (e) {
      return { broken: String(e).slice(0, 80) };
    }
    if (!read) return;
    const m = o.matrixWorld.elements,
      place = ([x, y, z = 0]) => [
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
      ];
    const at = (read.values.position ?? []).map(place).map((p) => p.map((n) => round(n)));
    const more = {};
    for (const [k, v] of Object.entries(read.values)) if (k !== "position" && k !== "uv") more[k] = v[0].map((n) => round(n, 100));
    return { at, more };
  }

  /** Where a pixel lies in the world. */
  function placeOf(x, y, away) {
    const { camera } = made,
      p = camera.projectionMatrix.elements,
      m = camera.matrixWorld.elements,
      { wide, high } = sheets;
    const u = (((x + 0.5) / wide) * 2 - 1 + p[8]) / p[0],
      v = (((y + 0.5) / high) * 2 - 1 + p[9]) / p[5];
    const e = [u * away, v * away, -away];
    return [0, 1, 2].map((i) => round(m[i] * e[0] + m[4 + i] * e[1] + m[8 + i] * e[2] + m[12 + i]));
  }
  /** Things that leave no depth, such as stains and shadows, that show at a pixel. */
  function veilsAt(things, x, y) {
    const { render, camera, world } = made,
      { seen } = sheets,
      raw = new Uint16Array(4);
    const tone = () => {
      seen.scissorTest = true;
      seen.scissor.set(x, y, 1, 1);
      render.setRenderTarget(seen);
      render.plain.call(render, world, camera);
      seen.scissorTest = false;
      render.readRenderTargetPixels(seen, x, y, 1, 1, raw);
      return raw.join();
    };
    const all = tone();
    return things
      .filter((o) => [o.material].flat().some((m) => !m.depthWrite))
      .filter((o) => {
        o.visible = false;
        const without = tone();
        o.visible = true;
        return without !== all;
      })
      .map(named);
  }
  /** Names what fights at a pixel. */
  function culprits(things, x, y, deep) {
    const all = layersAt(things, x, y);
    if (!all.length) return;
    const near = all[0].away,
      slack = Math.max(0.03, near * 0.004);
    const close = all.filter((l) => l.away - near < slack).slice(0, 4);
    const parts = deep
      ? close.flatMap(({ thing, away }) =>
          trianglesAt(thing, x, y, near + slack).slice(0, 4).map((t) => ({ who: named(thing), id: thing.id, away: t.away, from: t.from, ...toldTriangle(thing, t.from) })),
        )
      : [];
    parts.sort((a, b) => a.away - b.away);
    return {
      at: placeOf(x, y, near),
      away: round(near),
      who: close.map((c) => ({ name: named(c.thing), gap: round(c.away - near, 1e5), copies: deep ? copiesAt(c.thing, x, y, c.away, 0.004) : undefined })),
      veils: close.length < 2 ? veilsAt(things, x, y) : undefined,
      parts: parts.slice(0, 6).map((p) => ({ ...p, away: undefined, gap: round(p.away - near, 1e5) })),
    };
  }

  /**
   * Looks for fights in the present view. `probe` patches are taken apart, each at a few pixels.
   */
  function look({ least = 0.035, probe = 5, each = 1, deep = true, ties = false, wide, high } = {}) {
    const { picture } = made;
    if (!picture) return { error: "nothing drawn yet" };
    wide ??= Math.min(1280, picture.width);
    high ??= Math.round((wide * picture.height) / picture.width);
    return held(() => {
      const result = changes(wide, high, least);
      const { found, pixels, probes } = patches(result, wide, high, least);
      let sum = 0;
      for (const p of found) sum += p.sum;
      const out = { wide, high, pixels, sum: round(sum), patches: found.length, found: [] };
      const things = drawnThings();
      // Without its lamps the world would need other programs.
      sheets.lamps = [];
      made.world.traverseVisible((o) => o.isLight && sheets.lamps.push(leaf(o)));
      nearer(1);
      for (const patch of found.filter((p) => p.pixels > 5).slice(0, probe))
        for (const i of probes(patch, each)) {
          const x = i % wide,
            y = Math.floor(i / wide);
          out.found.push({ pixels: patch.pixels, strength: round(patch.sum / patch.pixels, 100), x, y: high - 1 - y, ...culprits(things, x, y, deep) });
        }
      if (ties) {
        const swapped = swaps(wide, high),
          p = patches(swapped, wide, high, least);
        out.swapped = { pixels: p.pixels, found: [] };
        nearer(1);
        for (const patch of p.found.filter((q) => q.pixels > 12).slice(0, probe))
          for (const i of p.probes(patch, 1)) {
            const x = i % wide,
              y = Math.floor(i / wide);
            out.swapped.found.push({ pixels: patch.pixels, x, y: high - 1 - y, ...culprits(things, x, y, deep) });
          }
      }
      const { camera } = made;
      out.eye = [camera.matrixWorld.elements[12], camera.matrixWorld.elements[13], camera.matrixWorld.elements[14]].map((n) => round(n));
      out.near = camera.near;
      out.mask = [];
      for (let i = 0; i < result.change.length; i++) if (result.change[i] > least) out.mask.push(i);
      return out;
    });
  }
  window.seams = {
    made,
    look,
    /** Puts the page's camera at a view of an address, as going back in the browser does. */
    go(search) {
      history.replaceState(null, "", search);
      dispatchEvent(new PopStateEvent("popstate"));
    },
  };
})();
