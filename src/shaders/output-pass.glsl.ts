export const OUTPUT_FRAGMENT_SHADER = `
in vec2 vUv;
out vec4 color;
uniform sampler2D uSky;
uniform sampler2D uCloudColor;

vec3 toneMap(vec3 light) {
  return clamp((light * (2.51 * light + 0.03)) / (light * (2.43 * light + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec4 cloud = texture(uCloudColor, vUv);
  vec3 light = texture(uSky, vUv).rgb * (1.0 - cloud.a) + cloud.rgb;
  vec3 mapped = toneMap(light * 0.62);
  float brightness = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
  mapped = max(mix(vec3(brightness), mapped, 1.28), 0.0);
  color = vec4(pow(mapped, vec3(1.0 / 2.2)), 1.0);
}`
