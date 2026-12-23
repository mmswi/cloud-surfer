import { OBJECT_LIGHT } from './object-light.glsl.ts'
import { SKY_HAZE, SKY_UNIFORMS } from './sky.glsl.ts'

export const OBJECT_VERTEX_SHADER = `
layout(location = 0) in vec3 aPosition;
uniform mat4 uViewProjection;
uniform mat4 uModel;
out vec3 vWorldPosition;
out vec3 vModelPosition;
void main() {
  vModelPosition = aPosition;
  vWorldPosition = (uModel * vec4(aPosition, 1.0)).xyz;
  gl_Position = uViewProjection * vec4(vWorldPosition, 1.0);
}`

// Shared by every object shader: a flat normal per facet and the same distance haze as the clouds
const OBJECT_FRAGMENT_START = `
in vec3 vWorldPosition;
in vec3 vModelPosition;
layout(location = 0) out vec4 color;
layout(location = 1) out vec4 objectDistance;
uniform sampler3D uNoise;
uniform vec3 uEye;
uniform float uTime;
${SKY_UNIFORMS}
${SKY_HAZE}
${OBJECT_LIGHT}

vec3 facetNormal(vec3 viewDirection) {
  vec3 normal = normalize(cross(dFdx(vWorldPosition), dFdy(vWorldPosition)));
  return dot(normal, viewDirection) > 0.0 ? -normal : normal;
}

void writeObject(vec3 light, vec3 viewDirection, float hazeShare) {
  float distanceToEye = distance(vWorldPosition, uEye);
  float haze = (1.0 - exp(-pow(distanceToEye / 820.0, 1.6))) * hazeShare;
  color = vec4(mix(light, skyHaze(viewDirection), haze), 1.0);
  objectDistance = vec4(distanceToEye, 0.0, 0.0, 1.0);
}
`

export const SPIRE_FRAGMENT_SHADER = `${OBJECT_FRAGMENT_START}
void main() {
  vec3 viewDirection = normalize(vWorldPosition - uEye);
  vec3 normal = facetNormal(viewDirection);
  float grain = textureLod(uNoise, vWorldPosition / 9.0, 0.0).g;
  float strata = 0.5 + 0.5 * sin(vWorldPosition.y * 2.3 + grain * 5.0);
  vec3 rock = mix(vec3(0.07, 0.055, 0.1), vec3(0.2, 0.13, 0.13), strata * 0.6 + grain * 0.4);
  float snow = smoothstep(0.32, 0.5, normal.y + (grain - 0.5) * 0.5) * smoothstep(0.15, 0.5, vModelPosition.y);
  vec3 surfaceColor = mix(rock, vec3(0.86, 0.86, 0.92), snow);
  writeObject(lightObject(surfaceColor, normal, viewDirection, 0.12), viewDirection, 1.0);
}`

export const HALO_FRAGMENT_SHADER = `${OBJECT_FRAGMENT_START}
uniform float uSpentShare;
void main() {
  vec3 viewDirection = normalize(vWorldPosition - uEye);
  float around = atan(vModelPosition.y, vModelPosition.x);
  float runningLight = pow(0.5 + 0.5 * sin(around * 3.0 - uTime * 5.0), 6.0);
  vec3 light = vec3(1.25, 0.72, 0.2) * (2.2 + 6.0 * runningLight) * (1.0 - uSpentShare * 0.85);
  writeObject(light, viewDirection, 0.4);
}`

export const BALLOON_FRAGMENT_SHADER = `${OBJECT_FRAGMENT_START}
uniform float uColorSeed;
uniform float uMoonShare;
void main() {
  vec3 viewDirection = normalize(vWorldPosition - uEye);
  vec3 normal = facetNormal(viewDirection);
  bool isBasket = vModelPosition.y < -1.45;
  float gore = atan(vModelPosition.z, vModelPosition.x) / 6.2831853 * 12.0;
  float isEvenGore = step(0.5, fract(gore * 0.5));
  vec3 cream = vec3(0.9, 0.78, 0.58);
  vec3 bold = uColorSeed < 0.34 ? vec3(0.8, 0.1, 0.05) : uColorSeed < 0.67 ? vec3(0.02, 0.32, 0.38) : vec3(0.88, 0.4, 0.03);
  vec3 cloth = mix(cream, bold, isEvenGore);
  float isBand = step(abs(vModelPosition.y - 0.12), 0.1);
  cloth = mix(cloth, mix(bold, cream, isEvenGore), isBand);
  vec3 surfaceColor = isBasket ? vec3(0.2, 0.1, 0.05) : cloth;
  float lantern = isBasket ? 0.0 : (0.25 + 0.75 * smoothstep(0.6, -1.2, vModelPosition.y)) * uMoonShare;
  vec3 light = lightObject(surfaceColor, normal, viewDirection, 0.1) + cloth * vec3(1.5, 0.75, 0.3) * lantern * 1.6;
  light += cloth * uSunLight * 0.3;
  writeObject(light, viewDirection, 0.9);
}`

