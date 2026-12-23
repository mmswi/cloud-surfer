import { describe, expect, test } from 'bun:test'
import { createLightning } from '../src/effects/lightning.ts'

const FRAME_SECONDS = 1 / 60

const findStrikeTimes = (stormDarkness: number, seconds: number, random: () => number): number[] => {
  const lightning = createLightning(random)
  const times: number[] = []
  for (let time = 0; time < seconds; time += FRAME_SECONDS) {
    if (lightning.step(stormDarkness, FRAME_SECONDS).isStriking) times.push(time)
  }
  return times
}

describe('lightning', () => {
  // More than three flashes in a second can trigger seizures (WCAG 2.3.1)
  test('never flashes more than three times in any second, however the dice fall', () => {
    const times = findStrikeTimes(1.25, 20, () => 0)

    const flashesInSecondFrom = times.map((start) => times.filter((time) => time >= start && time < start + 1).length)
    expect(times.length).toBeGreaterThan(10)
    expect(Math.max(...flashesInSecondFrom)).toBeLessThanOrEqual(3)
  })

  test('stays away while the storm is far', () => {
    expect(findStrikeTimes(0, 20, () => 0)).toHaveLength(0)
  })

  test('fades after a strike', () => {
    const lightning = createLightning(() => 0)
    const strike = lightning.step(1, FRAME_SECONDS)
    const later = lightning.step(0, 0.3)

    expect(strike.flash).toBe(1)
    expect(later.flash).toBeLessThan(0.1)
  })
})
