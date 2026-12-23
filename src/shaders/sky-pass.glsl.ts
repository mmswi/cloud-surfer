import { SKY_HAZE, SKY_UNIFORMS } from './sky.glsl.ts'

// Everything behind the ridden clouds: sun, high cirrus, cumulus banks on the horizon and, looking
// down through a hole, the sea far below.
export const SKY_FRAGMENT_SHADER = `
in vec2 vUv;
layout(location = 0) out vec4 color;
layout(location = 1) out vec4 objectDistance;
uniform sampler3D uNoise;
uniform vec3 uEye;
uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
uniform vec3 uCameraForward;
uniform float uTime;
uniform float uStarShare;
uniform float uAuroraShare;
uniform float uMoonShare;
${SKY_UNIFORMS}
${SKY_HAZE}

float layeredNoise(vec3 position) {
  return textureLod(uNoise, position, 0.0).r * 0.62 + textureLod(uNoise, position * 2.7, 0.0).g * 0.38;
}

vec3 addCirrus(vec3 sky, vec3 direction) {
  vec2 onLayer = direction.xz / (direction.y + 0.12);
  float streaks = layeredNoise(vec3(onLayer.x * 0.16 + uTime * 0.0006, 0.3, onLayer.y * 0.05));
  float amount = smoothstep(0.5, 0.85, streaks) * smoothstep(0.06, 0.3, direction.y) * 0.5;
  float towardSun = max(dot(direction, uSunDirection), 0.0);
  return mix(sky, uSunLight * (0.75 + 0.9 * pow(towardSun, 8.0)) + uAmbientFromSky * 0.2, amount);
}

vec3 addHorizonCumulus(vec3 sky, vec3 direction, float bankHeight, float seed, float haze) {
  float azimuth = atan(direction.x, direction.z);
  float elevation = max(direction.y, 0.0);
  vec3 position = vec3(azimuth * 1.1 + seed, elevation * 1.7 + seed, seed * 0.37);
  float puffs = layeredNoise(position);
  float bank = textureLod(uNoise, vec3(azimuth * 0.45 + seed, seed, 0.5), 0.0).r;
  float top = bankHeight * (0.25 + 1.5 * bank * bank);
  float cloud = smoothstep(0.0, 0.035, top * (0.35 + 1.1 * puffs) - elevation);
  float puffsTowardSun = layeredNoise(position + vec3(0.02, 0.035, 0.0));
  float lit = clamp(0.5 + (puffs - puffsTowardSun) * 2.6 + elevation / max(top, 0.01) * 0.45, 0.0, 1.0);
  float towardSun = max(dot(direction, uSunDirection), 0.0);
  vec3 cloudLight = mix(uAmbientFromSky * 0.75, uSunLight * (0.95 + 0.9 * pow(towardSun, 6.0)), lit);
  return mix(sky, mix(cloudLight, skyHaze(direction), haze), cloud);
}

float hashCell(vec3 cell) {
  uvec3 bits = uvec3(ivec3(cell) + 4096) * uvec3(1597334673u, 3812015801u, 2798796415u);
  return float((bits.x ^ bits.y ^ bits.z) * 1597334673u) / float(0xffffffffu);
}

vec3 stars(vec3 direction) {
  vec3 scaled = direction * 160.0;
  vec3 cell = floor(scaled);
  float chance = hashCell(cell);
  float isStar = step(0.9935, chance);
  float core = smoothstep(0.42, 0.0, length(scaled - cell - 0.5));
  float twinkle = 0.7 + 0.3 * sin(uTime * (2.0 + chance * 40.0) + chance * 900.0);
  vec3 tint = mix(vec3(0.7, 0.82, 1.0), vec3(1.0, 0.85, 0.7), hashCell(cell + 7.0));
  return tint * isStar * core * twinkle * 2.6 * smoothstep(0.02, 0.25, direction.y);
}

// Curtains of light: thin sheets found along a folded line, brightest at their lower edge
vec3 aurora(vec3 direction) {
  if (direction.y < 0.03) return vec3(0.0);
  vec3 light = vec3(0.0);
  for (int layer = 0; layer < 14; layer++) {
    float layerShare = float(layer) / 14.0;
    vec2 onLayer = direction.xz / (direction.y + 0.1) * (0.6 + layerShare * 0.5);
    float folds = textureLod(uNoise, vec3(onLayer * vec2(0.13, 0.045) + vec2(uTime * 0.004, 0.0), 0.2 + uTime * 0.002), 0.0).r;
    float sheet = smoothstep(0.075, 0.0, abs(folds - 0.52));
    float rays = 0.55 + 0.45 * textureLod(uNoise, vec3(onLayer.x * 1.4, onLayer.y * 0.12, uTime * 0.02), 0.0).g;
    vec3 tint = mix(vec3(0.1, 1.0, 0.55), vec3(0.55, 0.2, 1.0), layerShare);
    light += tint * sheet * rays * (1.0 - layerShare);
  }
  return light * 0.13 * smoothstep(0.03, 0.2, direction.y) * smoothstep(0.95, 0.4, direction.y);
}

vec3 moonDisc(vec3 direction) {
  float radius = 0.052;
  vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), uSunDirection));
  vec2 onDisc = vec2(dot(direction, across), dot(direction, cross(uSunDirection, across))) / radius;
  float isFacing = step(0.0, dot(direction, uSunDirection));
  float disc = smoothstep(1.0, 0.96, length(onDisc)) * isFacing;
  float seas = textureLod(uNoise, vec3(onDisc * 0.16 + 0.4, 0.6), 0.0).r;
  return vec3(1.0, 0.97, 0.9) * disc * mix(1.1, 2.6, smoothstep(0.3, 0.65, seas));
}

vec3 seaBelow(vec3 direction) {
  float distanceToSea = 1600.0 / max(-direction.y, 0.02);
  vec2 onSea = uEye.xz * 0.35 + direction.xz * distanceToSea;
  float swell = layeredNoise(vec3(onSea * 0.0011, uTime * 0.004));
  float land = smoothstep(0.6, 0.68, layeredNoise(vec3(onSea * 0.00021, 0.7)));
  vec3 water = uSeaBelow * (0.7 + 0.7 * swell);
  vec3 ground = uSeaBelow * vec3(1.6, 1.3, 0.8) + 0.01;
  vec3 mirrored = reflect(direction, normalize(vec3((swell - 0.5) * 0.25, 1.0, (swell - 0.5) * 0.25)));
  water += uSunLight * 0.35 * pow(max(dot(mirrored, uSunDirection), 0.0), 90.0);
  return mix(mix(water, ground, land), uHorizon, 0.07);
}

void main() {
  vec2 screen = vUv * 2.0 - 1.0;
  vec3 direction = normalize(uCameraForward + uCameraRight * screen.x + uCameraUp * screen.y);
  vec3 sky = skyHaze(direction);
  if (uStarShare > 0.0) sky += stars(direction) * uStarShare;
  if (uAuroraShare > 0.0) sky += aurora(direction) * uAuroraShare;
  float towardSun = dot(direction, uSunDirection);
  vec3 sunDisc = uSunLight * (smoothstep(0.99915, 0.99945, towardSun) * 14.0 + pow(max(towardSun, 0.0), 900.0) * 2.5);
  sky += mix(sunDisc, moonDisc(direction), uMoonShare);
  sky = addCirrus(sky, direction);
  sky = addHorizonCumulus(sky, direction, 0.2, 3.7, 0.55);
  sky = addHorizonCumulus(sky, direction, 0.12, 8.2, 0.3);
  if (direction.y < 0.0) sky = mix(sky, seaBelow(direction), smoothstep(-0.02, -0.1, direction.y));
  color = vec4(sky, 1.0);
  objectDistance = vec4(100000.0, 0.0, 0.0, 1.0);
}`
