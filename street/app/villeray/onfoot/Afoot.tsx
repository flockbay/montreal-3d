import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { Helmed, Scene } from "../scene";
import s from "../map.module.css";

/** How far a thumb goes from where it was put down to push all the way, in pixels. */
const reach = 46;

/** The controls of someone on foot: a stick for one thumb and buttons for the other, or a reminder of the keys. */
export default function Afoot({
  scene,
  helmed: { device, offered },
  sign,
}: {
  scene: Scene;
  helmed: Helmed;
  /** Draws a button of the controller at hand. */
  sign: (name: string) => ReactNode;
}) {
  const from = useRef<[number, number]>([0, 0]);
  const [thumb, setThumb] = useState<[number, number]>([0, 0]);
  const [sprint, setSprint] = useState(false);
  useEffect(() => () => scene.stride({ aside: 0, ahead: 0, sprint: false }), [scene]);
  const push = (x: number, y: number) => {
    const far = Math.max(1, Math.hypot(x, y) / reach);
    const to: [number, number] = [x / far / reach, y / far / reach];
    setThumb(to);
    scene.stride({ aside: to[0], ahead: -to[1] });
  };
  const run = (on: boolean) => {
    setSprint(on);
    scene.stride({ sprint: on });
  };
  const stop = () => {
    push(0, 0);
    run(false);
  };
  const held = device !== "keys";
  const still = (e: MouseEvent) => e.preventDefault();
  return (
    <>
      {offered && (
        <p className={s.offer} role="status" data-pad={held}>
          {held ? sign("door") : <kbd>E</kbd>} Get in
        </p>
      )}
      <p className={s.keys} key={device} data-pad={held} data-over={offered}>
        {held ? (
          <>
            <span>Left stick to walk and run</span>
            <span>{sign("go")} sprint</span>
            <span>{sign("jump")} jump</span>
            <span>{sign("view")} camera</span>
          </>
        ) : (
          <>
            <kbd>W</kbd>
            <kbd>A</kbd>
            <kbd>S</kbd>
            <kbd>D</kbd> run <kbd>Shift</kbd> sprint <kbd>Space</kbd> jump <kbd>V</kbd> camera{" "}
            <kbd>E</kbd> get in
          </>
        )}
      </p>
      {!held && (
        <>
          <div
            className={s.stick}
            aria-label="Walk"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              from.current = [e.clientX, e.clientY];
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId))
                push(e.clientX - from.current[0], e.clientY - from.current[1]);
            }}
            onLostPointerCapture={stop}
            onPointerCancel={stop}
          >
            <i style={{ transform: `translate(${thumb[0] * 36}px,${thumb[1] * 36}px)` }} />
          </div>
          <div className={s.feet}>
            {offered && (
              <button className={s.enter} onClick={() => scene.door()}>
                Get in
              </button>
            )}
            <button aria-pressed={sprint} onClick={() => run(!sprint)} onContextMenu={still}>
              Sprint
            </button>
            <button onPointerDown={() => scene.jump()} onContextMenu={still}>
              Jump
            </button>
          </div>
        </>
      )}
    </>
  );
}
