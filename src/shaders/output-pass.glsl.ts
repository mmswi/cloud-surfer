export const OUTPUT_FRAGMENT_SHADER = `
in vec2 vUv;
out vec4 color;
uniform sampler2D uSceneColor;
uniform sampler2D uSceneDistance;
uniform sampler2D uCloudColor;
uniform sampler2D uCloudDistance;

vec3 toneMap(vec3 light) {
  return clamp((light * (2.51 * light + 0.03)) / (light * (2.43 * light + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec4 cloud = texture(uCloudColor, vUv);
  // An object sinks softly into a cloud over two metres instead of being cut along a line
  float metresBehindCloud = texture(uSceneDistance, vUv).r - texture(uCloudDistance, vUv).r;
  float coverage = smoothstep(0.6, 3.0, metresBehindCloud);
  vec3 light = texture(uSceneColor, vUv).rgb * (1.0 - cloud.a * coverage) + cloud.rgb * coverage;
  vec3 mapped = toneMap(light * 0.62);
  float brightness = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
  mapped = max(mix(vec3(brightness), mapped, 1.28), 0.0);
  color = vec4(pow(mapped, vec3(1.0 / 2.2)), 1.0);
}`
