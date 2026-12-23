export const SHRINK_FRAGMENT_SHADER = `
in vec2 vUv;
out vec4 color;
uniform sampler2D uSource;
uniform vec2 uSourceTexel;
uniform float uThreshold;

void main() {
  vec3 light = texture(uSource, vUv).rgb * 0.5;
  light += texture(uSource, vUv + uSourceTexel * vec2(1.0, 1.0)).rgb * 0.125;
  light += texture(uSource, vUv + uSourceTexel * vec2(-1.0, 1.0)).rgb * 0.125;
  light += texture(uSource, vUv + uSourceTexel * vec2(1.0, -1.0)).rgb * 0.125;
  light += texture(uSource, vUv + uSourceTexel * vec2(-1.0, -1.0)).rgb * 0.125;
  float brightness = max(light.r, max(light.g, light.b));
  // Capped, or a single pixel of the sun's disc would flicker as it slips behind cloud edges
  light *= max(brightness - uThreshold, 0.0) / max(brightness, 0.001);
  color = vec4(min(light, vec3(12.0)), 1.0);
}`

export const GROW_FRAGMENT_SHADER = `
in vec2 vUv;
out vec4 color;
uniform sampler2D uSource;
uniform sampler2D uSameSize;
uniform vec2 uSourceTexel;

void main() {
  vec3 light = vec3(0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    float weight = (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0;
    light += texture(uSource, vUv + uSourceTexel * vec2(x, y)).rgb * weight;
  }
  color = vec4(light * 0.85 + texture(uSameSize, vUv).rgb, 1.0);
}`

// Sun shafts: every pixel gathers the bright light found on the line between itself and the sun
export const SHAFT_FRAGMENT_SHADER = `
in vec2 vUv;
out vec4 color;
uniform sampler2D uSource;
uniform vec2 uSunOnScreen;
uniform float uSunVisibility;
uniform float uFrame;

const int TAPS = 28;

void main() {
  vec2 stepTowardSun = (uSunOnScreen - vUv) * 0.92 / float(TAPS);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 5.1, vec2(0.06711056, 0.00583715))));
  vec2 position = vUv + stepTowardSun * jitter;
  vec3 gathered = vec3(0.0);
  float weight = 1.0;
  for (int tap = 0; tap < TAPS; tap++) {
    vec2 inside = step(vec2(0.0), position) * step(position, vec2(1.0));
    gathered += texture(uSource, position).rgb * weight * inside.x * inside.y;
    position += stepTowardSun;
    weight *= 0.965;
  }
  color = vec4(gathered / float(TAPS) * uSunVisibility, 1.0);
}`
