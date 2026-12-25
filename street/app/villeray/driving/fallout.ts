import * as T from "three";

/** What bursts off a plant: leaves of its own colours, chips of its bark, or bare twigs. */
export type Shower = {
  /** The middle of where they come from, and how far around it. */
  at: readonly [number, number, number];
  spread: readonly [wide: number, tall: number];
  /** The speed they start with. */
  way: readonly [number, number, number];
  /** How wildly they fly apart, in metres per second. */
  wild: number;
  count: number;
  colors: readonly T.Color[];
  /** Length of one, in metres. */
  size: number;
  /** Bark is narrow and falls faster than a leaf. */
  chip?: boolean;
  floor: number;
};

/** Leaves and chips in the air, which the chip moves by itself, and the stumps that stay. */
export function fallout(phone: boolean) {
  const group = new T.Group();
  const clock = { value: 0 };
  const most = phone ? 360 : 900;
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  shape.setAttribute("normal", new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  shape.setIndex([0, 2, 1, 0, 3, 2]);
  const store = (size: number) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(most * size), size);
    a.setUsage(T.DynamicDrawUsage);
    return a;
  };
  // Place and second of birth; speed and size; colour and the height of the ground; how it spins and is it a chip.
  const all = { born: store(4), way: store(4), hue: store(4), whim: store(2) };
  for (const [name, a] of Object.entries(all)) shape.setAttribute(name, a);
  shape.instanceCount = 0;
  const paper = new T.MeshLambertMaterial({ side: T.DoubleSide });
  paper.onBeforeCompile = (s) => {
    s.uniforms.clock = clock;
    const moving = `
      float age=clock-born.w;
      float chip=whim.y, drag=mix(2.6,.9,chip), sink=mix(1.5,8.,chip);
      // Air stops a leaf soon, which then sinks at an even pace and rocks from side to side.
      vec3 flown=born.xyz+way.xyz*(1.-exp(-age*drag))/drag;
      float down=sink*(age-(1.-exp(-age*drag))/drag);
      float airborne=flown.y-down-hue.w;
      float still=step(airborne,.012);
      float a=whim.x*6.283, beat=age*mix(3.+3.*whim.x,14.,chip)*(1.-still);
      flown.xz+=(1.-chip)*.16*vec2(sin(beat+a),cos(beat*.8+a))*min(1.,age*2.)*min(1.,max(airborne,0.)*2.);
      flown.y=max(hue.w+.012+.006*whim.x,flown.y-down);
      float tip=mix(1.1*sin(beat+a*3.)+beat*.35,.08*sin(a*5.),still), c=cos(a+beat*.3), d=sin(a+beat*.3);
      vec3 flat_=vec3(position.x*mix(.62,.3,chip),0.,position.z);
      flat_=vec3(flat_.x,flat_.z*sin(tip),flat_.z*cos(tip));
      flat_=vec3(c*flat_.x+d*flat_.z,flat_.y,c*flat_.z-d*flat_.x);
      float alive=step(0.,age)*(1.-smoothstep(9.,13.,age+whim.x*3.));`;
    s.vertexShader =
      "uniform float clock; attribute vec4 born, way, hue; attribute vec2 whim; varying vec3 tint; varying vec3 inLeaf;\n" +
      s.vertexShader
        .replace("#include <beginnormal_vertex>", `${moving}
        vec3 objectNormal=normalize(vec3(-d*sin(tip),cos(tip)+.6,-c*sin(tip)));`)
        .replace("#include <begin_vertex>", `
        // Right before the lens a leaf would hide the street.
        vec3 transformed=flown+flat_*way.w*alive*smoothstep(.9,3.2,distance(cameraPosition,flown));
        tint=hue.rgb; inLeaf=vec3(position.xz,chip);`);
    s.fragmentShader =
      "varying vec3 tint; varying vec3 inLeaf;\n" +
      s.fragmentShader.replace(
        "#include <map_fragment>",
        `// Pointed at both ends, with a paler rib.
        float half_=(1.-inLeaf.y*inLeaf.y)*(1.-.25*inLeaf.y);
        if(inLeaf.z<.5&&abs(inLeaf.x)>half_) discard;
        diffuseColor.rgb=tint*(1.+.35*(1.-inLeaf.z)*(1.-smoothstep(.0,.12,abs(inLeaf.x))));`,
      );
  };
  paper.customProgramCacheKey = () => "fallout";
  const pieces = new T.Mesh(shape, paper);
  pieces.name = "leaves in the air";
  pieces.receiveShadow = true;

  // What stays in the ground: a short trunk that ends in splinters around pale wood.
  const sides = 9;
  const [points, tones, faces]: number[][] = [[], [], []];
  const ring = (r: number, y: (i: number) => number, tone: number[]) => {
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      points.push(Math.cos(a) * r, y(i), Math.sin(a) * r);
      tones.push(...tone);
    }
  };
  const jag = (i: number) => 0.62 + 0.38 * Math.abs(Math.sin(i * 2.7 + 0.4));
  const [barkTone, woodTone] = [[0.11, 0.092, 0.078], [0.52, 0.37, 0.2]];
  ring(1.35, () => -0.4, barkTone);
  ring(1.02, () => 0.3, barkTone);
  ring(0.96, jag, barkTone);
  ring(0.94, jag, woodTone);
  ring(0.4, (i) => 0.45 + 0.25 * Math.abs(Math.sin(i * 1.9)), woodTone);
  for (let k = 0; k < 4; k++) {
    if (k === 2) continue;
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides,
        [p, q, r, s] = [k * sides + i, k * sides + j, (k + 1) * sides + i, (k + 1) * sides + j];
      faces.push(p, r, q, q, r, s);
    }
  }
  for (let i = 1; i < sides - 1; i++) faces.push(4 * sides, 4 * sides + i + 1, 4 * sides + i);
  const stub = new T.BufferGeometry();
  stub.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  stub.setAttribute("color", new T.Float32BufferAttribute(tones, 3));
  stub.setIndex(faces);
  stub.computeVertexNormals();
  const room = 96;
  const stumps = new T.InstancedMesh(stub, new T.MeshLambertMaterial({ vertexColors: true }), room);
  stumps.name = "stumps";
  stumps.count = 0;
  stumps.receiveShadow = true;
  for (const m of [pieces, stumps]) m.frustumCulled = false;
  group.add(pieces, stumps);
  const m = new T.Matrix4(),
    size = new T.Vector3();
  let next = 0,
    cut = 0,
    ends = -Infinity;
  const any = (spread: number) => (Math.random() + Math.random() - 1) * spread;
  return Object.assign(group, {
    shower({ at, spread: [wide, tall], way, wild, count, colors, size, chip, floor }: Shower) {
      for (let i = 0; i < (phone ? count * 0.5 : count); i++) {
        const n = next;
        next = (next + 1) % most;
        const { r, g, b } = colors[i % colors.length],
          light = 0.75 + Math.random() * 0.5,
          pace = 0.3 + Math.random() * 0.9;
        all.born.setXYZW(n, at[0] + any(wide), Math.max(floor + 0.05, at[1] + any(tall)), at[2] + any(wide), clock.value);
        all.way.setXYZW(n, way[0] * pace + any(wild), way[1] * pace + any(wild) + wild * 0.35, way[2] * pace + any(wild), size * (0.7 + Math.random() * 0.6));
        all.hue.setXYZW(n, r * light, g * light, b * light, floor);
        all.whim.setXY(n, Math.random(), chip ? 1 : 0);
        for (const a of Object.values(all)) {
          a.addUpdateRange(n * a.itemSize, a.itemSize);
          a.needsUpdate = true;
        }
        shape.instanceCount = Math.max(shape.instanceCount, n + 1);
      }
      ends = clock.value + 13;
    },
    /** Leaves the foot of a trunk in the ground. */
    stump(x: number, y: number, z: number, trunk: number) {
      const n = cut++ % room;
      m.makeRotationY(n * 2.4).scale(size.set(trunk, 0.13 + trunk * 0.9, trunk)).setPosition(x, y, z);
      stumps.setMatrixAt(n, m);
      stumps.count = Math.min(room, cut);
      stumps.instanceMatrix.needsUpdate = true;
    },
    /** Lets time pass. Says whether something still flies or fades. */
    drift(dt: number) {
      if (clock.value > ends) return false;
      clock.value += dt;
      if (clock.value > ends) {
        shape.instanceCount = next = 0;
        return false;
      }
      return true;
    },
    clear() {
      shape.instanceCount = stumps.count = next = cut = 0;
      ends = -Infinity;
    },
  });
}
export type Fallout = ReturnType<typeof fallout>;
