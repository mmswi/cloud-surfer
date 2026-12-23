import { approach } from '../math/scalar.ts'

const STRIKES_PER_SECOND = 0.8
const FADE_RATE = 9
// Flashing more than three times a second can trigger seizures
const SHORTEST_SECONDS_BETWEEN_STRIKES = 0.5

export interface LightningStep {
  isStriking: boolean
  // 1 at the moment of a strike under a close storm, fading to 0
  flash: number
}

export interface Lightning {
  step: (stormDarkness: number, seconds: number) => LightningStep
}

export const createLightning = (random: () => number = Math.random): Lightning => {
  let flash = 0
  let secondsSinceStrike = Infinity

  return {
    step: (stormDarkness, seconds) => {
      secondsSinceStrike += seconds
      const hasRested = secondsSinceStrike >= SHORTEST_SECONDS_BETWEEN_STRIKES
      const isStriking = hasRested && random() < stormDarkness * seconds * STRIKES_PER_SECOND
      if (isStriking) secondsSinceStrike = 0
      flash = isStriking ? stormDarkness : approach(flash, 0, FADE_RATE, seconds)
      return { isStriking, flash }
    },
  }
}
