if (m.volumes) {
  const stone = document.createElement("canvas");
  stone.width = stone.height = 512;
  const tile = stone.getContext("2d");
  tile.fillStyle = "#726858";
  tile.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) {
    for (let j = -1; j < 4; j++) {
      tile.fillStyle = new T.Color("#988f85")
        .multiplyScalar(0.89 + random() * 0.18)
        .getStyle();
      tile.fillRect(j * 128 + (i % 2) * 64, i * 64, 125, 61);
    }
  }
  const ashlar = new T.CanvasTexture(stone);
  ashlar.colorSpace = T.SRGBColorSpace;
  ashlar.wrapS = ashlar.wrapT = T.RepeatWrapping;
  for (const [l, r, y, top, z, kind] of m.volumes) {
    const size = z + 4.65;
    const shape = new T.BoxGeometry(r - l, top - y, size);
    const uv = shape.attributes.uv;
    const scale = kind === "brick" ? 10.6 : 2.4;
    for (let i = 0; i < uv.count; i++) {
      const t = i < 8 ? size * uv.getX(i) : l + (r - l) * uv.getX(i);
      uv.setXY(i, t / scale, (y + (top - y) * uv.getY(i)) / scale);
    }
    solid(
      shape,
      kind === "render"
        ? { color: "#afa08e" }
        : {
            map: kind === "brick" ? brick : ashlar,
            color: z < -1 ? "#bfbcc0" : "#ffffff",
            roughness: 0.95,
          },
    ).position.set((l + r - w) / 2, (y + top) / 2, z - size / 2);
  }
}
