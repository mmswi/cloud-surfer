import { OBJECT_LIGHT } from './object-light.glsl.ts'
import { SKY_UNIFORMS } from './sky.glsl.ts'

// Order of the joints in uJoints; src/render/surfer-renderer.ts fills them in this order
export const JOINT_ORDER = [
  'hip', 'chest', 'head',
  'frontFoot', 'frontKnee', 'backFoot', 'backKnee',
  'frontShoulder', 'frontElbow', 'frontHand',
  'backShoulder', 'backElbow', 'backHand',
] as const

const JOINT_NAMES = JOINT_ORDER.map((joint, index) => `#define ${joint} uJoints[${index}]`).join('\n')

export const SURFER_VERTEX_SHADER = `
uniform mat4 uViewProjection;
uniform vec3 uFigureCenter;
uniform vec3 uCameraRight;
uniform vec3 uCameraUp;
uniform float uFigureRadius;
out vec3 vWorldPosition;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vWorldPosition = uFigureCenter
    + (normalize(uCameraRight) * corner.x + normalize(uCameraUp) * corner.y) * uFigureRadius * 1.15;
  gl_Position = uViewProjection * vec4(vWorldPosition, 1.0);
}`

// The rider is one distance function: limbs melt into each other instead of showing capsule joints.
export const SURFER_FRAGMENT_SHADER = `
in vec3 vWorldPosition;
layout(location = 0) out vec4 color;
layout(location = 1) out vec4 objectDistance;
uniform mat4 uViewProjection;
uniform vec3 uEye;
uniform vec3 uFigurePosition;
uniform vec3 uFigureCenter;
uniform float uFigureRadius;
uniform vec3 uBoardRight;
uniform vec3 uBoardUp;
uniform vec3 uBoardForward;
uniform float uFigureSize;
uniform float uGlow;
uniform vec3 uJoints[${JOINT_ORDER.length}];
${SKY_UNIFORMS}
${OBJECT_LIGHT}
${JOINT_NAMES}

const float TROUSERS = 1.0;
const float JACKET = 2.0;
const float SKIN = 3.0;
const float BEANIE = 4.0;
const float BOARD = 5.0;
const float BOOT = 6.0;
const float SCARF = 7.0;
const float POMPOM = 8.0;

float limb(vec3 position, vec3 start, vec3 end, float startRadius, float endRadius) {
  vec3 fromStart = position - start;
  vec3 bone = end - start;
  float along = clamp(dot(fromStart, bone) / dot(bone, bone), 0.0, 1.0);
  return length(fromStart - bone * along) - mix(startRadius, endRadius, along);
}

float blend(float left, float right, float amount) {
  float overlap = max(amount - abs(left - right), 0.0) / amount;
  return min(left, right) - overlap * overlap * amount * 0.25;
}

float boardDistance(vec3 position) {
  float along = position.z / 1.08;
  float width = 0.275 * sqrt(max(0.0, 1.0 - pow(abs(along), 2.6))) * (along < 0.0 ? 1.0 - 0.12 * along * along : 1.0);
  float noseLift = 0.2 * pow(max(along, 0.0), 3.2) + 0.08 * pow(max(-along, 0.0), 4.0);
  vec2 outside = vec2(abs(position.x) - width, abs(position.y - 0.02 - noseLift) - 0.018);
  float pastEnd = max(abs(position.z) - 1.08, 0.0);
  float slab = length(vec3(max(outside, 0.0), pastEnd)) + min(max(outside.x, outside.y), 0.0) - 0.018;
  float finOutside = max(abs(position.x) - 0.012, max(abs(position.z + 0.82 + position.y * 0.5) - 0.07, abs(position.y + 0.09) - 0.09));
  return min(slab, finOutside) * 0.75;
}

vec2 nearer(vec2 left, vec2 right) { return left.x < right.x ? left : right; }

vec2 figure(vec3 position) {
  vec3 hipFront = hip + vec3(0.0, 0.0, 0.075);
  vec3 hipBack = hip - vec3(0.0, 0.0, 0.075);
  float trousers = limb(position, hipFront, frontKnee, 0.118, 0.085);
  trousers = blend(trousers, limb(position, frontKnee, frontFoot, 0.085, 0.07), 0.05);
  trousers = blend(trousers, limb(position, hipBack, backKnee, 0.118, 0.085), 0.06);
  trousers = blend(trousers, limb(position, backKnee, backFoot, 0.085, 0.07), 0.05);

  float jacket = limb(position, hip + vec3(0.0, 0.07, 0.0), chest, 0.15, 0.175);
  jacket = blend(jacket, limb(position, frontShoulder, backShoulder, 0.095, 0.095), 0.09);
  jacket = blend(jacket, limb(position, frontShoulder, frontElbow, 0.078, 0.066), 0.05);
  jacket = blend(jacket, limb(position, frontElbow, frontHand, 0.066, 0.058), 0.03);
  jacket = blend(jacket, limb(position, backShoulder, backElbow, 0.078, 0.066), 0.05);
  jacket = blend(jacket, limb(position, backElbow, backHand, 0.066, 0.058), 0.03);

  float skin = min(length(position - frontHand) - 0.066, length(position - backHand) - 0.066);
  skin = min(skin, length((position - head) * vec3(1.0, 0.92, 1.0)) - 0.15);
  vec3 onHead = position - head - vec3(0.0, 0.035, 0.0);
  float beanie = max(length(onHead * vec3(1.0, 0.86, 1.0)) - 0.178, -onHead.y - 0.005);
  beanie = min(beanie, length(vec2(length(onHead.xz) - 0.168, onHead.y - 0.012)) - 0.03);
  float pompom = length(onHead - vec3(0.0, 0.235, -0.015)) - 0.066;
  vec3 onNeck = position - mix(chest, head, 0.52);
  float scarf = length(vec2(length(onNeck.xz) - 0.105, onNeck.y * 0.75)) - 0.062;

  float boots = limb(position, frontFoot + vec3(-0.05, 0.0, 0.0), frontFoot + vec3(0.13, -0.02, 0.02), 0.077, 0.062);
  boots = min(boots, limb(position, backFoot + vec3(-0.05, 0.0, 0.0), backFoot + vec3(0.13, -0.02, -0.02), 0.077, 0.062));

  vec2 nearest = nearer(vec2(trousers, TROUSERS), vec2(jacket, JACKET));
  nearest = nearer(nearest, vec2(skin, SKIN));
  nearest = nearer(nearest, vec2(beanie, BEANIE));
  nearest = nearer(nearest, vec2(pompom, POMPOM));
  nearest = nearer(nearest, vec2(scarf, SCARF));
  nearest = nearer(nearest, vec2(boots, BOOT));
  return nearer(nearest, vec2(boardDistance(position), BOARD));
}

vec3 figureNormal(vec3 position) {
  vec2 offset = vec2(0.004, -0.004);
  return normalize(
    offset.xyy * figure(position + offset.xyy).x + offset.yyx * figure(position + offset.yyx).x +
    offset.yxy * figure(position + offset.yxy).x + offset.xxx * figure(position + offset.xxx).x);
}

vec3 boardColor(vec3 position) {
  vec3 cream = vec3(0.92, 0.84, 0.7);
  vec3 coral = vec3(0.86, 0.13, 0.06);
  vec3 teal = vec3(0.02, 0.3, 0.36);
  float stripe = smoothstep(0.035, 0.03, abs(position.x)) + smoothstep(0.018, 0.014, abs(abs(position.x) - 0.075));
  vec3 paint = mix(cream, coral, clamp(stripe, 0.0, 1.0));
  paint = mix(paint, coral, smoothstep(0.62, 0.64, position.z + abs(position.x) * 0.6));
  paint = mix(paint, teal, smoothstep(-0.66, -0.68, position.z - abs(position.x) * 0.5));
  return paint;
}

vec3 materialColor(float material, vec3 position) {
  if (material == TROUSERS) return vec3(0.025, 0.05, 0.13);
  if (material == JACKET) {
    float stripe = smoothstep(0.03, 0.024, abs(dot(position - chest, normalize(vec3(0.0, 1.0, 0.0))) + 0.04));
    return mix(vec3(0.72, 0.13, 0.05), vec3(0.85, 0.74, 0.58), stripe);
  }
  if (material == SKIN) return vec3(0.62, 0.33, 0.2);
  if (material == BEANIE) {
    float knit = 0.85 + 0.15 * sin(atan(position.x - head.x, position.z - head.z) * 26.0);
    return vec3(0.02, 0.25, 0.32) * knit;
  }
  if (material == POMPOM) return vec3(0.95, 0.86, 0.7);
  if (material == SCARF) return vec3(0.86, 0.42, 0.04);
  if (material == BOOT) return vec3(0.2, 0.1, 0.06);
  return boardColor(position);
}

void main() {
  vec3 viewDirection = normalize(vWorldPosition - uEye);
  mat3 worldToBoard = transpose(mat3(uBoardRight, uBoardUp, uBoardForward));
  vec3 rayStart = worldToBoard * (uEye - uFigurePosition) / uFigureSize;
  vec3 rayDirection = worldToBoard * viewDirection;

  float centerDistance = distance(uEye, uFigureCenter);
  float travelled = max(centerDistance - uFigureRadius * 1.2, 0.05) / uFigureSize;
  float farthest = (centerDistance + uFigureRadius * 1.2) / uFigureSize;
  vec2 hit = vec2(1.0, 0.0);
  float closest = 1.0;
  for (int stepIndex = 0; stepIndex < 72; stepIndex++) {
    hit = figure(rayStart + rayDirection * travelled);
    closest = min(closest, hit.x);
    if (hit.x < 0.0015 || travelled > farthest) break;
    travelled += hit.x;
  }
  if (hit.x > 0.006) discard;

  vec3 position = rayStart + rayDirection * travelled;
  vec3 boardNormal = figureNormal(position);
  vec3 worldNormal = uBoardRight * boardNormal.x + uBoardUp * boardNormal.y + uBoardForward * boardNormal.z;
  float gloss = hit.y == BOARD ? 0.7 : 0.06;
  float underBody = hit.y == BOARD ? 1.0 : clamp(0.55 + figure(position + boardNormal * 0.12).x * 4.0, 0.0, 1.0);
  color = vec4(lightObject(materialColor(hit.y, position), worldNormal, viewDirection, gloss) * underBody, 1.0);
  color.rgb += uGlow * uSunGlow * (0.25 + 1.5 * pow(1.0 - clamp(dot(worldNormal, -viewDirection), 0.0, 1.0), 2.0));

  float worldDistance = travelled * uFigureSize;
  objectDistance = vec4(worldDistance, 0.0, 0.0, 1.0);
  vec4 clip = uViewProjection * vec4(uEye + viewDirection * worldDistance, 1.0);
  gl_FragDepth = clip.z / clip.w * 0.5 + 0.5;
}`

