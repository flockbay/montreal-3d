import * as T from "three";

/** Draws the clear glass of a model by itself: one sees through it, and it casts no shadow. */
export function clearPanes(mesh: T.Mesh, material: T.Material) {
  const whole = mesh.geometry,
    from = whole.userData.clear as number | undefined;
  if (from === undefined) return;
  const glass = new T.BufferGeometry(),
    count = (whole.index ?? whole.attributes.position).count;
  glass.setIndex(whole.index);
  for (const name of ["position", "normal"]) glass.setAttribute(name, whole.attributes[name]);
  glass.boundingSphere = whole.boundingSphere;
  glass.setDrawRange(from, count - from);
  whole.setDrawRange(0, from);
  whole.addEventListener("dispose", () => glass.dispose());
  const panes = new T.Mesh(glass, material);
  panes.receiveShadow = true;
  mesh.add(panes);
}

/** Pale green glass, under snow in winter. */
export function paneGlass(snow: { value: number }) {
  const material = new T.MeshStandardMaterial({
    color: "#cddfd7",
    roughness: 0.2,
    transparent: true,
    opacity: 0.4,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  const [clean, white] = [material.color.clone(), new T.Color("#dfe6ec")];
  material.onBeforeRender = () => {
    material.opacity = 0.4 + 0.5 * snow.value;
    material.color.lerpColors(clean, white, snow.value);
  };
  return material;
}
