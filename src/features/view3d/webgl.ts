/** True if the browser can create the WebGL 2 context three.js needs (it may be disabled, or have no GPU). */
export function isWebglAvailable(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2')
  // Browsers limit the number of live contexts: give this one back.
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return gl !== null
}