export const SCARF_VERTEX_SHADER = `
layout(location = 0) in vec4 aPointAndSide;
layout(location = 1) in vec3 aTangent;
uniform mat4 uViewProjection;
uniform vec3 uEye;
out vec3 vWorldPosition;
out vec3 vNormal;
out float vAlong;
void main() {
  float side = sign(aPointAndSide.w);
  vAlong = abs(aPointAndSide.w) - 1.0;
  vec3 towardEye = normalize(uEye - aPointAndSide.xyz);
  vec3 across = normalize(cross(aTangent, towardEye));
  float halfWidth = mix(0.05, 0.1, smoothstep(0.0, 0.6, vAlong));
  vWorldPosition = aPointAndSide.xyz + across * side * halfWidth;
  vNormal = normalize(towardEye + across * side * 0.7 + vec3(0.0, 0.4, 0.0));
  gl_Position = uViewProjection * vec4(vWorldPosition, 1.0);
}`

export const SCARF_FRAGMENT_SHADER = `
in vec3 vWorldPosition;
in vec3 vNormal;
in float vAlong;
layout(location = 0) out vec4 color;
layout(location = 1) out vec4 objectDistance;
uniform vec3 uEye;
uniform float uGlow;
${SKY_UNIFORMS}
${OBJECT_LIGHT}
void main() {
  vec3 viewDirection = normalize(vWorldPosition - uEye);
  float isStripe = step(0.72, vAlong) * step(fract(vAlong * 12.0), 0.45);
  vec3 cloth = mix(vec3(0.86, 0.4, 0.04), vec3(0.86, 0.12, 0.05), isStripe);
  vec3 throughCloth = uSunLight * cloth * 0.3;
  color = vec4(lightObject(cloth, normalize(vNormal), viewDirection, 0.0) + throughCloth + uGlow * uSunGlow * 0.6, 1.0);
  objectDistance = vec4(distance(vWorldPosition, uEye), 0.0, 0.0, 1.0);
}`
