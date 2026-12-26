import * as T from "three";
import { coverage } from "./roofSurface.ts";
import { relief } from "./relief.ts";
import { evenLight, joints } from "./surfaces.ts";
import { metres, surfaces } from "./tiles.ts";
import type { Point } from "./geo";
import { sides } from "./pieces.ts";
import { Corners } from "./roofs.ts";

// How each opening is divided. The shader draws them in this order.
export const openings = [
  "sash",
  "slider",
  "fixed",
  "pair",
  "door",
  "patio",
  "garage",
  "steel",
  "grid",
  "shop",
  "louvre",
  // A strip of another material across the wall: a base, a floor line, a coping.
  "band",
] as const;
export type Opening = (typeof openings)[number];
const frames = [
  "#d6d5cf",
  "#cfc7b6",
  "#5a4a40",
  "#33312f",
  "#8b8f90",
  "#7c5742",
  "#6f7f79",
  "#5b2a25",
  "#2f4a45",
  "#a7a294",
];
const nearest = new Map<string, number>();
/** The frame colour closest to the given one. */
export function frameOf(color: string) {
  let known = nearest.get(color);
  if (known === undefined) nearest.set(color, (known = closest(color)));
  return known;
}
function closest(color: string) {
  const c = new T.Color(color);
  let best = 0,
    least = Infinity;
  frames.forEach((f, i) => {
    const d = new T.Color(f);
    const away = Math.hypot(
      Math.sqrt(c.r) - Math.sqrt(d.r),
      Math.sqrt(c.g) - Math.sqrt(d.g),
      Math.sqrt(c.b) - Math.sqrt(d.b),
    );
    if (away < least) [least, best] = [away, i];
  });
  return best;
}
export const surfaceOf = (name: string) => surfaces.indexOf(name);

// Metres of wall drawn with an opening: room for its lintel and sill.
const margin = [0.13, 0.17, 0.13, 0.26];

const channel = (c: number) =>
  Math.round(Math.sqrt(T.MathUtils.clamp(c, 0, 1)) * 255);

// How far a wall that stands on the ground reaches into it, and what its lower corners say of that.
export const sunk = 0.55;
const grounded = 32;

/** Plain stretches of wall, each with its colour and the tile that covers it. */
export class Walls {
  corners = new Corners();
  count = 0;
  add(
    a: Point,
    d: Point,
    foot: number,
    y1: number,
    y2: number,
    out: Point,
    color: T.Color,
    surface: number,
    /** Whether its foot lies `sunk` metres under the ground. */
    stands = false,
  ) {
    const r = channel(color.r),
      g = channel(color.g),
      b = channel(color.b);
    const x = Math.round(out[0] * 127),
      z = Math.round(out[1] * 127);
    const low = surface + (stands ? grounded : 0);
    const corners: [number, number, number, number][] = [
      [a[0], foot, a[1], low],
      [d[0], foot, d[1], low],
      [d[0], y2, d[1], surface],
      [a[0], y1, a[1], surface],
    ];
    if ((d[1] - a[1]) * out[0] - (d[0] - a[0]) * out[1] > 0) corners.reverse();
    for (const p of corners)
      this.corners.add(p[0], p[1], p[2], x, 0, z, r, g, b, p[3]);
    this.count++;
  }
  meshes(material: T.Material) {
    const g = this.corners.shape();
    g.setIndex(quads(this.count));
    return sides(g, material, 600);
  }
}
function quads(count: number) {
  const index = new Uint32Array(count * 6);
  for (let i = 0, k = 0, v = 0; i < count; i++, v += 4) {
    index[k++] = v;
    index[k++] = v + 1;
    index[k++] = v + 2;
    index[k++] = v;
    index[k++] = v + 2;
    index[k++] = v + 3;
  }
  return new T.BufferAttribute(index, 1);
}

