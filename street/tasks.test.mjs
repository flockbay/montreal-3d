import assert from "node:assert/strict";
import test from "node:test";
import { crew } from "./app/villeray/tasks.ts";

/** A worker that adds to what it was opened with. */
function hiring() {
  const all = [];
  const hire = () => {
    let start = 0;
    const worker = {
      gone: false,
      asked: [],
      terminate() {
        this.gone = true;
      },
      postMessage({ id, name, args }) {
        this.asked.push(name);
        if (name === "open") start = args[0];
        const value = name === "open" ? "ready" : start + args[0];
        setTimeout(() => !this.gone && this.onmessage({ data: { id, value } }), 5);
      },
    };
    all.push(worker);
    return worker;
  };
  return { all, hire };
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

test("a worker without tasks leaves, and the next task finds one opened the same way", async () => {
  const { all, hire } = hiring(),
    stop = new AbortController();
  const { ask, first } = crew(hire, (ask) => ask("open", 40), 30, stop.signal);
  assert.equal(await first, "ready");
  assert.equal(await ask("add", 2), 42);
  assert.equal(all.length, 1);
  await pause(60);
  assert.ok(all[0].gone);
  assert.deepEqual(await Promise.all([ask("add", 3), ask("add", 4)]), [43, 44]);
  assert.equal(all.length, 2);
  assert.deepEqual(all[1].asked, ["open", "add", "add"]);
  stop.abort();
  assert.ok(all[1].gone);
});

test("a worker stays while a task runs", async () => {
  const { all, hire } = hiring(),
    stop = new AbortController();
  const { ask, first } = crew(hire, (ask) => ask("open", 1), 2, stop.signal);
  await first;
  for (let i = 0; i < 4; i++) assert.equal(await ask("add", i), i + 1);
  assert.equal(all.length, 1);
  stop.abort();
});
