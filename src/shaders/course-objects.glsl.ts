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
  vec3 light = (uSunGlow + vec3(0.25, 0.25, 0.2)) * (2.2 + 6.0 * runningLight) * (1.0 - uSpentShare * 0.85);
  writeObject(light, viewDirection, 0.4);
}`
