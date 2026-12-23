export const OUTPUT_FRAGMENT_SHADER = `
in vec2 vUv;
out vec4 color;
uniform sampler2D uComposite;
uniform sampler2D uBloom;
uniform sampler2D uShafts;
uniform vec2 uTexel;
uniform float uFrame;
uniform float uStormDarkness;
uniform float uFlowShare;
uniform float uFlash;

vec3 toneMap(vec3 light) {
  return clamp((light * (2.51 * light + 0.03)) / (light * (2.43 * light + 0.59) + 0.14), 0.0, 1.0);
}

float brightnessAt(vec2 uv) {
  return dot(toneMap(texture(uComposite, uv).rgb), vec3(0.3, 0.59, 0.11));
}

// Smooths the stair-steps of solid edges: finds which way an edge runs and samples along it (FXAA)
vec3 readSmoothed(vec2 uv) {
  float northWest = brightnessAt(uv + uTexel * vec2(-1.0, 1.0));
  float northEast = brightnessAt(uv + uTexel * vec2(1.0, 1.0));
  float southWest = brightnessAt(uv + uTexel * vec2(-1.0, -1.0));
  float southEast = brightnessAt(uv + uTexel * vec2(1.0, -1.0));
  float middle = brightnessAt(uv);
  float darkest = min(middle, min(min(northWest, northEast), min(southWest, southEast)));
  float brightest = max(middle, max(max(northWest, northEast), max(southWest, southEast)));
  vec3 light = texture(uComposite, uv).rgb;
  if (brightest - darkest < 0.06) return light;

  vec2 alongEdge = vec2((southWest + southEast) - (northWest + northEast), (northWest + southWest) - (northEast + southEast));
  alongEdge.x = -alongEdge.x;
  float shortest = min(abs(alongEdge.x), abs(alongEdge.y)) + 0.02;
  alongEdge = clamp(alongEdge / shortest, vec2(-6.0), vec2(6.0)) * uTexel;
  vec3 near = 0.5 * (texture(uComposite, uv + alongEdge * -0.1667).rgb + texture(uComposite, uv + alongEdge * 0.1667).rgb);
  vec3 wide = near * 0.5 + 0.25 * (texture(uComposite, uv - alongEdge * 0.5).rgb + texture(uComposite, uv + alongEdge * 0.5).rgb);
  float wideBrightness = dot(toneMap(wide), vec3(0.3, 0.59, 0.11));
  bool isWideOffEdge = wideBrightness < darkest || wideBrightness > brightest;
  return isWideOffEdge ? near : wide;
}

void main() {
  vec2 fromCenter = vUv - 0.5;
  float edge = dot(fromCenter, fromCenter);

  vec3 light = readSmoothed(vUv);
  light += texture(uBloom, vUv).rgb * (0.11 + 0.07 * uFlowShare);
  light += texture(uShafts, vUv).rgb * 0.34;

  // The storm closes in from the edges of the screen, because it is behind the camera
  float storm = uStormDarkness * smoothstep(0.02, 0.42, edge + uStormDarkness * 0.1);
  light = mix(light, vec3(dot(light, vec3(0.3, 0.5, 0.2))) * vec3(0.2, 0.24, 0.4), storm * 0.85);
  light += vec3(0.7, 0.8, 1.2) * uFlash * (0.25 + storm);

  vec3 mapped = toneMap(light * 0.56);
  float brightness = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
  mapped = max(mix(vec3(brightness), mapped, 1.28 + 0.14 * uFlowShare), 0.0);
  mapped *= 1.0 - edge * 0.55;
  vec3 screenColor = pow(mapped, vec3(1.0 / 2.2));
  float grain = fract(sin(dot(gl_FragCoord.xy + mod(uFrame, 97.0), vec2(12.9898, 78.233))) * 43758.5453);
  color = vec4(screenColor + (grain - 0.5) * 0.016, 1.0);
}`
