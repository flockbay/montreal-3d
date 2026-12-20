import test from "node:test";
import assert from "node:assert/strict";
import { skyDome } from "./app/villeray/daylight.ts";
import { Vector3, Color } from "three";

test("the horizon blends into fog and the sky brightens towards the sun", () => {
  const horizon = new Color("#c7e1e9");
  const sky = skyDome(horizon, new Vector3(-75, 120, 65));
  const p = sky.geometry.attributes.position,
    c = sky.geometry.attributes.color;
  const at = (v) => {
    let nearest = 0,
      d = Infinity;
    for (let i = 0; i < p.count; ++i) {
      const gap = new Vector3()
        .fromBufferAttribute(p, i)
        .normalize()
        .distanceTo(v);
      if (gap < d) {
        nearest = i;
        d = gap;
      }
    }
    return new Color().fromBufferAttribute(c, nearest);
  };
  assert.equal(at(new Vector3(1, 0, 0)).getHex(), horizon.getHex());
  assert.ok(at(new Vector3(0, 1, 0)).r < horizon.r);
  assert.ok(
    at(new Vector3(-75, 120, 65).normalize()).r >
      at(new Vector3(75, 120, -65).normalize()).r,
  );
  assert.equal(sky.material.fog, false);
  assert.equal(sky.material.depthWrite, false);
});
