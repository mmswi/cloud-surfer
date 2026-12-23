export const SKY_UNIFORMS = `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uSunGlow;
uniform vec3 uSunLight;
uniform vec3 uAmbientFromSky;
uniform vec3 uAmbientInShade;
uniform vec3 uSeaBelow;
uniform vec3 uSunDirection;
uniform vec3 uLightDirection;
`

// The sky without its sun disc and clouds. Distance fog fades to this, so far clouds melt into the
// exact colour behind them.
export const SKY_HAZE = `
vec3 skyHaze(vec3 direction) {
  float height = max(direction.y, 0.0);
  float towardSun = max(dot(direction, uSunDirection), 0.0);
  vec3 haze = mix(uHorizon, uZenith, 1.0 - exp(-height * 3.6));
  haze += uSunGlow * (0.22 * pow(towardSun, 5.0) + 0.55 * pow(towardSun, 48.0));
  return haze;
}
`
