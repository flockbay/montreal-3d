import type { Material } from "three";
import { sinkGround } from "./arenaFinishes.ts";
import plan from "./stadium.json" with { type: "json" };

type Three = [number, number, number];
/** Opens the ground where the stadium lies below it. */
export const openGround = (material: Material) =>
  sinkGround(material, plan.site as Three, plan.sunk, plan.round as Three);
