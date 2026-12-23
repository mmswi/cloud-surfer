import { describe, expect, test } from 'bun:test'
import type { ResolutionControl } from '../src/render/resolution-control.ts'
import { createResolutionControl } from '../src/render/resolution-control.ts'

const FRAME_AT_60_HZ = 1 / 60

// Draws for a while on a machine whose frame time depends on the resolution share it is given
const draw = (control: ResolutionControl, seconds: number, frameSecondsAt: (share: number) => number): number => {
  let share = control.measure(FRAME_AT_60_HZ)
  for (let elapsed = 0; elapsed < seconds; ) {
    const frameSeconds = frameSecondsAt(share)
    elapsed += frameSeconds
    share = control.measure(frameSeconds)
  }
  return share
}

describe('resolution control', () => {
  test('keeps full resolution on a machine that holds 60 frames a second', () => {
    expect(draw(createResolutionControl(), 20, () => FRAME_AT_60_HZ)).toBe(1)
  })

  test('ignores the slow frames of a page that is still starting', () => {
    expect(draw(createResolutionControl(), 1.2, () => 0.06)).toBe(1)
  })

  test('settles where a slow machine reaches 60 frames a second', () => {
    const slowMachine = (share: number): number => Math.max(FRAME_AT_60_HZ, 0.034 * share * share)
    const share = draw(createResolutionControl(), 6, slowMachine)

    expect(share).toBeLessThan(0.78)
    expect(slowMachine(share)).toBeLessThan(1 / 50)
  })

  test('returns to full resolution after a short slowdown', () => {
    const control = createResolutionControl()
    expect(draw(control, 3, () => 0.04)).toBeLessThan(1)
    expect(draw(control, 60, () => FRAME_AT_60_HZ)).toBe(1)
  })

  test('keeps full resolution when the screen itself is limited to 30 frames a second', () => {
    expect(draw(createResolutionControl(), 40, () => 1 / 30)).toBe(1)
  })
})
