import * as T from "three";
import { sidewalkRise } from "./slabs.ts";
import { border, coverage, type ZoneOutline } from "./zone.ts";

// Metres that the wall stands high, and that its light lies on the ground on either side.
const tall = 15,
  spill = 3.2,
  // Metres from the eye at which nothing of it is left at street level.
  limit = 420,
  // Pixels from the middle of the line to where its light ends, on the map.
  line = 9,
  // Milliseconds for which the light goes on rising after the last move.
  lull = 24_000;

/** One piece for each short stretch of the outline, with the height of the ground along it. */
export function* wallPieces(
  { outline }: Pick<ZoneOutline, "outline">,
  ground: (x: number, z: number) => number,
  stretch = 6,
  /** Whether there is light at a place. */
  lit: (x: number, z: number) => boolean = () => true,
) {
  const n = outline.length;
  const way = outline.map(([x, z], i) => {
    const [u, v] = outline[(i + 1) % n];
    const long = Math.hypot(u - x, v - z);
    return { x: (u - x) / long, z: (v - z) / long, long };
  });
  // Where two stretches meet, both end on the line that halves the corner.
  const corner = way.map((b, i) => {
    const a = way[(i + n - 1) % n];
    const x = a.z + b.z,
      z = -a.x - b.x;
    const whole = Math.max(1, (x * x + z * z) / 2);
    return [x / whole, z / whole];
  });
  const ends: number[] = [],
    outs: number[] = [],
    run: number[] = [],
    lowA: number[] = [],
    lowB: number[] = [];
  const shines: boolean[] = [];
  let along = 0;
  for (const [i, [x, z]] of outline.entries()) {
    const { long, ...to } = way[i];
    const parts = Math.ceil(long / stretch);
    const spot = (k: number) => {
      const s = (long * k) / parts;
      const out =
        k === 0 ? corner[i] : k === parts ? corner[(i + 1) % n] : [to.z, -to.x];
      return { x: x + to.x * s, z: z + to.z * s, out };
    };
    for (let k = 0; k < parts; k++) {
      if (run.length % 128 === 0) yield;
      const pair = [spot(k), spot(k + 1)];
      const middle = spot(k + 0.5);
      const visible = lit(middle.x, middle.z);
      shines.push(visible);
      for (const p of pair) {
        ends.push(p.x, p.z);
        outs.push(...p.out);
      }
      for (const [p, low] of [[pair[0], lowA] as const, [pair[1], lowB] as const])
        for (const side of [-spill, 0, spill])
          low.push(visible ? ground(p.x + p.out[0] * side, p.z + p.out[1] * side) : 0);
      run.push(along, (along += long / parts));
    }
  }
  // Where the ground folds inside a piece, both its ends rise, along with the piece beside it.
  const pieces = run.length / 2;
  const rises = new Float32Array(pieces);
  for (let i = 0; i < pieces; i++) {
    if (i % 64 === 0) yield;
    if (!shines[i]) continue;
    // The strip has three rails across a terrain grid with eight metres between samples.
    for (let rail = 0; rail < 3; rail++) {
      const side = (rail - 1) * spill;
      const point = (j: number) => ends[i * 4 + j] + side * outs[i * 4 + j];
      const x = point(0), z = point(1), dx = point(2) - x, dz = point(3) - z;
      const a = lowA[i * 3 + rail], b = lowB[i * 3 + rail];
      for (const t of [0.25, 0.5, 0.75])
        rises[i] = Math.max(rises[i], ground(x + t * dx, z + t * dz) - (a + t * (b - a)));
    }
  }
  for (let i = 0; i < pieces; i++)
    for (let k = 0; k < 3; k++) {
      lowA[3 * i + k] += Math.max(rises[i], rises[(i + pieces - 1) % pieces]);
      lowB[3 * i + k] += Math.max(rises[i], rises[(i + 1) % pieces]);
    }
  const shape = new T.InstancedBufferGeometry();
  // How far along the stretch, to which side, and how high. What lies on the ground is below zero.
  shape.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      [
        [0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1],
        [0, -1, -1], [1, -1, -1], [0, 0, -1], [1, 0, -1], [0, 1, -1], [1, 1, -1],
      ].flat(),
      3,
    ),
  );
  shape.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 5, 7, 6, 6, 7, 8, 7, 9, 8]);
  for (const [name, list, size] of [
    ["ends", ends, 4],
    ["outs", outs, 4],
    ["run", run, 2],
    ["lowA", lowA, 3],
    ["lowB", lowB, 3],
  ] as const)
    shape.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(list.filter((_, i) => shines[Math.floor(i / size)])), size));
  shape.instanceCount = shines.filter(Boolean).length;
  return shape;
}

/**
 * A wall of blue light along the outline of a zone, in one drawing. It is bright at its foot and
 * close by, and gone from further inside. On the map it is a line with a low rim.
 */
