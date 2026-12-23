import * as T from "three";
import { frontHeight, height, type District } from "./geo";
import { display, frontKey, type ShopPlace, type Shop } from "./shops";

const colors = [
  ["#24463e", "#f6e6b0"],
  ["#312e2c", "#ffedd7"],
  ["#843626", "#fff9da"],
  ["#eee4cb", "#153c37"],
  ["#152f48", "#fff9e6"],
  ["#632538", "#fff1d8"],
  ["#dbc298", "#422e29"],
  ["#3f535b", "#f7f3e9"],
  ["#a4482c", "#fff4dd"],
  ["#2a302c", "#f4da90"],
  ["#f6f2e9", "#132f47"],
  ["#323438", "#efefde"],
];
function seed(text: string) {
  let n = 7;
  for (const c of text) n = (n * 37 + c.charCodeAt(0)) % 100003;
  return n;
}
function panel(s: Shop, width: number, h: number) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = Math.max(72, Math.min(768, Math.round((c.width * h) / width)));
  const ctx = c.getContext("2d")!;
  const k = seed(s.name);
  const [base, ink] = colors[k % colors.length];
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const H = c.height;
  const text = (
    line: string,
    mid: number,
    size: number,
    font: string,
    color: string,
  ) => {
    ctx.font = font.replace("SIZE", Math.round(size) + "px");
    ctx.fillStyle = color;
    ctx.fillText(line, 512, mid, 939);
  };
  if (s.plaque) {
    ctx.fillStyle = "#ece9da";
    ctx.fillRect(0, 0, 1024, H);
    const [kind, ...title] = s.name.toLocaleUpperCase("fr-CA").split(" ");
    text(kind, H * 0.24, H * 0.32, "bold SIZE Arial", "#31595d");
    text(
      title.join(" ").split("").join(" "),
      H * 0.55,
      H * 0.27,
      "bold SIZE Arial",
      "#31595d",
    );
    ctx.fillStyle = "#974137";
    ctx.fillRect(80, H * 0.75, 864, H * 0.1);
  } else if (s.style === "plaque") {
    ctx.fillStyle = "#b92432";
    ctx.fillRect(0, 0, 1024, H);
    ctx.fillStyle = "#213765";
    ctx.fillRect(0, 0, 1024, H * 0.49);
    text("POSTES CANADA", H * 0.26, H * 0.16, "bold SIZE Arial", "#fff");
    text("CANADA POST", H * 0.73, H * 0.16, "bold SIZE Arial", "#fff");
  } else if (s.style === "projecting") {
    ctx.fillStyle = "#fff5df";
    ctx.beginPath();
    ctx.roundRect(0, 0, 1024, H, 88);
    ctx.fill();
    text("Berto", H * 0.55, H * 0.75, "italic SIZE Georgia", "#852c22");
  } else if (s.style === "vertical") {
    ctx.fillStyle = "#df482f";
    ctx.fillRect(0, 0, 1024, H);
    ctx.save();
    ctx.translate(512, H / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#522518";
    ctx.scale(1, 4.9);
    ctx.font = "400 " + H * 0.125 + "px Georgia";
    ctx.fillText("La Courtepointe", 0, 0, H * 0.89);
    ctx.restore();
  } else if (s.style === "window") {
    text("HUIS CLOS", H * 0.38, H * 0.63, "bold SIZE Arial", "#fff1d3");
    text(
      "Q U A R T I E R    V I L L E R A Y",
      H * 0.82,
      H * 0.2,
      "600 SIZE Arial",
      "#fff1d3",
    );
  } else if (s.style === "raised") {
    ctx.fillStyle = "#2c2d2f";
    ctx.fillRect(0, 0, 1024, H);
    ctx.shadowColor = "#100e0c";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 5;
    ctx.font = "bold " + Math.floor(H * 0.7) + "px Arial";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#f6e1c4";
    const title = "R E S T A U R A N T    D A O U";
    ctx.strokeText(title, 512, H * 0.54, 939);
    ctx.fillStyle = "#e64535";
    ctx.fillText(title, 512, H * 0.54, 939);
  } else {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 1024, H);
    if (k % 3 === 1) {
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(10, 9, 1004, H - 18);
    }
    const serif = [0, 1].includes(k % 5);
    const title = serif ? s.name : s.name.toLocaleUpperCase("fr-CA");
    const font = serif ? "bold SIZE Georgia" : "bold SIZE Arial";
    ctx.font = font.replace("SIZE", "100px");
    const px = Math.min(
      H * 0.57,
      104000 / Math.max(1, ctx.measureText(title).width),
    );
    text(title, H * 0.535, px, font, ink);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function glazing(style: number, interior: ReturnType<typeof display>) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 384;
  const ctx = canvas.getContext("2d")!;
  const sky = ctx.createLinearGradient(0, 0, 0, 384);
  sky.addColorStop(0, ["#78929b", "#c9bfab", "#475766", "#a0b5bc"][style]);
  sky.addColorStop(0.4, ["#526369", "#756448", "#44444d", "#566664"][style]);
  sky.addColorStop(1, "#1c2322");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 384, 384);
  for (let i = 0; i < 4; i++) {
    const top = 67 + (i % 2) * 16;
    ctx.fillStyle = i % 2 ? "#26302f8c" : "#39363488";
    ctx.fillRect(i * 96, top, 96, 250);
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 2; k++) {
        ctx.fillStyle = "#1e272b80";
        ctx.fillRect(i * 96 + 12 + j * 28, top + 14 + k * 65, 16, 36);
      }
  }
  ctx.fillStyle = "#14241f66";
  ctx.fillRect(0, 225, 384, 159);
  if (interior === "blinds") {
    ctx.fillStyle = "#ccbea780";
    for (let y = 74; y < 290; y += 15) ctx.fillRect(0, y, 384, 11);
    ctx.fillStyle = "#26231e60";
    for (const x of [40, 342]) ctx.fillRect(x, 74, 3, 218);
  } else if (interior === "dining") {
    for (const x of [88, 296]) {
      ctx.fillStyle = "#171712";
      ctx.fillRect(x - 5, 262, 10, 90);
      for (const dx of [-65, 51]) {
        ctx.fillRect(x + dx, 257, 10, 99);
        ctx.fillRect(x + dx - 7, 252, 24, 26);
      }
      ctx.fillStyle = "#94674b";
      ctx.fillRect(x - 62, 257, 124, 8);
      ctx.fillStyle = "#ffce92";
      ctx.fillRect(x - 4, 239, 8, 17);
      const glow = ctx.createRadialGradient(x, 240, 1, x, 240, 38);
      glow.addColorStop(0, "#ffd791a0");
      glow.addColorStop(1, "#f6963100");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 38, 202, 76, 76);
    }
  } else if (interior === "shelves") {
    for (let l = 0; l < 3; l++) {
      const y = 262 + 44 * l;
      ctx.fillStyle = "#2c2925";
      ctx.fillRect(0, y, 384, 6);
      for (let i = 0; i < 18; i++) {
        ctx.fillStyle = ["#c19a6255", "#b75c4555", "#a2ae7655", "#e1ccaa66"][
          (l + i * 3) % 4
        ];
        ctx.fillRect(4 + i * 21, y - 24 - (i % 3) * 5, 16, 24 + (i % 3) * 5);
      }
    }
  }
  for (let i = 0; i < 3 && style !== 2; i++) {
    const glow = ctx.createRadialGradient(
      60 + i * 130,
      65,
      0,
      60 + i * 130,
      65,
      68,
    );
    glow.addColorStop(0, "#ffdd9580");
    glow.addColorStop(1, "#ffb73600");
    ctx.fillStyle = glow;
    ctx.fillRect(i * 130 - 8, 0, 136, 140);
    ctx.fillStyle = "#ffe29d";
    ctx.fillRect(i * 130 + 48, 60, 21, 5);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}

