import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { pavingScans, streetSurface } from "./paving";
import data from "./route-data.json";

const { clamp } = T.MathUtils;
const files: Record<string, string> = data.files;
const zone = (x: number) => clamp(Math.floor((x - 9) / 38), 0, 5);

export function start(
  canvas: HTMLCanvasElement,
  initial: number,
  reverse: boolean,
  message: (s: string) => void,
  position: (n: number) => void,
  playState: (b: boolean) => void,
) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.08, 280);
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(
    Math.min(devicePixelRatio, innerWidth < 720 ? 1.55 : 1.6),
  );
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const sun = new T.DirectionalLight(),
    ambient = new T.HemisphereLight(0xe3eaff, 0xecdacb, 1.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -28,
    right: 28,
    bottom: -21,
    top: 21,
    near: 2,
    far: 125,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00012;
  sun.shadow.normalBias = 0.015;
  const direction = new T.Vector3();
  const fog = new T.Fog(0xdde6ef, 29, 106);
  scene.fog = fog;
  const sky = new T.Mesh(
    new T.SphereGeometry(190, 42, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: {
        horizon: { value: fog.color },
        zenith: { value: new T.Color(0x6699cf) },
        solar: { value: direction },
      },
      vertexShader:
        "varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec3 ray;uniform vec3 horizon,zenith,solar;
  void main(){vec3 v=normalize(ray);float c=max(dot(v,solar),0.);
  vec3 tint=mix(horizon,zenith,pow(max(v.y,0.),.46));
  gl_FragColor=vec4(tint+vec3(1.,.84,.64)*(.33*pow(c,24.)+2.*pow(c,500.)),1.);
  #include <colorspace_fragment>
  }`,
    }),
  );
  scene.add(sky, sun, sun.target, ambient);
  let x = initial,
    even = reverse,
    flight = false,
    showCars = false,
    playing = false,
    yaw = 0,
    pitch = 0,
    depth = 0,
    zoom = 1;
  let dirty = true,
    shadow = -100,
    frame = 0,
    previous = 0,
    closed = false,
    started = false;
  const scans = pavingScans(() => {
    dirty = true;
  });
  const cars: T.Object3D[] = [];
  const loaded = new Map<string, T.Object3D>(),
    pending = new Set<string>(),
    failed = new Set<string>();
  const events = new AbortController(),
    { signal } = events;
  function light(i: number) {
    const [east, north, up] = Object.values(data.hours)[i];
    const day = T.MathUtils.smoothstep(up, 0.02, 0.55);
    direction.set(east, up, -north).normalize();
    sun.intensity = 1.2 + 2.8 * Math.sqrt(day);
    sun.color.set(0xff9b52).lerp(new T.Color(0xfff1dc), day);
    ambient.intensity = 0.95 + 0.68 * day;
    fog.color.set(0xffbc8a).lerp(new T.Color(0xf2f6fc), day);
    sky.material.uniforms.zenith.value
      .set(0x4d68a0)
      .lerp(new T.Color(0x5a99df), day);
    shadow = -100;
    dirty = true;
  }
  function preset() {
    yaw = (even ? Math.PI : 0) + (x > 216 ? -0.5 : 0.5) * (even ? -1 : 1);
    pitch = flight ? -0.57 : 0.184;
    depth = (flight ? 15 : 1.72) * (even ? -1 : 1);
    zoom = 1;
    dirty = true;
  }
  function play(state: boolean) {
    playing = state;
    if (state && x >= 236.9) {
      x = 10;
      position(x);
    }
    playState(state);
  }
  function move(value: number) {
    play(false);
    x = value;
    position(x);
    dirty = true;
  }
  function update() {
    if (closed) return;
    const i = zone(x),
      face = even ? "even" : "odd",
      other = even ? "odd" : "even";
    const now = ["road", face + i];
    if (now.some((k) => failed.has(k)))
      message("A street section didn’t load. Please reload.");
    else if (!now.every((k) => loaded.has(k))) message("Loading street walk…");
    else {
      message("");
      started = true;
    }
    const nearby = [i + 1, i - 1].filter((k) => k >= 0 && k < 6);
    const wanted = [...now];
    if (started)
      wanted.push(
        other + i,
        ...nearby.map((k) => face + k),
        "garden",
        ...nearby.map((k) => other + k),
      );
    if (flight) for (let n = 0; n < 6; n++) wanted.push(face + n, other + n);
    for (const [key, object] of loaded) {
      object.visible =
        !/\d$/.test(key) || flight || Math.abs(Number(key.at(-1)) - i) < 2;
    }
    for (const key of wanted) {
      if (pending.size >= 2) break;
      if (!loaded.has(key) && !failed.has(key) && !pending.has(key))
        void fetchPart(key);
    }
  }
  async function fetchPart(key: string) {
    pending.add(key);
    try {
      const response = await fetch("/blocks/" + files[key], { signal });
      if (!response.ok || !response.body) throw Error(response.statusText);
      const raw = await new Response(
        response.body.pipeThrough(new DecompressionStream("gzip")),
      ).arrayBuffer();
      const part = (await loader.parseAsync(raw, "")).scene;
      if (closed) return;
      part.traverse((o) => {
        if (/^Car_?\d+/.test(o.name)) {
          cars.push(o);
          o.visible = showCars;
        }
        if (!(o instanceof T.Mesh)) return;
        o.receiveShadow = true;
        o.castShadow = true;
        const m = o.material;
        if (m.map) m.map.anisotropy = 4;
        if (key.startsWith("even")) m.side = T.FrontSide;
        if (m.map && /^(masonry|brick|asphalt|stone|concrete)/.test(m.name)) {
          m.bumpMap = m.map;
          m.bumpScale = 0.048;
        }
        if (key === "road") streetSurface(m, scans);
      });
      loaded.set(key, part);
      scene.add(part);
      dirty = true;
      shadow = -100;
    } catch (e) {
      if (!closed) {
        failed.add(key);
        console.error(e);
      }
    } finally {
      pending.delete(key);
      update();
    }
  }
  function draw() {
    const i = clamp(Math.floor((x - 10) / 3), 0, data.grade.length - 2);
    const ground = T.MathUtils.lerp(
      data.grade[i][1],
      data.grade[i + 1][1],
      (x - data.grade[i][0]) / 3,
    );
    camera.position.set(x, ground + (flight ? 20 : 1.86), depth);
    camera.rotation.set(pitch, -yaw, 0, "YXZ");
    camera.fov = clamp(
      (flight ? 48 : 55) / zoom + Math.max(0, 1.32 - camera.aspect) * 32,
      26,
      96,
    );
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
    if (Math.abs(x - shadow) > 6) {
      shadow = x;
      sun.target.position.set(x + 4, 2, 0);
      sun.position.copy(sun.target.position).addScaledVector(direction, 65);
      renderer.shadowMap.needsUpdate = true;
    }
    renderer.render(scene, camera);
    dirty = false;
  }
  const keys = new Set<string>();
  function tick(t: number) {
    const dt = Math.min(0.06, (t - previous) * 0.001);
    previous = t;
    const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
    const forward = held("ArrowUp", "KeyW") - held("ArrowDown", "KeyS");
    const across = held("ArrowRight", "KeyD") - held("ArrowLeft", "KeyA");
    if ((playing || forward || across) && started) {
      const step = dt * (flight ? 9 : 2.5);
      x = clamp(
        x +
          step *
            (playing ? 1 : across * Math.cos(yaw) + forward * Math.sin(yaw)),
        10,
        237,
      );
      const limit = flight ? 34 : 6.8;
      depth = clamp(
        depth + step * (across * Math.sin(yaw) - forward * Math.cos(yaw)),
        -limit,
        limit,
      );
      position(x);
      dirty = true;
      if (playing && x >= 237) play(false);
    }
    if (dirty) {
      update();
      draw();
    }
    frame = requestAnimationFrame(tick);
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    renderer.setSize(innerWidth, innerHeight, false);
    dirty = true;
  }
  window.addEventListener("resize", resize, { signal });
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey
      )
        return;
      if (/^(Arrow(Left|Right|Down|Up)|Key[ASDW])$/.test(e.code)) {
        e.preventDefault();
        play(false);
        keys.add(e.code);
      }
    },
    { signal },
  );
  window.addEventListener("keyup", (e) => keys.delete(e.code), { signal });
  window.addEventListener("blur", () => keys.clear(), { signal });
  const pointers = new Map<number, PointerEvent>();
  function span() {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, e);
    },
    { signal },
  );
  canvas.addEventListener(
    "lostpointercapture",
    (e) => pointers.delete(e.pointerId),
    { signal },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const gap = pointers.size === 2 ? span() : 0;
      pointers.set(e.pointerId, e);
      if (gap > 0) zoom = clamp((zoom * span()) / gap, 0.65, 3.2);
      else {
        yaw -= ((e.clientX - prev.clientX) * 0.0048) / zoom;
        pitch = clamp(
          pitch + ((e.clientY - prev.clientY) * 0.0048) / zoom,
          -1.52,
          1.4,
        );
      }
      dirty = true;
    },
    { signal },
  );
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom = clamp(zoom * Math.exp(-e.deltaY * 0.0012), 0.65, 3);
      dirty = true;
    },
    { signal, passive: false },
  );
  canvas.addEventListener("dblclick", preset, { signal });
  resize();
  preset();
  light(Object.keys(data.hours).indexOf("14:00"));
  update();
  frame = requestAnimationFrame(tick);
  return {
    play,
    move,
    light,
    turn() {
      even = !even;
      preset();
    },
    aerial(value: boolean) {
      flight = value;
      preset();
    },
    traffic(value: boolean) {
      showCars = value;
      cars.forEach((o) => (o.visible = value));
      dirty = true;
      shadow = -100;
    },
    dispose() {
      closed = true;
      events.abort();
      cancelAnimationFrame(frame);
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.map?.dispose();
          o.material.dispose();
        }
      });
      for (const scan of Object.values(scans)) scan.value.dispose();
      renderer.dispose();
    },
  };
}
export type Walk = ReturnType<typeof start>;
