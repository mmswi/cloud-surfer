import type { UniformValue } from '../webgl/program.ts'

export type Color = readonly [number, number, number]

// Colours are linear light, not sRGB, and may go above 1: the final pass tone-maps them.
export interface SkyPalette {
  zenith: Color
  horizon: Color
  sunGlow: Color
  sunLight: Color
  ambientFromSky: Color
  ambientInShade: Color
  seaBelow: Color
  sunElevationDegrees: number
  sunAzimuthDegrees: number
  starShare: number
  auroraShare: number
  // 0 draws the sun's disc, 1 the moon's
  moonShare: number
}

export const GOLDEN_HOUR: SkyPalette = {
  zenith: [0.09, 0.24, 0.55],
  horizon: [0.95, 0.56, 0.34],
  sunGlow: [1.0, 0.6, 0.28],
  sunLight: [1.08, 0.6, 0.29],
  ambientFromSky: [0.34, 0.45, 0.82],
  ambientInShade: [0.13, 0.16, 0.46],
  seaBelow: [0.02, 0.09, 0.2],
  sunElevationDegrees: 13,
  sunAzimuthDegrees: 16,
  starShare: 0,
  auroraShare: 0,
  moonShare: 0,
}

// Clouds are lit from a little higher than the drawn sun. At the true angle every swell would shade
// the next one and the canyon floor would be flat blue.
const LIGHT_LIFT_DEGREES = 14

const directionFromAngles = (azimuthDegrees: number, elevationDegrees: number): Color => {
  const azimuth = (azimuthDegrees * Math.PI) / 180
  const elevation = (elevationDegrees * Math.PI) / 180
  return [
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    Math.cos(azimuth) * Math.cos(elevation),
  ]
}

export const findSunDirection = (palette: SkyPalette): Color =>
  directionFromAngles(palette.sunAzimuthDegrees, palette.sunElevationDegrees)

export const toSkyUniforms = (palette: SkyPalette): Record<string, UniformValue> => ({
  uZenith: palette.zenith,
  uHorizon: palette.horizon,
  uSunGlow: palette.sunGlow,
  uSunLight: palette.sunLight,
  uAmbientFromSky: palette.ambientFromSky,
  uAmbientInShade: palette.ambientInShade,
  uSeaBelow: palette.seaBelow,
  uStarShare: palette.starShare,
  uAuroraShare: palette.auroraShare,
  uMoonShare: palette.moonShare,
  uSunDirection: findSunDirection(palette),
  uLightDirection: directionFromAngles(
    palette.sunAzimuthDegrees,
    palette.sunElevationDegrees + LIGHT_LIFT_DEGREES,
  ),
})