export function storefronts(
  data: District,
  places: ShopPlace[],
  x: number,
  z: number,
) {
  const group = new T.Group(),
    box = new T.BoxGeometry(),
    plane = new T.PlaneGeometry();
  const panes = new Map<string, T.MeshBasicMaterial>();
  const paints = new Map<string, T.MeshLambertMaterial>();
  function paint(color: string) {
    if (!paints.has(color))
      paints.set(color, new T.MeshLambertMaterial({ color }));
    return paints.get(color)!;
  }
  for (const place of places) {
    const { x: cx, z: cz, roof, shop: s } = place;
    if (roof.modelled || Math.hypot(cx - x, cz - z) > 94) continue;
    const dx = s.b[0] - s.a[0],
      dz = s.b[1] - s.a[1],
      w = Math.hypot(dx, dz) - 0.1;
    const base = height(data.heights, ...roof.center);
    const y = height(data.heights, cx, cz);
    const home = roof.faces.find((f) => frontKey(f.a, f.b) === s.edge);
    const front = frontHeight(roof, home),
      floors = (home?.h && home.floors) || roof.stories;
    const level = base + front / floors - y;
    const h = Math.min(Math.max(level, 2.74), 4.05, base + front - y - 0.08);
    if (h < 2.25) continue;
    const parent = new T.Group();
    parent.position.set(cx, y, cz);
    parent.rotation.y = Math.atan2(dz, -dx);
    parent.userData.place = place;
    group.add(parent);
    const shape = (
      g: T.BufferGeometry,
      m: T.Material,
      u: number,
      v: number,
      d: number,
      width: number,
      size: number,
      depth = 1,
    ) => {
      const mesh = new T.Mesh(g, m);
      mesh.position.set(u, v, d);
      mesh.scale.set(width, size, depth);
      mesh.castShadow = g === box;
      mesh.receiveShadow = true;
      parent.add(mesh);
    };
    const block = (
      u: number,
      v: number,
      d: number,
      width: number,
      size: number,
      depth: number,
      color: string,
    ) => shape(box, paint(color), u, v, d, width, size, depth);
    if (s.plaque) {
      const [u, v, width, size] = s.plaque;
      block(u, v + 0.1, 0.32, width + 0.05, size + 0.05, 0.18, "#443f3b");
      shape(
        plane,
        new T.MeshLambertMaterial({ map: panel(s, width, size) }),
        u,
        v + 0.1,
        0.415,
        width,
        size,
      );
      continue;
    }
    const k = seed(s.name);
    const style = k % 4;
    const interior = display(s.kind);
    const key = interior + style;
    if (!panes.has(key))
      panes.set(
        key,
        new T.MeshBasicMaterial({ map: glazing(style, interior) }),
      );
    const glints = panes.get(key)!;
    const vertical = s.style === "vertical",
      plaque = s.style === "plaque",
      windowSign = s.style === "window";
    const ink = plaque
      ? "#392d27"
      : windowSign
        ? "#222426"
        : ["#233e37", "#55433c", "#282928", "#c9beab", "#433534", "#263744"][
            k % 6
          ];
    const panelH = Math.min(0.81, h * 0.225);
    const cap = h - panelH;
    const doorW = Math.min(1.05, w * 0.31);
    const left = windowSign || (!plaque && k % 2 === 0);
    const door = (left ? -1 : 1) * (w / 2 - 0.24 - doorW / 2);
    const windowWidth = plaque ? w * 0.4 : w - doorW - 0.72;
    const windowMid = plaque
      ? w * 0.145
      : ((left ? 1 : -1) * (doorW + 0.12)) / 2;
    block(0, (h - 0.6) / 2, 0.15, w, h + 0.6, 0.16, plaque ? "#9e6151" : ink);
    block(0, 0.08, 0.23, w, 0.32, 0.19, "#b4aa96");
    block(door, cap / 2, 0.27, doorW, cap, 0.12, ink);
    shape(plane, glints, door, cap * 0.54, 0.34, doorW - 0.14, cap * 0.8);
    block(door, cap * 0.83, 0.37, doorW, 0.075, 0.05, ink);
    block(
      door + (left ? 0.33 : -0.33),
      1.04,
      0.4,
      0.036,
      0.53,
      0.065,
      "#e0ce9a",
    );
    const divisions = Math.max(
      1,
      Math.round(windowWidth / (1.5 + (k % 5) * 0.24)),
    );
    const span = windowWidth / divisions;
    for (let j = 0; j < divisions; j++) {
      const u = windowMid - windowWidth / 2 + (j + 0.5) * span;
      block(u, cap / 2 + 0.17, 0.27, span, cap - 0.35, 0.13, ink);
      shape(plane, glints, u, cap / 2 + 0.17, 0.345, span - 0.067, cap - 0.49);
    }
    block(windowMid, 0.32, 0.33, windowWidth + 0.05, 0.095, 0.2, "#b8afa2");
    block(windowMid, cap * 0.82, 0.36, windowWidth, 0.065, 0.055, ink);
    if (plaque) {
      block(-w * 0.38, 1.23, 0.25, 1.13, 2.46, 0.17, "#6a3f2c");
      shape(plane, glints, -w * 0.38, 1.55, 0.345, 0.88, 1.28);
    }
    if (s.style === "projecting") {
      block(0, h - 0.41, 0.68, 0.1, 0.53, 1.07, "#cac4b6");
      block(0, h - 0.41, 0.31, 0.26, 0.54, 0.14, "#dbd4c6");
      const face = new T.MeshBasicMaterial({
        map: panel(s, 0.91, 0.46),
        transparent: true,
      });
      for (const side of [-1, 1]) {
        const blade = new T.Mesh(plane, face);
        blade.position.set(side * 0.056, h - 0.41, 0.78);
        blade.rotation.y = (side * Math.PI) / 2;
        blade.scale.set(0.91, 0.46, 1);
        parent.add(blade);
      }
      continue;
    }
    if (plaque) {
      for (let i = 0; i < 4; i++)
        block(
          -w * 0.012,
          1.02 + i * 0.31,
          0.366,
          0.41,
          0.23,
          0.025,
          ["#d0b249", "#84a36b", "#fff9d6", "#b66043"][i],
        );
    }
    const width = vertical
      ? 0.51
      : plaque
        ? 0.83
        : windowSign
          ? Math.min(2.55, windowWidth * 0.8)
          : w - 0.03;
    const size = vertical
      ? Math.min(2.65, h - 0.1)
      : plaque
        ? 0.48
        : windowSign
          ? 0.54
          : panelH;
    const u = vertical
      ? -(w / 2 - 0.38)
      : plaque
        ? -w * 0.085
        : windowSign
          ? windowMid
          : 0;
    const v = plaque ? 1.89 : windowSign ? cap * 0.61 : h - size / 2;
    if (!windowSign)
      block(
        u,
        v,
        0.34,
        width + (vertical ? 0.1 : 0),
        size + (vertical ? 0.1 : 0),
        0.25,
        vertical ? "#cca47c" : plaque ? "#858078" : "#312e2a",
      );
    const mat = new T.MeshBasicMaterial({
      map: panel(s, width, size),
      transparent: windowSign,
      alphaTest: 0.03,
    });
    shape(plane, mat, u, v, windowSign ? 0.386 : 0.471, width, size);
    if (s.style === "inferred" && k % 4 === 0 && s.setback > 1) {
      block(0, cap, 0.57, w, 0.1, 1.02, colors[k % colors.length][0]);
      block(0, cap - 0.1, 1.03, w, 0.15, 0.075, colors[k % colors.length][0]);
    }
  }

  return group;
}
