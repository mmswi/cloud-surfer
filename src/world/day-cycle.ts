// The time of day depends on the distance ridden, not on the clock: seeing the night is something you
// earn. Between two moments every number of the palette moves in a straight line.
import { lerp } from '../math/scalar.ts'
import type { Color, SkyPalette } from './sky-palette.ts'
import { GOLDEN_HOUR } from './sky-palette.ts'

const NO_NIGHT = { starShare: 0, auroraShare: 0, moonShare: 0 } as const

const ROSE_DUSK: SkyPalette = {
  zenith: [0.1, 0.12, 0.4],
  horizon: [1.0, 0.36, 0.3],
  sunGlow: [1.0, 0.3, 0.2],
  sunLight: [1.1, 0.42, 0.3],
  ambientFromSky: [0.36, 0.32, 0.74],
  ambientInShade: [0.14, 0.11, 0.42],
  seaBelow: [0.03, 0.04, 0.15],
  sunElevationDegrees: 6,
  sunAzimuthDegrees: 11,
  ...NO_NIGHT,
}

const AFTERGLOW: SkyPalette = {
  zenith: [0.03, 0.045, 0.2],
  horizon: [0.4, 0.15, 0.3],
  sunGlow: [0.4, 0.1, 0.2],
  sunLight: [0.34, 0.2, 0.42],
  ambientFromSky: [0.2, 0.2, 0.52],
  ambientInShade: [0.06, 0.06, 0.26],
  seaBelow: [0.01, 0.02, 0.08],
  sunElevationDegrees: -5,
  sunAzimuthDegrees: 11,
  starShare: 0.5,
  auroraShare: 0,
  moonShare: 0,
}

const NIGHT: SkyPalette = {
  zenith: [0.008, 0.02, 0.08],
  horizon: [0.05, 0.13, 0.25],
  sunGlow: [0.1, 0.17, 0.3],
  sunLight: [0.27, 0.4, 0.72],
  ambientFromSky: [0.08, 0.13, 0.36],
  ambientInShade: [0.03, 0.045, 0.18],
  seaBelow: [0.004, 0.012, 0.04],
  sunElevationDegrees: 17,
  sunAzimuthDegrees: -13,
  starShare: 1,
  auroraShare: 1,
  moonShare: 1,
}

const BEFORE_DAWN: SkyPalette = {
  zenith: [0.03, 0.07, 0.24],
  horizon: [0.4, 0.27, 0.42],
  sunGlow: [0.42, 0.2, 0.26],
  sunLight: [0.36, 0.3, 0.5],
  ambientFromSky: [0.2, 0.26, 0.56],
  ambientInShade: [0.07, 0.08, 0.3],
  seaBelow: [0.01, 0.03, 0.1],
  sunElevationDegrees: -5,
  sunAzimuthDegrees: 12,
  starShare: 0.35,
  auroraShare: 0,
  moonShare: 0,
}

const DAWN: SkyPalette = {
  zenith: [0.13, 0.3, 0.6],
  horizon: [1.0, 0.62, 0.56],
  sunGlow: [1.0, 0.5, 0.4],
  sunLight: [1.05, 0.66, 0.52],
  ambientFromSky: [0.38, 0.5, 0.88],
  ambientInShade: [0.16, 0.2, 0.52],
  seaBelow: [0.02, 0.1, 0.2],
  sunElevationDegrees: 8,
  sunAzimuthDegrees: 12,
  ...NO_NIGHT,
}

const HIGH_BLUE: SkyPalette = {
  zenith: [0.05, 0.22, 0.66],
  horizon: [0.5, 0.72, 0.95],
  sunGlow: [0.5, 0.45, 0.32],
  sunLight: [1.02, 0.86, 0.64],
  ambientFromSky: [0.26, 0.48, 1.0],
  ambientInShade: [0.06, 0.19, 0.62],
  seaBelow: [0.01, 0.14, 0.26],
  sunElevationDegrees: 26,
  sunAzimuthDegrees: 20,
  ...NO_NIGHT,
}

interface Moment {
  distance: number
  sky: SkyPalette
}

// The light swings between the sun's place and the moon's in the fifty metres it spends hidden
const MOON_AZIMUTH = NIGHT.sunAzimuthDegrees
const DAY: readonly Moment[] = [
  { distance: 0, sky: GOLDEN_HOUR },
  { distance: 800, sky: GOLDEN_HOUR },
  { distance: 1700, sky: ROSE_DUSK },
  { distance: 2300, sky: AFTERGLOW },
  { distance: 2350, sky: { ...AFTERGLOW, sunAzimuthDegrees: MOON_AZIMUTH, moonShare: 1 } },
  { distance: 3000, sky: NIGHT },
  { distance: 4400, sky: NIGHT },
  { distance: 5000, sky: { ...BEFORE_DAWN, sunAzimuthDegrees: MOON_AZIMUTH, moonShare: 1 } },
  { distance: 5050, sky: BEFORE_DAWN },
  { distance: 5700, sky: DAWN },
  { distance: 6900, sky: HIGH_BLUE },
  { distance: 7600, sky: HIGH_BLUE },
  { distance: 8600, sky: GOLDEN_HOUR },
]

export const DAY_LENGTH = DAY[DAY.length - 1].distance

const mixColors = (from: Color, to: Color, share: number): Color => [
  lerp(from[0], to[0], share),
  lerp(from[1], to[1], share),
  lerp(from[2], to[2], share),
]

const mixSkies = (from: SkyPalette, to: SkyPalette, share: number): SkyPalette => ({
  zenith: mixColors(from.zenith, to.zenith, share),
  horizon: mixColors(from.horizon, to.horizon, share),
  sunGlow: mixColors(from.sunGlow, to.sunGlow, share),
  sunLight: mixColors(from.sunLight, to.sunLight, share),
  ambientFromSky: mixColors(from.ambientFromSky, to.ambientFromSky, share),
  ambientInShade: mixColors(from.ambientInShade, to.ambientInShade, share),
  seaBelow: mixColors(from.seaBelow, to.seaBelow, share),
  sunElevationDegrees: lerp(from.sunElevationDegrees, to.sunElevationDegrees, share),
  sunAzimuthDegrees: lerp(from.sunAzimuthDegrees, to.sunAzimuthDegrees, share),
  starShare: lerp(from.starShare, to.starShare, share),
  auroraShare: lerp(from.auroraShare, to.auroraShare, share),
  moonShare: lerp(from.moonShare, to.moonShare, share),
})

export const findSkyAt = (distance: number): SkyPalette => {
  const distanceInDay = distance % DAY_LENGTH
  const nextIndex = DAY.findIndex((moment) => moment.distance > distanceInDay)
  const previous = DAY[nextIndex - 1]
  const next = DAY[nextIndex]
  return mixSkies(previous.sky, next.sky, (distanceInDay - previous.distance) / (next.distance - previous.distance))
}
