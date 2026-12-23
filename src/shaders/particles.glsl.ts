import { SKY_UNIFORMS } from './sky.glsl.ts'

export const PARTICLE_VERTEX_SHADER = `
layout(location = 0) in vec4 aPositionAndSize;
layout(location = 1) in vec4 aSmearAndOpacity;
layout(location = 2) in vec2 aSeedAndGlow;
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
uniform vec3 uSurferPosition;
out vec2 vCorner;
out float vOpacity;
out float vSeed;
out float vGlow;
out vec3 vWorldPosition;

// Spray between the camera and the surfer thins out, or a landing would hide the player's own figure
float clearViewOfSurfer(vec3 position, float size) {
  vec3 toBody = uSurferPosition + vec3(0.0, 0.9, 0.0) - uEye;
  float alongView = dot(position - uEye, toBody) / dot(toBody, toBody);
  float metresFromView = distance(position, uEye + toBody * clamp(alongView, 0.0, 1.0)) - size * 0.5;
  float isInFront = smoothstep(1.06, 0.95, alongView);
  return mix(1.0, smoothstep(0.3, 2.4, metresFromView), isInFront);
}

void main() {
  vCorner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  float size = aPositionAndSize.w;
  vec3 smear = aSmearAndOpacity.xyz;
  vec3 towardEye = normalize(uEye - aPositionAndSize.xyz);
  vec3 smearOnScreen = smear - towardEye * dot(smear, towardEye);
  float smearLength = length(smearOnScreen);
  vec3 along = smearLength > 0.0001 ? smearOnScreen / smearLength : normalize(uCameraUp);
  vec3 across = normalize(cross(towardEye, along));
  vWorldPosition = aPositionAndSize.xyz + across * vCorner.x * size + along * vCorner.y * (size + smearLength * 0.5);
  // A puff right in front of the lens would cover the whole screen
  float lensFade = smoothstep(1.2, 4.5, distance(uEye, aPositionAndSize.xyz));
  vOpacity = aSmearAndOpacity.w * lensFade * clearViewOfSurfer(aPositionAndSize.xyz, size);
  vSeed = aSeedAndGlow.x;
  vGlow = aSeedAndGlow.y;
  gl_Position = uViewProjection * vec4(vWorldPosition, 1.0);
}`

export const PARTICLE_FRAGMENT_SHADER = `
in vec2 vCorner;
in float vOpacity;
in float vSeed;
in float vGlow;
in vec3 vWorldPosition;
out vec4 color;
uniform sampler3D uNoise;
uniform sampler2D uSceneDistance;
uniform sampler2D uCloudDistance;
uniform vec2 uScreenSize;
uniform vec3 uEye;
${SKY_UNIFORMS}

void main() {
  float fromCenter = length(vCorner);
  if (fromCenter > 1.0) discard;
  float tuft = textureLod(uNoise, vec3(vCorner * 0.22 + vSeed * 7.0, vSeed), 0.0).r;
  float shape = smoothstep(1.0, 0.1, fromCenter + (0.5 - tuft) * 1.5 * (1.0 - vGlow));

  shape *= 1.0 - fromCenter * fromCenter;

  vec2 screen = gl_FragCoord.xy / uScreenSize;
  float distanceToEye = distance(vWorldPosition, uEye);
  float behindCloud = distanceToEye - texture(uCloudDistance, screen).r;
  float behindObject = distanceToEye - texture(uSceneDistance, screen).r;
  float visible = (1.0 - smoothstep(0.2, 2.6, behindCloud)) * (1.0 - smoothstep(-0.1, 0.25, behindObject));

  vec3 viewDirection = (vWorldPosition - uEye) / distanceToEye;
  float towardSun = pow(max(dot(viewDirection, uLightDirection), 0.0), 4.0);
  float litTop = clamp(0.6 + vCorner.y * 0.3 + (tuft - 0.5) * 1.6, 0.0, 1.0);
  // Brighter than any cloud behind it: thrown spray is thin, so sunlight passes straight through
  vec3 litSpray = uSunLight * (2.1 + 1.8 * towardSun) + uAmbientFromSky * 1.15;
  vec3 cloudLight = mix(uAmbientFromSky * 0.7 + uSunLight * 0.35, litSpray, litTop * litTop);
  // Always marigold, so lights to collect look the same at noon and at night
  vec3 ownLight = vec3(4.6, 2.5, 0.55);
  float opacity = shape * vOpacity * visible;
  color = vec4(mix(cloudLight, ownLight, vGlow) * opacity, opacity * (1.0 - vGlow * 0.85));
}`
