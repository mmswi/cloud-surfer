import { SURFACE_LOOKUP } from './cloud-surface.glsl.ts'
import { SKY_HAZE, SKY_UNIFORMS } from './sky.glsl.ts'

// Marches a ray per pixel through the sea of clouds. Above the clouds a step is as long as the height
// above them allows; inside, steps are short and gather light until the cloud is opaque.
// Output 0: light already multiplied by its opacity, and that opacity. Output 1: distance to the cloud.
export const CLOUD_FRAGMENT_SHADER = `
in vec2 vUv;
layout(location = 0) out vec4 cloudColor;
layout(location = 1) out vec4 cloudDistance;

uniform sampler3D uNoise;
uniform vec3 uEye;
uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
uniform vec3 uCameraForward;
uniform float uTime;
uniform float uFrame;
uniform vec3 uSurferPosition;
${SKY_UNIFORMS}
${SURFACE_LOOKUP}
${SKY_HAZE}

const float FARTHEST = 1450.0;
const float HOLE_DEPTH = 24.0;
const float LAYER_THICKNESS = 17.0;
const int STEP_LIMIT = 120;

float interleavedNoise(vec2 pixel) {
  return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
}

// Billows are drawn up to metres away from the ridden height. Around the board they flatten, so the
// surfer neither floats above the cloud nor drowns in it.
vec4 surfaceAroundSurfer(vec2 groundPosition) {
  vec4 surface = surfaceAt(groundPosition);
  surface.z *= mix(0.4, 1.0, smoothstep(2.0, 14.0, distance(groundPosition, uSurferPosition.xz)));
  return surface;
}

float topOfCloud(vec4 surface) {
  return surface.x + 0.45 + surface.z * 0.5 - (1.0 - surface.y) * HOLE_DEPTH - surface.w * 0.9;
}

float densityAt(vec3 position, vec4 surface, float distanceFromEye) {
  float depthBelowTop = topOfCloud(surface) - position.y;
  if (depthBelowTop <= 0.0) return 0.0;
  float level = log2(1.0 + distanceFromEye * 0.012);
  vec3 drift = vec3(uTime * 0.35, -uTime * 0.12, uTime * 0.2);
  vec2 large = textureLod(uNoise, (position + drift) / 74.0, level).rg;
  vec2 small = textureLod(uNoise, (position - drift) / 21.0, level).rg;
  float billow = large.r * 0.58 + small.r * 0.3 + small.g * 0.12;
  if (distanceFromEye < 90.0) {
    float ruffles = textureLod(uNoise, position / 6.3, level).g;
    billow += (ruffles - 0.5) * 0.3 * (1.0 - distanceFromEye / 90.0);
  }
  float erosion = (1.0 - smoothstep(0.12, 0.82, billow)) * surface.z * 1.3;
  float softness = 0.8 + distanceFromEye * 0.006 + surface.z * 0.1;
  float bottom = 1.0 - smoothstep(LAYER_THICKNESS * 0.6, LAYER_THICKNESS, surface.x - position.y - surface.z);
  return clamp((depthBelowTop - erosion) / softness, 0.0, 1.0) * bottom;
}

// How much cloud the sunlight crossed on its way here, in metres. The near sample keeps the billows
// crisp; the far ones use the baked height only and cast the long shadows of swells and towers.
float cloudTowardSun(vec3 position, float distanceFromEye) {
  vec3 nearPosition = position + uLightDirection * 1.3;
  float cloudMetres = densityAt(nearPosition, surfaceAroundSurfer(nearPosition.xz), distanceFromEye) * 2.0;
  float reach = 4.0;
  float previousReach = 2.0;
  for (int tap = 0; tap < 5; tap++) {
    vec3 tapPosition = position + uLightDirection * reach;
    vec4 surface = surfaceAt(tapPosition.xz);
    float depthBelowTop = topOfCloud(surface) - 0.45 - surface.z * 0.7 - tapPosition.y;
    cloudMetres += clamp(depthBelowTop / (0.6 + reach * 0.09) + 0.3, 0.0, 1.0) * (reach - previousReach);
    previousReach = reach;
    reach *= 2.3;
  }
  return cloudMetres;
}

// The surfer's shadow is the only cue for height in the air, so it is drawn a little larger than true
float surferShadow(vec3 position) {
  vec3 toSurfer = uSurferPosition + vec3(0.0, 0.7, 0.0) - position;
  float alongLight = dot(toSurfer, uLightDirection);
  if (alongLight < 0.0 || alongLight > 40.0) return 1.0;
  float missDistance = length(toSurfer - uLightDirection * alongLight);
  float blur = 0.5 + alongLight * 0.07;
  return 1.0 - 0.65 * smoothstep(0.75 + blur, 0.75 - blur * 0.6, missDistance) * smoothstep(40.0, 15.0, alongLight);
}

float forwardScatter(float cosine, float sharpness) {
  float squared = sharpness * sharpness;
  return (1.0 - squared) / pow(1.0 + squared - 2.0 * sharpness * cosine, 1.5);
}

void main() {
  vec2 screen = vUv * 2.0 - 1.0;
  vec3 direction = normalize(uCameraForward + uCameraRight * screen.x + uCameraUp * screen.y);
  float jitter = interleavedNoise(gl_FragCoord.xy + mod(uFrame, 64.0) * 5.588238);

  float cosineToSun = dot(direction, uLightDirection);
  float silver = 0.55 * forwardScatter(cosineToSun, 0.55) + 0.45 * forwardScatter(cosineToSun, -0.15);
  silver = min(silver, 2.6);

  float travelled = 0.4 + jitter * 0.5;
  float transparency = 1.0;
  vec3 light = vec3(0.0);
  float distanceSum = 0.0;
  bool hasLeftClouds = false;

  for (int stepIndex = 0; stepIndex < STEP_LIMIT; stepIndex++) {
    vec3 position = uEye + direction * travelled;
    bool isLeavingClouds = position.y > 190.0 && direction.y > 0.0;
    bool isBelowClouds = position.y < -45.0 && direction.y < 0.0;
    if (travelled > FARTHEST || isLeavingClouds || isBelowClouds) {
      hasLeftClouds = true;
      break;
    }

    vec4 surface = surfaceAroundSurfer(position.xz);
    float clearance = position.y - topOfCloud(surface);
    float stepLength = 0.3 + travelled * 0.0075;
    if (clearance > 0.0) {
      travelled += max(clearance * mix(0.3, 0.6, surface.y), stepLength);
      continue;
    }

    float density = densityAt(position, surface, travelled);
    if (density > 0.01) {
      float absorbed = 1.0 - exp(-density * stepLength * (0.9 + travelled * 0.004));
      float cloudMetres = cloudTowardSun(position, travelled);
      float sunShare = max(exp(-cloudMetres * 0.5), 0.2 * exp(-cloudMetres * 0.08));
      sunShare *= surferShadow(position);
      float openness = clamp(1.0 + clearance / (2.5 + surface.z * 1.4), 0.0, 1.0);
      vec3 ambient = mix(uAmbientInShade, uAmbientFromSky, openness);
      vec3 sampleLight = uSunLight * sunShare * silver * 1.45 + ambient * 0.38;
      sampleLight += uSunLight * surface.w * 0.25;

      float fog = 1.0 - exp(-pow(travelled / 820.0, 1.6));
      sampleLight = mix(sampleLight, skyHaze(direction), fog);

      light += transparency * absorbed * sampleLight;
      distanceSum += transparency * absorbed * travelled;
      transparency *= 1.0 - absorbed;
      if (transparency < 0.015) break;
      travelled += stepLength;
    } else {
      travelled += stepLength * 1.6;
    }
  }

  // A ray that skims a slope can run out of steps while still inside the sea. Without this it would
  // show the ocean below as a dark sliver.
  bool isOutOfSteps = !hasLeftClouds && transparency > 0.015;
  if (isOutOfSteps) {
    float fog = 1.0 - exp(-pow(travelled / 820.0, 1.6));
    light += transparency * mix(uSunLight * 0.55 + uAmbientFromSky * 0.38, skyHaze(direction), fog);
    distanceSum += transparency * travelled;
    transparency = 0.0;
  }

  float opacity = 1.0 - transparency;
  if (opacity > 0.97) {
    light /= opacity;
    distanceSum /= opacity;
    opacity = 1.0;
  }
  cloudColor = vec4(light, opacity);
  cloudDistance = vec4(opacity > 0.001 ? distanceSum / opacity : FARTHEST * 2.0, 0.0, 0.0, 1.0);
}`