function zoneWall(shape: T.InstancedBufferGeometry, phone: boolean) {
  const uniforms = {
    clock: { value: 0 },
    high: { value: tall },
    // 0 in the street, 1 far above it.
    map: { value: 0 },
    // Metres that a pixel covers a metre away.
    pixel: { value: 0.001 },
    // Where someone last went through, and for how many seconds the light has run from there.
    hit: { value: new T.Vector4(0, 0, 0, 9) },
    // The car, or whoever walks, for whom the light parts.
    guest: { value: new T.Vector3(0, -999, 0) },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
    // Light is added, and what shines through loses a little, or snow would hide it.
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -8,
    vertexShader: `
      uniform float high, map, pixel;
      attribute vec4 ends, outs; attribute vec2 run; attribute vec3 lowA, lowB;
      varying vec3 spot; varying vec2 on; varying float side; flat varying vec2 facing; flat varying float lies;
      void main() {
        vec2 a = ends.xy, b = ends.zw, at = mix( a, b, position.x ), out_ = mix( outs.xy, outs.zw, position.x );
        side = position.y;
        lies = step( position.z, -.5 );
        facing = normalize( vec2( b.y - a.y, a.x - b.x ) );
        vec3 low = mix( lowA, lowB, position.x );
        float away = distance( cameraPosition, vec3( at.x, low.y, at.y ) );
        float wide = mix( ${spill.toFixed(1)}, max( .4, away * pixel * ${line.toFixed(1)} ), map );
        float up = max( 0., position.z ) * high;
        on = vec2( mix( run.x, run.y, position.x ), up );
        spot = vec3( at.x + out_.x * side * wide, ( side < -.5 ? low.x : side > .5 ? low.z : low.y ) + up + mix( ${(sidewalkRise + 0.03).toFixed(3)}, .3 + wide * .12, map ) * lies, at.y + out_.y * side * wide );
        gl_Position = projectionMatrix * viewMatrix * vec4( spot, 1. );
        // Stretches too far away to be seen are not drawn at all.
        if ( map < .01 && distance( cameraPosition.xz, ( a + b ) * .5 ) > ${(limit + 12).toFixed(1)} ) gl_Position = vec4( 2., 2., 2., 1. );
      }`,
    fragmentShader: `
      uniform float clock, high, map; uniform vec4 hit; uniform vec3 guest;
      varying vec3 spot; varying vec2 on; varying float side; flat varying vec2 facing; flat varying float lies;
      float dice( vec2 p ) { p = fract( p * vec2( .1031, .1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
      float soft( vec2 p ) {
        vec2 i = floor( p ), f = fract( p );
        f *= f * ( 3. - 2. * f );
        return mix( mix( dice( i ), dice( i + vec2( 1., 0. ) ), f.x ), mix( dice( i + vec2( 0., 1. ) ), dice( i + 1. ), f.x ), f.y );
      }
      void main() {
        vec3 look = spot - cameraPosition;
        float away = length( look ), px = max( fwidth( on.x ), fwidth( on.y ) );
        float seen = mix( ( exp( -away / 75. ) + .14 * exp( -away / 260. ) ) * smoothstep( ${limit.toFixed(1)}, ${(limit * 0.6).toFixed(1)}, away ), 1., map );
        // Folds of a curtain that rise slowly.
        float fold = soft( vec2( on.x * .22, on.y * .1 - clock * .22 ) );
        ${phone ? "" : "fold = fold * .68 + .32 * soft( vec2( on.x * .9 + 7., on.y * .24 - clock * .55 ) );"}
        float light;
        if ( lies > .5 ) {
          float off = abs( side );
          // On the ground its light fades to nothing. On the map the same strip is a thin line.
          float pool = exp( -off * 4.2 ) * ( 1. - off ) * ( .8 + .5 * fold );
          float px_ = off * ${line.toFixed(1)};
          float thin = 1.9 * exp( -px_ * px_ * .55 ) + .42 * exp( -px_ * .5 ) * ( 1. - off );
          light = mix( pool, thin, map );
        } else {
          float up = on.y / high, left = 1. - up;
          light = .85 * exp( -on.y * .95 ) + left * left * ( .1 + .5 * fold * fold );
          // Close by one sees what it is woven of: threads of light, and sparks that climb along some.
          float fine = smoothstep( .16, .02, px );
          if ( fine > 0. ) {
            float at = on.x * 1.7, own = dice( vec2( floor( at ), 5. ) ), other = fract( own * 71.3 );
            float beside = abs( fract( at ) - .2 - .6 * other ) / 1.7;
            float thread = smoothstep( .01 + px * 1.2, 0., beside ) * own * own;
            float climb = on.y * .4 - clock * ( .4 + .6 * other );
            float spark = step( .7, dice( vec2( floor( at ), floor( climb ) ) ) ) * smoothstep( .1, .9, fract( climb ) ) * smoothstep( 1., .94, fract( climb ) );
            light += fine * left * thread * ( .1 + .75 * fold * fold + 1.3 * spark );
          }
          // Edge on, one looks through more of it.
          float across = abs( dot( normalize( look.xz ), facing ) );
          light *= 1. + .55 * smoothstep( .5, .05, across );
          light *= mix( 1., .55, map );
        }
        light *= seen;
        // A ring runs out from where someone went through.
        if ( hit.w < 1.8 ) {
          float far = distance( spot, hit.xyz ), front = hit.w * 17.;
          float ring = exp( -pow( abs( far - front ) / ( .5 + hit.w * 1.6 ), 2. ) ) + .55 * exp( -far * .45 - hit.w * 3. );
          light += ring * exp( -hit.w * 2. ) * ( 1. - smoothstep( 1.2, 1.8, hit.w ) ) * ( lies > .5 ? 1. - abs( side ) : 1. - on.y / high ) * .95;
        }
        // No hard cut where the car goes through.
        light *= .3 + .7 * smoothstep( .7, 2.9, distance( spot, guest ) );
        // It opens before the lens instead of filling the picture.
        light *= smoothstep( .4, 4.5, away );
        if ( light < .003 ) discard;
        vec3 blue = mix( vec3( .015, .2, 1. ), vec3( .3, .72, 1. ), smoothstep( .25, 1.5, light ) );
        gl_FragColor = vec4( blue * light * 1.25, .72 * ( 1. - exp( -light * 1.5 ) ) );
      }`,
  });
  material.forceSinglePass = true;
  const mesh = new T.Mesh(shape, material);
  mesh.visible = false;
  mesh.name = "zone wall";
  mesh.frustumCulled = false;
  // After the paint on the road, before the glass and the smoke in front of it.
  mesh.renderOrder = 4.5;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pulsing = () => uniforms.hit.value.w < 1.8;
  let touched = 0;
  return Object.assign(mesh, {
    /** Shows it as seen from here: in the street, or on the map from so many metres. */
    view(camera: T.PerspectiveCamera, street: boolean, range: number, rows: number, away: number) {
      const far = street ? 0 : T.MathUtils.smoothstep(range, 25, 200);
      mesh.visible = !street || Math.abs(away) < limit + 12;
      uniforms.map.value = far;
      uniforms.high.value = T.MathUtils.lerp(tall, T.MathUtils.clamp(range * 0.018, 6, 48), far);
      uniforms.pixel.value = (2 * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) / rows;
      // From high up the roofs beside it would cut into the line.
      material.depthTest = street || range < 900;
    },
    /**
     * Lets the light rise along with a picture that moves, and for a while after for someone who
     * stands so many metres from the outline. Says whether it goes on by itself.
     */
    flow(dt: number, time: number, moved: boolean, away = Infinity) {
      if (moved) touched = time;
      const alone =
        mesh.visible && (pulsing() || (!still && Math.abs(away) < 90 && time - touched < lull));
      if (moved || alone) {
        if (!still) uniforms.clock.value = (uniforms.clock.value + dt) % 4096;
        uniforms.hit.value.w += dt;
      }
      return alone;
    },
    /** Where someone is, for whom the light parts. */
    part(x: number, y: number, z: number) {
      uniforms.guest.value.set(x, y, z);
    },
    /** Someone goes through here. */
    pulse(x: number, y: number, z: number) {
      uniforms.hit.value.set(x, y, z, 0);
    },
  });
}
type ZoneWall = ReturnType<typeof zoneWall>;

