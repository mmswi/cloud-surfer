export const OUTPUT_FRAGMENT_SHADER = `
in vec2 vUv;
out vec4 color;
uniform sampler2D uComposite;
uniform sampler2D uBloom;
uniform sampler2D uShafts;
uniform float uFrame;
uniform float uStormDarkness;
uniform float uFlowShare;
uniform float uFlash;

vec3 toneMap(vec3 light) {
  return clamp((light * (2.51 * light + 0.03)) / (light * (2.43 * light + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec2 fromCenter = vUv - 0.5;
  float edge = dot(fromCenter, fromCenter);

  vec3 light = texture(uComposite, vUv).rgb;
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
