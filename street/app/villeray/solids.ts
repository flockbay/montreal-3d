import * as T from "three";

type P3 = [number, number, number];
const up = new T.Vector3(0, 1, 0);
const templates = {
  box: () => new T.BoxGeometry(),
  tube: () => new T.CylinderGeometry(1, 1, 1, 7, 1, true),
  drum: () => new T.CylinderGeometry(1, 1, 1, 16),
  ball: () => new T.IcosahedronGeometry(1, 1),
};
type Template = { position: Float32Array; normal: Float32Array };
const cut = new Map<string, Template>();
function template(name: keyof typeof templates) {
  let found = cut.get(name);
  if (!found) {
    const shape = templates[name](),
      g = shape.index ? shape.toNonIndexed() : shape;
    found = {
      position: g.attributes.position.array as Float32Array,
      normal: g.attributes.normal.array as Float32Array,
    };
    cut.set(name, found);
  }
  return found;
}

/** Collects coloured boxes, tubes and sheets into one geometry. */
export class Solids {
  position: number[] = [];
  normal: number[] = [];
  color: number[] = [];
  /** Where the following shapes stand. */
  place = new T.Matrix4();

  private add(name: keyof typeof templates, local: T.Matrix4, color: string) {
    const { position, normal } = template(name);
    const matrix = this.place.clone().multiply(local),
      turn = new T.Matrix3().getNormalMatrix(matrix);
    const p = new T.Vector3(),
      c = new T.Color(color);
    for (let i = 0; i < position.length; i += 3) {
      p.fromArray(position, i).applyMatrix4(matrix);
      this.position.push(p.x, p.y, p.z);
      p.fromArray(normal, i).applyMatrix3(turn).normalize();
      this.normal.push(p.x, p.y, p.z);
      this.color.push(c.r, c.g, c.b);
    }
  }
  /** A box around its centre, tilted around its own x and z. */
  box([x, y, z]: P3, size: P3, color: string, tilt = 0, roll = 0, turn = 0) {
    this.add(
      "box",
      new T.Matrix4().compose(
        new T.Vector3(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(tilt, turn, roll, "YXZ")),
        new T.Vector3(...size),
      ),
      color,
    );
  }
  tube(points: P3[], r: number, color: string) {
    for (let i = 1; i < points.length; i++) {
      const a = new T.Vector3(...points[i - 1]),
        b = new T.Vector3(...points[i]),
        d = b.clone().sub(a);
      const length = d.length();
      this.add(
        "tube",
        new T.Matrix4().compose(
          a.add(b).multiplyScalar(0.5),
          new T.Quaternion().setFromUnitVectors(up, d.normalize()),
          // Joints overlap a little, so that a bend stays closed.
          new T.Vector3(r, length + (points.length > 2 ? r * 0.7 : 0), r),
        ),
        color,
      );
    }
  }
  drum([x, y, z]: P3, r: number, h: number, color: string) {
    this.add(
      "drum",
      new T.Matrix4().compose(
        new T.Vector3(x, y + h / 2, z),
        new T.Quaternion(),
        new T.Vector3(r, h, r),
      ),
      color,
    );
  }
  ball(at: P3, size: P3, color: string) {
    this.add(
      "ball",
      new T.Matrix4().compose(
        new T.Vector3(...at),
        new T.Quaternion(),
        new T.Vector3(...size),
      ),
      color,
    );
  }
  /** A strip through rows of points, seen from both sides. */
  skin(rows: P3[][], color: string) {
    const c = new T.Color(color);
    const at = (p: P3) => new T.Vector3(...p).applyMatrix4(this.place);
    for (let i = 1; i < rows.length; i++)
      for (let j = 1; j < rows[i].length; j++) {
        const a = at(rows[i - 1][j - 1]),
          b = at(rows[i - 1][j]),
          d = at(rows[i][j]),
          e = at(rows[i][j - 1]);
        const n = b.clone().sub(e).cross(d.clone().sub(a)).normalize();
        if (n.y < 0) n.negate();
        // Where a strip ends in a point, one of the two triangles has no size.
        const corners = [
          ...(a.equals(b) ? [] : [a, b, d]),
          ...(d.equals(e) ? [] : [a, d, e]),
        ];
        for (const p of corners) {
          this.position.push(p.x, p.y, p.z);
          this.normal.push(n.x, n.y, n.z);
          this.color.push(c.r, c.g, c.b);
        }
      }
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normal, 3));
    g.setAttribute(
      "color",
      new T.Uint8BufferAttribute(
        this.color.map((v) => Math.round(255 * Math.min(1, v))),
        3,
        true,
      ),
    );
    return g;
  }
}

/** Painted steel, timber and plastic that take snow on whatever faces the sky. */
export function solidMaterial(snow: { value: number }) {
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    // Faces turned away from the sun cast the shadow, so that lit ones do not
    // shade themselves.
    shadowSide: T.BackSide,
    // The ground of a park leans towards the camera; low things must not sink in it.
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  material.customProgramCacheKey = () => "solids";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.snow = snow;
    shader.vertexShader =
      "varying float skyward;\n" +
      shader.vertexShader.replace(
        "#include <beginnormal_vertex>",
        "#include <beginnormal_vertex>\nskyward=objectNormal.y;",
      );
    shader.fragmentShader =
      "uniform float snow;varying float skyward;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.81,.88),snow*smoothstep(.6,.85,skyward));",
      );
  };
  return material;
}
