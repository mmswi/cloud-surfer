// Light shared by everything solid. The sun is ahead of the camera, so most faces we see are in
// shade: the sky, the bright clouds below and a rim from the sun carry the shape.
export const OBJECT_LIGHT = `
vec3 lightObject(vec3 surfaceColor, vec3 normal, vec3 viewDirection, float gloss) {
  float facingSun = dot(normal, uLightDirection);
  float wrapped = clamp(facingSun * 0.6 + 0.4, 0.0, 1.0);
  vec3 fromSky = uAmbientFromSky * (0.62 + 0.38 * normal.y);
  vec3 fromClouds = (uSunLight * 0.5 + uAmbientFromSky * 0.35) * clamp(0.5 - normal.y * 0.5, 0.0, 1.0);
  vec3 towardCamera = -viewDirection * 0.45;
  float fill = clamp(dot(normal, normalize(towardCamera + vec3(0.0, 0.35, 0.0))), 0.0, 1.0);
  vec3 light = uSunLight * wrapped * wrapped * 1.7 + fromSky * 0.6 + fromClouds * 0.7 + (uAmbientFromSky + uSunLight) * fill * 0.16;

  float edge = pow(1.0 - clamp(dot(normal, -viewDirection), 0.0, 1.0), 3.0);
  float towardSun = clamp(dot(viewDirection, uLightDirection) * 0.7 + 0.3, 0.0, 1.0);
  vec3 rim = uSunLight * edge * towardSun * clamp(facingSun + 0.55, 0.0, 1.0) * 2.4;
  vec3 mirrored = reflect(viewDirection, normal);
  vec3 shine = uSunLight * pow(max(dot(mirrored, uLightDirection), 0.0), 40.0) * gloss * 3.0;
  shine += mix(uAmbientFromSky, uHorizon, 0.5) * edge * gloss * 0.6;
  return surfaceColor * light + rim * (0.35 + 0.65 * surfaceColor) + shine;
}
`
