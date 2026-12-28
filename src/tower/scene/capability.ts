export type Support = "ready" | "slow" | "none";

const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render/i;

let detected: Support | undefined;

/** Ekran kartı olmadan çizen tarayıcılar WebGL'i destekler görünür; çizicinin adından ayıklanır. */
export const detectSupport = (): Support => (detected ??= probe());

function probe(): Support {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return "none";
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return SOFTWARE_RENDERER.test(renderer) ? "slow" : "ready";
}