/** Openings on walls: one rectangle each, with the wall around it. */
export class Panels {
  corners = new Corners();
  places: number[] = [];
  sizes: number[] = [];
  looks: number[] = [];
  count = 0;
  /** By the way they face: how far along that way each lies, and what it covers. */
  private laid = new Map<string, number[]>();
  /**
   * How far a rectangle comes out to lie before all it overlaps: the wall drawn around an opening
   * reaches over the next one, and two in one plane flicker.
   */
  private clear(out: Point, at: number, middle: number, [left, low, right, high]: number[]) {
    const key = out.map((n) => Math.round(n * 100)).join();
    let laid = this.laid.get(key);
    if (!laid) this.laid.set(key, (laid = []));
    let lift = 0;
    for (let i = 0; i < laid.length; i += 5)
      if (
        Math.abs(at + lift - laid[i]) < 0.0011 &&
        middle + left < laid[i + 3] &&
        middle + right > laid[i + 1] &&
        low < laid[i + 4] &&
        high > laid[i + 2]
      ) {
        lift = laid[i] + 0.0012 - at;
        i = -5;
      }
    laid.push(at + lift, middle + left, low, middle + right, high);
    return lift;
  }
  /**
   * `foot` is the middle of the lower edge of the opening on the wall, `out` the way the wall faces.
   * `style` picks the stone around the opening and `behind` what hangs inside.
   * `leaf` is the colour of a door, where it is known.
   */
  add(
    foot: [x: number, y: number, z: number],
    out: Point,
    w: number,
    h: number,
    kind: Opening,
    wall: T.Color,
    {
      surface = 1,
      frame = 0,
      leaf = 255,
      style = 0,
      behind = 0,
      lift = 0.02,
    } = {},
  ) {
    const band = kind === "band";
    const [l, b, r, t] = band ? [0, 0, 0, 0] : margin;
    const code = openings.indexOf(kind);
    const across: Point = [out[1], -out[0]];
    const [x, y, z] = foot;
    lift += this.clear(out, x * out[0] + z * out[1] + lift, x * across[0] + z * across[1], [-w / 2 - l, y - b, w / 2 + r, y + h + t]);
    const [red, green, blue] = [
      channel(wall.r),
      channel(wall.g),
      channel(wall.b),
    ];
    for (const [u, v] of [
      [-w / 2 - l, -b],
      [w / 2 + r, -b],
      [w / 2 + r, h + t],
      [-w / 2 - l, h + t],
    ]) {
      this.corners.add(
        x + across[0] * u + out[0] * lift,
        y + v,
        z + across[1] * u + out[1] * lift,
        Math.round(out[0] * 127),
        0,
        Math.round(out[1] * 127),
        red,
        green,
        blue,
        leaf,
      );
      this.places.push(Math.round((u + w / 2) * 100), Math.round(v * 100));
      this.sizes.push(Math.round(w * 100), Math.round(h * 100));
      this.looks.push(code, surface, frame, style * 8 + behind);
    }
    this.count++;
  }
  meshes(material: T.Material) {
    const g = this.corners.shape();
    g.setAttribute("place", new T.BufferAttribute(new Int16Array(this.places), 2));
    g.setAttribute("size", new T.BufferAttribute(new Int16Array(this.sizes), 2));
    g.setAttribute("look", new T.BufferAttribute(new Uint8Array(this.looks), 4));
    g.setIndex(quads(this.count));
    return sides(g, material, 600);
  }
}

// The colour of a wall of the given material at a place in the world.
const wallwork =
  `
uniform mediump sampler2DArray tiles;
uniform sampler2D noise;
varying vec3 wallPlace;
varying vec3 wallFacing;
` +
  relief +
  joints +
  `
vec3 wallColor(vec3 tint, float tile, vec3 place, vec2 facing) {
  vec2 spot=vec2(dot(place.xz,vec2(-facing.y,facing.x)),-place.y);
  vec3 c=tint*wallAt(spot/${metres},tile);
  if (tile<3.5) c=withJoints(c);
  vec4 patch_=texture2D(noise,spot/5.3+.61);
  return c*(1.+(patch_.b-.5)*.22);
}
`;
const wallNormal = (share: string) => `#include <normal_fragment_maps>
slope*=${share};
{
  vec2 facing=normalize(wallFacing.xz+vec2(1e-5));
  normal=reliefOn(normal,(viewMatrix*vec4(-facing.y,0.,facing.x,0.)).xyz,-viewMatrix[1].xyz);
}`;
const place = `#include <uv_vertex>
wallPlace=position;
wallFacing=normal;`;

/**
 * Plain walls. The fourth number of their colour names the tile that covers them, and the corners
 * that stand on the ground.
 */