export const WHALE_VERTEX_SHADER = `
layout(location = 0) in vec3 aPosition;
uniform mat4 uViewProjection;
uniform mat4 uModel;
uniform float uBend;
out vec3 vWorldPosition;
out vec3 vModelPosition;
void main() {
  vModelPosition = aPosition;
  vec3 bent = aPosition;
  bent.y -= uBend * aPosition.z * aPosition.z;
  // Fins trail upward as the whale rises and press down as it falls
  float finShare = smoothstep(0.1, 0.35, abs(aPosition.x)) * step(-0.3, aPosition.z);
  bent.y += finShare * uBend * 0.12;
  vWorldPosition = (uModel * vec4(bent, 1.0)).xyz;
  gl_Position = uViewProjection * vec4(vWorldPosition, 1.0);
}`

export const WHALE_FRAGMENT_SHADER = `${OBJECT_FRAGMENT_START}
uniform float uMoonShare;
void main() {
  vec3 viewDirection = normalize(vWorldPosition - uEye);
  vec3 normal = facetNormal(viewDirection);
  float belly = smoothstep(-0.015, -0.05, vModelPosition.y) * step(-0.25, vModelPosition.z) * step(abs(vModelPosition.x), 0.13);
  float grooves = 0.75 + 0.25 * smoothstep(-0.2, 0.4, sin(vModelPosition.x * 260.0));
  vec3 back = vec3(0.035, 0.07, 0.17);
  vec3 surfaceColor = mix(back, vec3(0.62, 0.6, 0.66) * grooves, belly);
  // Freckles like a map of stars, faint by day and glowing at night
  vec3 cell = floor(vModelPosition * 62.0);
  float chance = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float freckle = step(0.93, chance) * smoothstep(0.45, 0.1, length(fract(vModelPosition * 62.0) - 0.5)) * (1.0 - belly);
  vec3 light = lightObject(surfaceColor, normal, viewDirection, 0.5);
  light += freckle * mix(vec3(0.35, 0.4, 0.5), vec3(0.4, 1.6, 2.2), uMoonShare);
  writeObject(light, viewDirection, 0.75);
}`

export const BIRD_VERTEX_SHADER = `
layout(location = 0) in vec3 aPosition;
uniform mat4 uViewProjection;
uniform mat4 uModel;
uniform float uFlap;
out vec3 vWorldPosition;
out vec3 vModelPosition;
void main() {
  vModelPosition = aPosition;
  vec3 flapped = aPosition;
  flapped.y += abs(aPosition.x) * uFlap * 0.55 + aPosition.x * aPosition.x * uFlap * 0.2;
  vWorldPosition = (uModel * vec4(flapped, 1.0)).xyz;
  gl_Position = uViewProjection * vec4(vWorldPosition, 1.0);
}`

export const BIRD_FRAGMENT_SHADER = `${OBJECT_FRAGMENT_START}
void main() {
  vec3 viewDirection = normalize(vWorldPosition - uEye);
  float isWingTip = smoothstep(0.85, 1.0, abs(vModelPosition.x));
  vec3 feathers = mix(vec3(0.85, 0.83, 0.82), vec3(0.05, 0.05, 0.08), isWingTip);
  writeObject(lightObject(feathers, facetNormal(viewDirection), viewDirection, 0.0) + feathers * uSunLight * 0.3, viewDirection, 0.6);
}`

export const FLAG_VERTEX_SHADER = `
layout(location = 0) in vec3 aPosition;
uniform mat4 uViewProjection;
uniform mat4 uModel;
uniform float uTime;
out vec3 vWorldPosition;
out vec3 vModelPosition;
void main() {
  vModelPosition = aPosition;
  float looseness = smoothstep(0.1, 1.5, aPosition.x);
  vec3 fluttered = aPosition;
  fluttered.z += sin(aPosition.x * 3.2 - uTime * 15.0) * 0.28 * looseness;
  vWorldPosition = (uModel * vec4(fluttered, 1.0)).xyz;
  gl_Position = uViewProjection * vec4(vWorldPosition, 1.0);
}`

export const FLAG_FRAGMENT_SHADER = `${OBJECT_FRAGMENT_START}
void main() {
  vec3 viewDirection = normalize(vWorldPosition - uEye);
  bool isPennant = vModelPosition.x > 0.08;
  vec3 surfaceColor = isPennant ? vec3(0.95, 0.07, 0.03) : vec3(0.85, 0.78, 0.66);
  // The warning must read at night too, so the pennant shines a little by itself
  vec3 light = lightObject(surfaceColor, facetNormal(viewDirection), viewDirection, 0.0);
  writeObject(light + surfaceColor * (isPennant ? 0.55 : 0.05), viewDirection, 0.5);
}`
