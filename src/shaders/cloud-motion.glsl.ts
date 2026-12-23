// Where the cloud seen at this pixel was on the screen one frame ago
export const PREVIOUS_CLOUD_UV = `
uniform vec3 uEye;
uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
uniform vec3 uCameraForward;
uniform mat4 uPreviousViewProjection;

vec2 findPreviousCloudUv(vec2 uv, float cloudDistance) {
  vec2 screen = uv * 2.0 - 1.0;
  vec3 direction = normalize(uCameraForward + uCameraRight * screen.x + uCameraUp * screen.y);
  vec4 previousClip = uPreviousViewProjection * vec4(uEye + direction * min(cloudDistance, 900.0), 1.0);
  return previousClip.xy / max(previousClip.w, 0.01) * 0.5 + 0.5;
}`
