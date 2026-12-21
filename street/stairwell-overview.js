const wide = $("#frontage");
const full = wide.querySelector("canvas");
const lens = new T.PerspectiveCamera(33, 1, 0.1, 120);
let azimuth = -0.23,
  elevation = 0.095,
  scale = 1,
  hold;
function wideView() {
  const width = 2000,
    height = innerWidth < 700 ? 1650 : 1024;
  full.width = width;
  full.height = height;
  lens.aspect = width / height;
  lens.updateProjectionMatrix();
  const centre = vec(0, 6.3, -0.7);
  lens.position
    .setFromSphericalCoords(
      Math.max(29, 48 / lens.aspect) / scale,
      Math.PI / 2 - elevation,
      azimuth,
    )
    .add(centre);
  lens.lookAt(centre);
  renderer.setSize(width, height, false);
  renderer.render(scenes[1], lens);
  full.getContext("2d").drawImage(renderer.domElement, 0, 0);
}
$("#showFront").onclick = () => {
  wide.showModal();
  wideView();
};
wide.onclose = () => {
  renderer.setSize(...house.crop.slice(2), false);
  draw();
};
wide.querySelector("button").onclick = () => wide.close();
wide.querySelector("[data-reset]").onclick = () => {
  azimuth = 0;
  elevation = 0.05;
  scale = 1;
  wideView();
};
function magnify(factor) {
  scale = T.MathUtils.clamp(scale * factor, 0.75, 2.2);
  wideView();
}
for (const b of wide.querySelectorAll("[data-scale]"))
  b.onclick = () => magnify(+b.dataset.scale);
full.onpointerdown = (e) => {
  hold = [e.clientX, e.clientY, azimuth, elevation];
  full.setPointerCapture(e.pointerId);
};
full.onlostpointercapture = () => (hold = null);
full.onpointermove = (e) => {
  if (!hold) return;
  azimuth = T.MathUtils.clamp(
    hold[2] + (hold[0] - e.clientX) * 0.006,
    -1.1,
    1.1,
  );
  elevation = T.MathUtils.clamp(
    hold[3] + (e.clientY - hold[1]) * 0.006,
    -0.08,
    0.82,
  );
  wideView();
};
full.onwheel = (e) => {
  e.preventDefault();
  magnify(Math.exp(-e.deltaY * 0.001));
};
