// Chooses how much of the full resolution to draw at, from measured frame times. A browser never
// shows a frame faster than the screen refreshes, so spare GPU time cannot be seen: the only way to
// learn that a larger picture fits is to try it.
const SLOW_FRAME_SECONDS = 1 / 49
// Measured in time, not in frames, so the slowest machines do not wait the longest for help
const ROUND_SECONDS = 0.75
// The first frames are slow on any machine: the GPU driver is still compiling the shaders
const WARM_UP_SECONDS = 1.5
const LOWEST_SHARE = 0.45
const STEP_DOWN = 0.85
const FAST_ROUNDS_BEFORE_FIRST_STEP_UP = 5
// Below this gain the smaller picture did not help, so the GPU is not what holds the frames back
const LEAST_USEFUL_GAIN = 0.1

export interface ResolutionControl {
  // Takes the time of every frame, returns the share of full resolution for the next one
  measure: (frameSeconds: number) => number
}

export const createResolutionControl = (): ResolutionControl => {
  let share = 1
  let warmUpSecondsLeft = WARM_UP_SECONDS
  let framesInRound = 0
  let secondsInRound = 0
  let fastRounds = 0
  let fastRoundsBeforeStepUp = FAST_ROUNDS_BEFORE_FIRST_STEP_UP
  let averageAtFullResolution = 0
  let isLimitedByScreen = false

  const chooseShare = (averageFrameSeconds: number): void => {
    if (share === 1) averageAtFullResolution = averageFrameSeconds

    const isSlow = averageFrameSeconds > SLOW_FRAME_SECONDS
    if (!isSlow) {
      fastRounds += 1
      if (fastRounds < fastRoundsBeforeStepUp) return
      fastRounds = 0
      share = Math.min(1, share / STEP_DOWN)
      return
    }

    fastRounds = 0
    if (share > LOWEST_SHARE) {
      share = Math.max(LOWEST_SHARE, share * STEP_DOWN)
      // Each failed attempt doubles the wait, or the picture would keep switching between two sizes
      fastRoundsBeforeStepUp *= 2
      return
    }
    // A phone in low power mode shows 30 frames a second whatever is drawn
    isLimitedByScreen = averageFrameSeconds > averageAtFullResolution * (1 - LEAST_USEFUL_GAIN)
    if (isLimitedByScreen) share = 1
  }

  return {
    measure: (frameSeconds) => {
      if (isLimitedByScreen) return share
      if (warmUpSecondsLeft > 0) {
        warmUpSecondsLeft -= frameSeconds
        return share
      }
      framesInRound += 1
      secondsInRound += frameSeconds
      if (secondsInRound < ROUND_SECONDS) return share

      chooseShare(secondsInRound / framesInRound)
      framesInRound = 0
      secondsInRound = 0
      return share
    },
  }
}
