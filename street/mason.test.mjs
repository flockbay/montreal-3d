import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Worker } from "node:worker_threads";
import { mason } from "./app/villeray/mason.ts";

// Connect the same worker as the browser to Node's message port.
class Builder extends Worker {
  static count = 0;
  constructor(url) {
    super(`
      const { parentPort } = require("node:worker_threads");
      globalThis.postMessage = (message, transfer) => parentPort.postMessage(message, transfer);
      import("${url.href}").then(() => {
        parentPort.on("message", (data) => globalThis.onmessage({ data }));
      });
    `, { eval: true });
    Builder.count++;
    this.on("message", (data) => this.onmessage({ data }));
    this.on("error", (error) => this.onerror(error));
  }
}

for (const phone of [true, false]) {
  test(phone ? "a phone keeps one copy of the district in its workers" : "a desktop builds blocks and fronts in parallel", async (t) => {
    const before = globalThis.Worker;
    const controller = new AbortController();
    t.after(() => {
      controller.abort();
      globalThis.Worker = before;
    });
    Builder.count = 0;
    globalThis.Worker = Builder;
    const district = readFileSync("public/district/district.bin");
    const team = mason({ district: Promise.resolve(Uint8Array.from(district).buffer) }, [], phone, controller.signal, "");
    const { places } = await team.opened;
    const [block, fronts] = await Promise.all([team.full(places[0]), team.join.full(0, 0)]);
    assert.ok(block.load.shapes.length > 0);
    assert.ok(fronts.full.isGroup);
    assert.equal(Builder.count, phone ? 1 : 2);
  });
}
