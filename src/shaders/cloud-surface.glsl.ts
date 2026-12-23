// Reads the texture baked by src/render/surface-texture.ts: height, support, billow depth, wake.
// The three constants mirror DENSE_HALF_WIDTH, EDGE_SCALE and ROW_COUNT * ROW_LENGTH there.
export const SURFACE_LOOKUP = `
uniform sampler2D uSurface;

vec4 surfaceAt(vec2 groundPosition) {
  float across = groundPosition.x * 1.3 / (150.0 + abs(groundPosition.x));
  return textureLod(uSurface, vec2(across * 0.5 + 0.5, groundPosition.y / 1536.0), 0.0);
}
`
