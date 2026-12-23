import * as T from "three";

/** A thing on the ground: x, y, z, heading, half length, half width, slope ahead and aside, strength, reach. */
export type Contact = number[];
export const contactFields = 10;

/** The dark that gathers where things meet the ground, too fine for the sun's shadow. */
export function contactShadows(limit: number) {
  const geometry = new T.InstancedBufferGeometry();
  geometry.setAttribute(
    "position",
    new T.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4),
    size = new T.InstancedBufferAttribute(new Float32Array(limit * 4), 4),
    depth = new T.InstancedBufferAttribute(new Float32Array(limit * 2), 2);
  geometry.setAttribute("place", place);
  geometry.setAttribute("size", size);
  geometry.setAttribute("depth", depth);
  geometry.instanceCount = 0;
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -12,
      vertexShader: `
        attribute vec4 place,size; attribute vec2 depth;
        varying vec2 at; varying vec2 halves; varying vec2 dark;
        void main(){
          halves=size.xy; dark=depth;
          at=position.xz*(size.xy+depth.y);
          float c=cos(place.w),s=sin(place.w);
          vec3 p=vec3(at.x*c+at.y*s,at.x*size.z+at.y*size.w+.016,at.y*c-at.x*s);
          gl_Position=projectionMatrix*viewMatrix*vec4(p+place.xyz,1.);
        }`,
      fragmentShader: `
        varying vec2 at; varying vec2 halves; varying vec2 dark;
        void main(){
          float corner=min(halves.x,halves.y)*.55;
          vec2 q=abs(at)-halves+corner;
          float d=length(max(q,0.))+min(max(q.x,q.y),0.)-corner;
          float a=dark.x*pow(1.-smoothstep(-dark.y*.8,dark.y,d),1.35);
          if(a<.004) discard;
          gl_FragColor=vec4(vec3(.004,.0042,.005),a);
        }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.name = "contact shadows";
  return Object.assign(mesh, {
    set(rows: Contact[]) {
      const count = Math.min(limit, rows.length);
      for (let i = 0; i < count; i++) {
        const [x, y, z, h, long, wide, ahead, aside, strength, reach] = rows[i];
        place.setXYZW(i, x, y, z, h);
        size.setXYZW(i, long, wide, ahead, aside);
        depth.setXY(i, strength, reach);
      }
      for (const a of [place, size, depth]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, count * a.itemSize);
        a.needsUpdate = true;
      }
      geometry.instanceCount = count;
      mesh.visible = count > 0;
    },
  });
}