export function plainWalls(
  tiles: T.DataArrayTexture | undefined,
  noise: T.Texture,
) {
  const material = new T.MeshLambertMaterial({ side: T.DoubleSide });
  if (!tiles) return material;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tiles = { value: tiles };
    shader.uniforms.noise = { value: noise };
    shader.vertexShader =
      "attribute vec4 tone;\nvarying vec3 wallPlace;\nvarying vec3 wallFacing;\nvarying vec2 footing;\nflat varying float tile;\nflat varying vec3 tint;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        place + `
          tile=floor(tone.a*255.+.5);
          float stands=step(${grounded}.,tile);
          tile-=stands*${grounded}.;
          footing=vec2(stands,stands*position.y);
          tint=tone.rgb*tone.rgb;`,
      );
    shader.fragmentShader =
      "precision mediump sampler2DArray;\nvarying vec2 footing;\nflat varying float tile;\nflat varying vec3 tint;\n" +
      wallwork +
      shader.fragmentShader
        .replace("#include <aomap_fragment>", evenLight)
        .replace(
          "#include <color_fragment>",
          `diffuseColor.rgb=wallColor(tint,tile,wallPlace,normalize(wallFacing.xz+vec2(1e-5)));
          if (footing.x>0.) diffuseColor.rgb=soiled(diffuseColor.rgb,splashed(wallPlace.y-footing.y/footing.x-${sunk}));`,
        )
        .replace("#include <normal_fragment_maps>", wallNormal("1."));
  };
  return material;
}

/** Windows and doors set into the wall, drawn from their size alone. */
export function openingMaterial(
  tiles: T.DataArrayTexture | undefined,
  noise: T.Texture,
  snow: { value: number },
) {
  // They lie before their own wall, but behind the windows of a front that is drawn in full: a lean
  // that grows with the slant of the wall would bring them through those.
  const material = new T.MeshLambertMaterial({ polygonOffset: true, polygonOffsetUnits: -6 });
  if (!tiles) return material;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tiles = { value: tiles };
    shader.uniforms.noise = { value: noise };
    shader.uniforms.snow = snow;
    shader.uniforms.frames = { value: frames.map((c) => new T.Color(c)) };
    shader.vertexShader =
      "attribute vec4 tone;\nattribute vec2 place;\nattribute vec2 size;\nattribute vec4 look;\nvarying vec3 wallPlace;\nvarying vec3 wallFacing;\nvarying vec2 at;\nflat varying vec2 extent;\nflat varying vec4 kinds;\nflat varying float known;\nflat varying vec3 tint;\n" +
      shader.vertexShader.replace(
        "#include <uv_vertex>",
        place +
          "\nat=place*.01;extent=size*.01;kinds=look;known=tone.a*255.;tint=tone.rgb*tone.rgb;",
      );
    shader.fragmentShader =
      `precision mediump sampler2DArray;
      uniform float snow;
      uniform vec3 frames[${frames.length}];
      varying vec2 at;
      flat varying vec2 extent;
      flat varying vec4 kinds;
      flat varying float known;
      flat varying vec3 tint;
      float glassy=0., bare=1.;
      vec3 seenIn=vec3(0.);
      ` +
      coverage +
      wallwork +
      `
      float within(vec2 p, vec2 from, vec2 to) { return covers(p.x,from.x,to.x)*covers(p.y,from.y,to.y); }
      vec3 hung(int kind, vec2 p, vec2 s, float turn) {
        // p runs from 0 to 1 across the pane, s is its size in metres.
        vec3 room=mix(vec3(.045,.042,.038),vec3(.016,.018,.022),p.y);
        float near=1.-smoothstep(.004,.03,fwidth(p.y*s.y));
        float slats=1.-near*.3*smoothstep(.55,.95,fract(p.y*s.y/.05));
        float folds=.86+.14*sin(p.x*s.x*38.+3.*sin(p.x*s.x*9.+turn));
        // Few people keep a blind or a curtain fully closed: most windows show the room behind.
        if ((kind==1 || kind==4) && turn>.22) kind=turn>.66 ? 3 : turn>.44 ? 2 : 0;
        if (kind==1) return (.62+.38*slats)*vec3(.3,.29,.265);
        if (kind==2) return mix(room,slats*vec3(.46,.45,.42),smoothstep(.0,.02,p.y-.35-.3*turn));
        if (kind==3) return mix(room,folds*vec3(.44,.41,.36),smoothstep(.0,.02,abs(p.x-.5)-.24));
        if (kind==4) return folds*folds*vec3(.27,.27,.26);
        if (kind==5) return mix(room,vec3(.4,.36,.28),smoothstep(.0,.02,p.y-.55-.3*turn));
        return room;
      }
      ` +
      shader.fragmentShader
        .replace("#include <aomap_fragment>", evenLight)
        .replace(
          "#include <color_fragment>",
          `
          int kind=int(kinds.x+.5);
          vec2 facing=normalize(wallFacing.xz);
          vec3 wall=wallColor(tint,kinds.y,wallPlace,facing);
          float code=kinds.w+.5;
          int style=int(floor(code/8.)), behind=int(mod(code,8.));
          float turn=fract(sin(dot(floor(wallPlace.xz-at.x*vec2(facing.y,-facing.x)),vec2(12.99,78.23))+wallPlace.y-at.y)*4375.85);
          vec3 result=wall;
          if (kind<11) {
            vec3 frame=frames[int(kinds.z+.5)];
            vec2 s=extent;
            vec3 across=vec3(facing.y,0.,-facing.x), front=vec3(facing.x,0.,facing.y);
            vec3 eye=normalize(wallPlace-cameraPosition);
            vec3 ray=vec3(dot(eye,across),eye.y,min(dot(eye,front),-.04));
            float deep=kind==6 || kind==9 ? .16 : .1;
            vec2 p=at-ray.xy/ray.z*deep;
            float hole=within(at,vec2(0.),s);
            // Stone or brick on edge above, a sill that throws its shadow below.
            vec3 stone=style==1 ? vec3(.44,.42,.38) : style==2 ? wall*.8 : style==3 ? vec3(.5,.49,.46) : wall*1.04;
            float head=style==0 || style==2 ? within(at,vec2(-.04,s.y),vec2(s.x+.04,s.y+.2)) : within(at,vec2(-.1,s.y),vec2(s.x+.1,s.y+.17));
            vec3 soldier=stone*(style==0 || style==2 ? 1.-.24*ruled(at.x,.075,.006) : 1.);
            result=mix(result,soldier,head);
            if (kind!=6 && kind!=4 && kind!=7) {
              vec3 sill=style==0 || style==2 ? vec3(.36,.35,.32) : stone;
              result*=1.-.42*within(at,vec2(-.05,-.17),vec2(s.x+.05,-.075));
              result=mix(result,mix(sill,vec3(.75,.79,.84),snow*.8),within(at,vec2(-.07,-.085),vec2(s.x+.07,0.)));
            }
            // How much of the pane the sun reaches past the edges of the opening.
            float lit=1.;
            #if NUM_DIR_LIGHTS > 0
              vec3 sun=transformDirectionByInverseViewMatrix(directionalLights[0].direction,viewMatrix);
              vec3 way=vec3(dot(sun,across),sun.y,dot(sun,front));
              if (way.z>.02) {
                vec2 q=p+way.xy/way.z*deep;
                vec2 soft=fwidth(at)+.012;
                lit=smoothstep(-soft.x,soft.x,q.x)*smoothstep(-soft.x,soft.x,s.x-q.x)*smoothstep(-soft.y,soft.y,s.y-q.y);
              }
            #endif
            vec2 edge=min(p,s-p);
            float back=clamp(min(edge.x,edge.y)/max(fwidth(at.x),.002)+.5,0.,1.);
            vec3 inner;
            float bar=.055, glass;
            if (kind==4 || kind==7) {
              // A door leaf, with or without a light in its upper half.
              float leaf=within(p,vec2(bar),vec2(s.x-bar,s.y-bar));
              glass=kind==4 ? within(p,vec2(.2,s.y*(behind==1 ? .16 : .5)),vec2(s.x-.2,s.y-.24)) : 0.;
              vec3 paintwork=known<254. ? frames[int(known+.5)] : tint.r>0. ? mix(frame,frames[int(mod(kinds.z+2.+floor(turn*4.),${frames.length}.))],.8) : frame;
              float panel=kind==4 && behind!=1 ? within(p,vec2(.2,.2),vec2(s.x-.2,s.y*.4)) : 0.;
              inner=mix(frame,paintwork*(1.-.16*panel),leaf);
              inner=mix(inner,vec3(.35,.33,.28),within(p,vec2(s.x-.17,.95),vec2(s.x-.11,1.1)));
            } else if (kind==6) {
              // Sections of a garage door.
              glass=(s.x<3. ? 1. : 0.)*within(p,vec2(.2,s.y*.77),vec2(s.x-.2,s.y*.9))*(1.-ruled(p.x-.2,(s.x-.4)/4.,.05));
              inner=frame*(1.-.22*ruled(p.y,s.y/4.,.012));
              inner*=1.-.1*ruled(p.x,.6,.02);
            } else if (kind==10) {
              glass=0.;
              inner=frame*(1.-.5*smoothstep(.3,.9,fract(p.y/.12))*(1.-smoothstep(.03,.1,fwidth(p.y))));
            } else {
              glass=within(p,vec2(bar),s-bar);
              if (kind==0) glass*=1.-covers(p.y,s.y*.5-.03,s.y*.5+.03);
              else if (kind==1 || kind==5) glass*=1.-covers(p.x,s.x*.5-.035,s.x*.5+.035);
              else if (kind==3) glass*=(1.-covers(p.x,s.x*.5-.03,s.x*.5+.03));
              else if (kind==8) glass*=(1.-ruled(p.x,s.x/max(1.,floor(s.x/.85+.5)),.028))*(1.-ruled(p.y,s.y/max(2.,floor(s.y/.7+.5)),.022));
              else if (kind==9) glass*=(1.-ruled(p.x,s.x/max(1.,floor(s.x/1.5+.5)),.035))*(1.-covers(p.y,s.y*.78-.04,s.y*.78+.04))*covers(p.y,.42,s.y);
              inner=frame;
              // The lower sash stands behind the upper one.
              if (kind==0) inner*=p.y<s.y*.5 ? .9 : 1.;
            }
            // Whatever hangs inside is lit through the pane; frames shade its edges.
            vec2 q=clamp(p/s,0.,1.);
            vec3 inside=hung(behind,q,s,turn);
            float rim_=.4+.6*smoothstep(0.,.14,min(min(edge.x,s.y-p.y),.2));
            if (nightNow.y>0.) {
              vec2 off=at-.5*s;
              vec4 home=windowLight(wallPlace-off.x*across-vec3(0.,off.y,0.),front);
              float cloth=smoothstep(.12,.24,inside.r);
              seenIn=rim_*(home.rgb*mix(.34+.3*q.y,.95*inside.r,cloth)+home.a*screenBlue*mix(.2,.12,cloth));
              if (kind==4 || kind==6) seenIn*=.35;
            }
            inside*=rim_;
            inner=mix(inner,inside,glass);
            inner*=mix(.34,1.,lit);
            vec3 reveal=mix(wall*.8,vec3(.4,.39,.36),step(p.y,0.));
            inner=mix(reveal,inner,back);
            result=mix(result,inner,hole);
            glassy=glass*back*hole;
            bare=(1.-hole)*(1.-head);
          }
          diffuseColor.rgb=result;`,
        )
        .replace("#include <normal_fragment_maps>", wallNormal("bare"))
        .replace(
          "#include <opaque_fragment>",
          `if (glassy>0.) {
            vec3 look=normalize(vViewPosition);
            vec3 mirrored=transformDirectionByInverseViewMatrix(reflect(-look,normal),viewMatrix);
            // Old panes each hang a little differently.
            mirrored.y+=(fract(kinds.w*.37+extent.x*7.)-.5)*.05;
            float skyline=.26+.1*sin(mirrored.x*9.+mirrored.z*7.+wallPlace.x*.05)+.035*sin(mirrored.x*41.-mirrored.z*37.);
            float open=smoothstep(skyline-.05,skyline+.06,mirrored.y);
            vec3 across=mix(vec3(.075,.085,.07),vec3(.36,.5,.64),open);
            float grazing=pow(1.-clamp(dot(look,normal),0.,1.),4.);
            outgoingLight=mix(outgoingLight,across*dayNow.rgb,(.17+.63*grazing)*glassy)+seenIn*glassy;
          }
          #include <opaque_fragment>`,
        );
  };
  return material;
}
