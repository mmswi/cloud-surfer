export const COMPOSITE_FRAGMENT_SHADER = `
in vec2 vUv;
out vec4 color;
uniform sampler2D uSceneColor;
uniform sampler2D uSceneDistance;
uniform sampler2D uCloudColor;
uniform sampler2D uCloudDistance;

void main() {
  vec4 cloud = texture(uCloudColor, vUv);
  // An object sinks softly into a cloud over two metres instead of being cut along a line
  float metresBehindCloud = texture(uSceneDistance, vUv).r - texture(uCloudDistance, vUv).r;
  float coverage = smoothstep(0.6, 3.0, metresBehindCloud);
  color = vec4(texture(uSceneColor, vUv).rgb * (1.0 - cloud.a * coverage) + cloud.rgb * coverage, 1.0);
}`
