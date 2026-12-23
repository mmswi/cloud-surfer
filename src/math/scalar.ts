export const clamp = (value: number, lowest: number, highest: number): number =>
  Math.min(highest, Math.max(lowest, value))

export const lerp = (from: number, to: number, amount: number): number => from + (to - from) * amount

export const smoothstep = (start: number, end: number, value: number): number => {
  const progress = clamp((value - start) / (end - start), 0, 1)
  return progress * progress * (3 - 2 * progress)
}

// Moves toward the target by the same fraction per second at any frame rate, so the camera and the
// lean feel identical at 60 and 144 Hz.
export const approach = (value: number, target: number, ratePerSecond: number, seconds: number): number =>
  lerp(target, value, Math.exp(-ratePerSecond * seconds))
