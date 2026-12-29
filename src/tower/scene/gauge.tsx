"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";

/** `/?perf=1` ile açılan köşe göstergesi: kare hızı, çizim çağrısı, üçgen ve piksel oranı. */
function Readout() {
  const gl = useThree((state) => state.gl);
  const view = useRef<HTMLOutputElement | null>(null);
  const count = useRef({ frames: 0, since: 0 });
  useEffect(() => {
    // Efekt zinciri karede birkaç kez çizer; sayaç kare başında elle sıfırlanır.
    const { info } = gl;
    Object.assign(info, { autoReset: false });
    const output = Object.assign(document.createElement("output"), { className: "kule-olcer" });
    gl.domElement.closest(".kule")?.append(output);
    view.current = output;
    return () => {
      Object.assign(info, { autoReset: true });
      output.remove();
    };
  }, [gl]);
  useFrame(() => {
    count.current.frames += 1;
    const now = performance.now();
    if (now - count.current.since > 500) {
      const { calls, triangles } = gl.info.render;
      if (view.current) view.current.textContent = `${Math.round((count.current.frames * 1000) / (now - count.current.since))} FPS · ${calls} çizim · ${Math.round(triangles / 1000)}k üçgen · DPR ${gl.getPixelRatio().toFixed(2)}`;
      Object.assign(count.current, { frames: 0, since: now });
    }
    gl.info.reset();
  }, -1);
  return null;
}

export const Gauge = () => (new URLSearchParams(window.location.search).get("perf") === "1" ? <Readout /> : null);
