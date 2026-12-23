import { PREVIOUS_CLOUD_UV } from './cloud-motion.glsl.ts'

// The cloud pass starts every ray at a random distance to hide its steps, which leaves a dotted
// pattern in the shadows. Mixing each frame with the ones before it averages the dots away.
export const CLOUD_HISTORY_FRAGMENT_SHADER = `
in vec2 vUv;
out vec4 color;
uniform sampler2D uCloudColor;
uniform sampler2D uCloudDistance;
uniform sampler2D uCloudHistory;
uniform float uHistoryShare;
${PREVIOUS_CLOUD_UV}

void main() {
  vec2 texel = 1.0 / vec2(textureSize(uCloudColor, 0));
  vec4 fresh = texture(uCloudColor, vUv);
  vec4 darkest = fresh;
  vec4 brightest = fresh;
  vec4 blurred = fresh * 0.25;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      if (x == 0 && y == 0) continue;
      vec4 neighbour = texture(uCloudColor, vUv + vec2(x, y) * texel);
      darkest = min(darkest, neighbour);
      brightest = max(brightest, neighbour);
      blurred += neighbour * (abs(x) + abs(y) == 1 ? 0.125 : 0.0625);
    }
  }

  vec2 previousUv = findPreviousCloudUv(vUv, texture(uCloudDistance, vUv).r);
  bool wasOnScreen = all(greaterThan(previousUv, vec2(0.0))) && all(lessThan(previousUv, vec2(1.0)));
  // Old light outside the range of its neighbours belongs to something that has moved away
  vec4 remembered = clamp(texture(uCloudHistory, previousUv), darkest, brightest);
  float historyShare = wasOnScreen ? uHistoryShare : 0.0;
  color = mix(mix(fresh, blurred, 0.5), remembered, historyShare);
}`
