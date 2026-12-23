import * as T from "three";

export const plateGrid = { columns: 4, rows: 4 };

/** Québec plates: blue on white, letters and figures drawn by lot. */
export function licencePlates(phone: boolean) {
  const wide = phone ? 128 : 256,
    high = wide / 2;
  const canvas = document.createElement("canvas");
  canvas.width = wide * plateGrid.columns;
  canvas.height = high * plateGrid.rows;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#dcdfe0";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.scale(wide / 104, high / 52);
  let state = 5;
  const dice = () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return ((state >>> 8) & 0xffff) / 65536;
  };
  const letters = "ABCDEFGHJKLMNPQRSTVWXYZ";
  pen.textAlign = "center";
  for (let k = 0; k < plateGrid.columns * plateGrid.rows; k++) {
    const x = (k % plateGrid.columns) * 104,
      y = Math.floor(k / plateGrid.columns) * 52;
    const word = Array.from(
      { length: 3 },
      () => letters[Math.floor(dice() * letters.length)],
    ).join("");
    const text =
      dice() < 0.55
        ? `${word[0]}${10 + Math.floor(dice() * 89)} ${word}`
        : `${100 + Math.floor(dice() * 899)} ${word}`;
    pen.strokeStyle = "#9aa3ad";
    pen.lineWidth = 0.8;
    pen.strokeRect(x + 1.5, y + 1.5, 101, 49);
    pen.fillStyle = "#1d3f8f";
    pen.font = "600 9px Helvetica, Arial, sans-serif";
    pen.fillText("Québec", x + 52, y + 11);
    pen.font = "700 25px 'Arial Narrow', Helvetica, Arial, sans-serif";
    pen.fillText(text, x + 52, y + 35, 92);
    pen.font = "500 7px Helvetica, Arial, sans-serif";
    pen.fillText("Je me souviens", x + 52, y + 46);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = phone ? 4 : 8;
  return texture;
}
