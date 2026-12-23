export const COMPOSITE_FRAGMENT_SHADER = `
in vec2 vUv;
out vec4 color;
uniform sampler2D uSceneColor;
uniform sampler2D uSceneDistance;
uniform sampler2D uCloudColor;
uniform sampler2D uCloudDistance;
uniform vec3 uEye;
uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
uniform vec3 uCameraForward;
uniform mat4 uPreviousViewProjection;
uniform float uShutterShare;
uniform float uFrame;

const int BLUR_TAPS = 9;
const float LONGEST_BLUR = 0.055;

// Where this bit of cloud was on the screen one frame ago gives the direction to smear it in.
// Only clouds are smeared: the surfer moves with the camera and stays sharp.
vec2 cloudMotion(float cloudDistance) {
  vec2 screen = vUv * 2.0 - 1.0;
  vec3 direction = normalize(uCameraForward + uCameraRight * screen.x + uCameraUp * screen.y);
  vec4 previousClip = uPreviousViewProjection * vec4(uEye + direction * min(cloudDistance, 900.0), 1.0);
  vec2 previousUv = previousClip.xy / max(previousClip.w, 0.01) * 0.5 + 0.5;
  vec2 motion = (vUv - previousUv) * uShutterShare;
  float motionLength = length(motion);
  return motionLength > LONGEST_BLUR ? motion * LONGEST_BLUR / motionLength : motion;
}

void main() {
  float cloudDistance = texture(uCloudDistance, vUv).r;
  vec2 motion = cloudMotion(cloudDistance);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 3.7, vec2(0.06711056, 0.00583715)))) - 0.5;

  vec4 cloud = vec4(0.0);
  for (int tap = 0; tap < BLUR_TAPS; tap++) {
    float along = (float(tap) + jitter) / float(BLUR_TAPS - 1) - 0.5;
    cloud += texture(uCloudColor, vUv + motion * along);
  }
  cloud /= float(BLUR_TAPS);

  // An object sinks softly into a cloud over two metres instead of being cut along a line
  float metresBehindCloud = texture(uSceneDistance, vUv).r - cloudDistance;
  float coverage = smoothstep(0.6, 3.0, metresBehindCloud);
  color = vec4(texture(uSceneColor, vUv).rgb * (1.0 - cloud.a * coverage) + cloud.rgb * coverage, 1.0);
}`
