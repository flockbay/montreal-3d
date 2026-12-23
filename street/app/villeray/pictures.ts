import * as T from "three";

function forget(texture: T.Texture) {
  const picture = texture.source.data;
  texture.source.data = null;
  if (
    typeof HTMLCanvasElement !== "undefined" &&
    picture instanceof HTMLCanvasElement
  )
    picture.width = picture.height = 0;
}

/** Lets go of a picture that never changes once the graphics chip has its own copy. */
export function shownOnce<M extends T.Texture>(texture: M) {
  texture.onUpdate = forget as M["onUpdate"];
  return texture;
}

/** Loads pictures that are only looked at, never drawn on or read again. */
export class Pictures extends T.TextureLoader {
  override load(...given: Parameters<T.TextureLoader["load"]>) {
    return shownOnce(super.load(...given));
  }
}