/** The same outer edge for the street, the overhead camera and the player's map. */
export function boundary(zones: ZoneOutline[], phone: boolean) {
  const area = coverage(zones);
  const crossing = border(area);
  const walls = new Map<ZoneOutline, ZoneWall>();
  let line: Path2D | undefined;
  return {
    *build(zone: ZoneOutline, ground: (x: number, z: number) => number, world: T.Scene) {
      const pieces = yield* wallPieces(zone, ground, undefined, area.exposed(zone));
      const wall = zoneWall(pieces, phone);
      const previous = walls.get(zone);
      if (previous) {
        world.remove(previous);
        previous.geometry.dispose();
        previous.material.dispose();
      }
      walls.set(zone, wall);
      world.add(wall);
      line = undefined;
    },
    follow(at: { x: number; z: number } | undefined, ground: (x: number, z: number) => number) {
      const crossed = crossing.follow(at?.x, at?.z);
      if (!at || Math.abs(crossing.away ?? Infinity) > limit + 12) return;
      const y = ground(at.x, at.z);
      for (const wall of walls.values()) {
        wall.part(at.x, y + 0.7, at.z);
        if (crossed) wall.pulse(at.x, y + 1, at.z);
      }
      return crossed;
    },
    view(camera: T.PerspectiveCamera, street: boolean, range: number, rows: number, dt: number, time: number, moved: boolean) {
      let shining = false;
      for (const wall of walls.values()) {
        wall.view(camera, street, range, rows, crossing.away ?? Infinity);
        if (wall.flow(dt, time, moved, crossing.away)) shining = true;
      }
      return shining;
    },
    trace() {
      if (walls.size !== zones.length) return;
      if (line) return line;
      line = new Path2D();
      for (const wall of walls.values()) {
        const { ends } = wall.geometry.attributes;
        for (let i = 0; i < ends.count; i++) {
          if (!i || ends.getX(i) !== ends.getZ(i - 1) || ends.getY(i) !== ends.getW(i - 1))
            line.moveTo(ends.getX(i), ends.getY(i));
          line.lineTo(ends.getZ(i), ends.getW(i));
        }
      }
      return line;
    },
    walls,
  };
}
