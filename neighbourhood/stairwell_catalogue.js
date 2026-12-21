// The registered image and model use one crop, even for oblique cameras.
function photoFrame(bounds, camera) {
  camera.updateMatrixWorld();
  const box = new T.Box3(
    new T.Vector3(...bounds.slice(0, 3)),
    new T.Vector3(...bounds.slice(3)),
  );
  const matrix = new T.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  box.applyMatrix4(matrix);
  const size = box.getSize(new T.Vector3());
  const centre = box.getCenter(new T.Vector3());
  const zoom = T.MathUtils.clamp(1.72 / Math.max(size.x, size.y), 1, 5);
  const limit = 50 * (zoom - 1);
  const pan = (n) => T.MathUtils.clamp(50 * n * zoom, -limit, limit);
  return { zoom, x: pan(-centre.x), y: pan(centre.y) };
}

// Crop the frustum itself so narrow railings still render at full resolution.
function cropCamera(camera, { x, y, zoom }) {
  const crop = new T.Matrix4()
    .makeScale(zoom, zoom, 1)
    .setPosition(x / 50, -y / 50, 0);
  camera.projectionMatrix.premultiply(crop);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

// Catalogue controls
let selectedPart;
const picker = $("#part");

function framePhoto() {
  const { x, y, zoom } = photoFrame(selectedPart.bounds, camera);
  cropCamera(camera, { x, y, zoom });
  document.body.style.setProperty(
    "--part-frame",
    `translate(${x}%, ${y}%) scale(${zoom})`,
  );
}

function orbitPart() {
  const b = selectedPart.bounds;
  const centre = vec((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2);
  const width = b[3] - b[0],
    height = b[4] - b[1],
    depth = b[5] - b[2];
  const extent = Math.max(
    height + Math.abs(Math.sin(pitch)) * depth,
    (width + Math.abs(Math.sin(yaw)) * depth) / camera.aspect,
  );
  const distance = (extent * 1.9) / zoom + depth / 2;
  camera.position
    .setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw)
    .add(centre);
  camera.lookAt(centre);
  camera.updateProjectionMatrix();
}

function showPart() {
  selectedPart = null;
  if (!document.body.classList.contains("catalogue")) return;
  selectedPart =
    house.parts.find((p) => p.name === picker.value) ?? house.parts[0];
  picker.replaceChildren(...house.parts.map((p) => new Option(p.name)));
  picker.value = selectedPart.name;
  $("#partCount").textContent =
    `Part ${picker.selectedIndex + 1} of ${house.parts.length} · Model estimates`;
  $("#partName").textContent = house.name;
  $("#partNote").textContent = selectedPart.description;
  $("#measures").replaceChildren();
  for (const [label, value] of Object.entries(selectedPart.parameters)) {
    const key = document.createElement("dt"),
      val = document.createElement("dd");
    key.textContent = label;
    val.textContent = value;
    $("#measures").append(key, val);
  }
  $("#examples").replaceChildren();
  data.forEach((row, i) => {
    if (!row.parts.some((p) => p.name === selectedPart.name)) return;
    const btn = document.createElement("button");
    btn.textContent = row.name.split(" ")[0];
    btn.setAttribute("aria-pressed", String(row === house));
    btn.onclick = () => showExample(i);
    $("#examples").append(btn);
  });
}

function showExample(index) {
  const angle = $("#angle").value;
  const pose = { orbit, yaw, pitch, zoom };
  load(index);
  if (
    house.views.some((v) => v.label === angle) &&
    $("#angle").value !== angle
  ) {
    $("#angle").value = angle;
    align();
  }
  if (pose.orbit) {
    ({ orbit, yaw, pitch, zoom } = pose);
    draw();
  }
  if (picker.getBoundingClientRect().top < 0) picker.scrollIntoView();
}

function inspectParts(active) {
  document.body.classList.toggle("catalogue", active);
  $("#parts").setAttribute("aria-pressed", String(active));
  $("#comparison").setAttribute("aria-pressed", String(!active));
  if (active) all("#tabs button")[2].click();
  align();
}

$("#parts").onclick = () => inspectParts(true);
$("#comparison").onclick = () => inspectParts(false);
picker.onchange = align;
$("#overlay").addEventListener("click", () => {
  if (selectedPart) all("#tabs button")[2].click();
});
function inspectAngle(angle, scale) {
  all("#tabs button")[2].click();
  orbit = true;
  yaw = angle;
  zoom = T.MathUtils.clamp(scale, 0.65, 3);
  draw();
}
$("#leftView").onclick = () => inspectAngle(-0.58, 1);
$("#rightView").onclick = () => inspectAngle(0.58, 1);
$("#more").onclick = () => inspectAngle(yaw, zoom * 1.25);
$("#less").onclick = () => inspectAngle(yaw, zoom / 1.25);
