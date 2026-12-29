"use client";

import { useEffect, useRef, type PointerEvent, type RefObject } from "react";
import type { TowerControls } from "../scene/stage";

const TRAVEL = 40;

/** Dokunmatik yürüyüş kolu. Kendi dokunuşunu yakalar; öteki parmak aynı anda etrafa bakabilir. */
export function Joystick({ controlsRef }: { controlsRef: RefObject<TowerControls | null> }) {
  const knob = useRef<HTMLSpanElement>(null);
  const active = useRef<number | null>(null);
  const set = (x: number, y: number) => {
    knob.current!.style.transform = `translate(${x}px, ${y}px)`;
    controlsRef.current?.steer(-y / TRAVEL, x / TRAVEL, false);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== active.current) return;
    const box = event.currentTarget.getBoundingClientRect();
    const [dx, dy] = [event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2];
    const scale = Math.min(1, TRAVEL / (Math.hypot(dx, dy) || 1));
    set(dx * scale, dy * scale);
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerId !== active.current) return;
    active.current = null;
    set(0, 0);
  };
  useEffect(() => () => controlsRef.current?.steer(0, 0, false), [controlsRef]);
  return (
    <div
      role="presentation" className="kule-kol kule-cam"
      onPointerDown={(event) => { active.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); move(event); }}
      onPointerMove={move} onPointerUp={release} onPointerCancel={release}
    >
      <span ref={knob} />
    </div>
  );
}
