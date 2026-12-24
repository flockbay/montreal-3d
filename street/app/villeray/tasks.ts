// Work handed to another thread: each task has a name, its arguments and an answer.
type Task = (...args: never[]) => unknown;
export type Tasks = Record<string, Task>;
type Asked = { id: number; name: string; args: unknown[] };
type Answer = { id: number; value?: unknown; error?: string };

/** An answer, and the arrays that move with it instead of being copied. */
type Reply<A> = [value: A, transfer?: ArrayBuffer[]];
type Served<S extends Tasks> = {
  [K in keyof S]: (...args: Parameters<S[K]>) => Promise<Reply<ReturnType<S[K]>>>;
};

/** Answers the tasks a page sends to this worker, one after the other. */
export function serve<S extends Tasks>(tasks: Served<S>) {
  const port = globalThis as unknown as {
    onmessage: (e: MessageEvent<Asked>) => void;
    postMessage: (answer: Answer, transfer?: ArrayBuffer[]) => void;
  };
  port.onmessage = async ({ data: { id, name, args } }) => {
    try {
      const [value, transfer] = await tasks[name](...(args as Parameters<S[string]>));
      port.postMessage({ id, value }, transfer);
    } catch (e) {
      port.postMessage({ id, error: e instanceof Error ? (e.stack ?? e.message) : String(e) });
    }
  };
}

/** Sends tasks to a worker. */
export function client<S extends Tasks>(worker: Worker, signal: AbortSignal) {
  const waiting = new Map<number, [(v: unknown) => void, (e: Error) => void]>();
  let last = 0;
  worker.onmessage = ({ data: { id, value, error } }: MessageEvent<Answer>) => {
    const [done, fail] = waiting.get(id)!;
    waiting.delete(id);
    if (error) fail(Error(error));
    else done(value);
  };
  worker.onerror = (e) => {
    for (const [, fail] of waiting.values()) fail(Error(e.message || "Worker unavailable"));
    waiting.clear();
  };
  signal.addEventListener("abort", () => worker.terminate());
  return <K extends keyof S & string>(name: K, ...args: Parameters<S[K]>) =>
    new Promise<ReturnType<S[K]>>((done, fail) => {
      waiting.set(++last, [done as (v: unknown) => void, fail]);
      worker.postMessage({ id: last, name, args } satisfies Asked);
    });
}
