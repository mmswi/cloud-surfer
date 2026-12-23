// Endless music from four chords. Each sixteenth note is decided just before it plays, so the
// arrangement follows the ride: pads alone when slow, then plucks, bass and drums as speed builds,
// and an octave higher in flow.
import type { SoundOutput } from './synth.ts'
import { midiToFrequency, playNoiseBurst, playTone } from './synth.ts'

const SECONDS_PER_STEP = 60 / 92 / 4
const STEPS_PER_CHORD = 32
const SCHEDULE_AHEAD_SECONDS = 0.18

// Midi notes. D major throughout, so any light picked up is in key.
const CHORDS = [
  { bass: 38, notes: [62, 66, 69, 73, 76] },
  { bass: 35, notes: [59, 62, 66, 69, 73] },
  { bass: 43, notes: [59, 62, 66, 67, 74] },
  { bass: 33, notes: [57, 61, 64, 66, 71] },
] as const

const PLUCK_PATTERN = [0, 2, 4, 1, 3, 2, 4, 3] as const

export interface MusicMood {
  energy: number
  flowShare: number
}

export interface Music {
  schedule: (mood: MusicMood) => void
}

export const createMusic = (output: SoundOutput, noise: AudioBuffer): Music => {
  const { context } = output
  let nextStep = 0
  let nextStepTime = 0

  const playPad = (notes: readonly number[], startTime: number, { energy, flowShare }: MusicMood): void => {
    const duration = STEPS_PER_CHORD * SECONDS_PER_STEP
    const filter = context.createBiquadFilter()
    const envelope = context.createGain()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(420 + energy * 500 + flowShare * 1400, startTime)
    filter.frequency.linearRampToValueAtTime(700 + energy * 900 + flowShare * 2200, startTime + duration * 0.6)
    envelope.gain.setValueAtTime(0, startTime)
    envelope.gain.linearRampToValueAtTime(0.05, startTime + 1.1)
    envelope.gain.setValueAtTime(0.05, startTime + duration - 0.3)
    envelope.gain.linearRampToValueAtTime(0, startTime + duration + 1.2)
    filter.connect(envelope)
    envelope.connect(output.dry)
    envelope.connect(output.wet)
    for (const note of notes) {
      for (const detune of [-7, 6]) {
        const oscillator = context.createOscillator()
        oscillator.type = 'sawtooth'
        oscillator.frequency.value = midiToFrequency(note - 12)
        oscillator.detune.value = detune
        oscillator.connect(filter)
        oscillator.start(startTime)
        oscillator.stop(startTime + duration + 1.3)
      }
    }
  }

  const playStep = (step: number, startTime: number, mood: MusicMood): void => {
    const { energy, flowShare } = mood
    const chord = CHORDS[Math.floor(step / STEPS_PER_CHORD) % CHORDS.length]
    const stepInChord = step % STEPS_PER_CHORD
    if (stepInChord === 0) playPad(chord.notes, startTime, mood)

    const isEighth = step % 2 === 0
    const isPluckStep = isEighth || flowShare > 0.5
    const hasPluck = energy > 0.15 && isPluckStep && (step * 7) % 16 !== 6
    if (hasPluck) {
      const octave = flowShare > 0.5 ? 12 : 0
      const note = chord.notes[PLUCK_PATTERN[(isEighth ? step / 2 : step) % PLUCK_PATTERN.length]]
      playTone(output, {
        frequency: midiToFrequency(note + octave),
        type: 'triangle',
        startTime,
        duration: 0.42,
        volume: 0.035 + energy * 0.035,
        wetShare: 0.6,
      })
    }

    const isBassStep = [0, 6, 10, 16, 22, 28].includes(stepInChord)
    if (energy > 0.35 && isBassStep) {
      playTone(output, {
        frequency: midiToFrequency(chord.bass), type: 'triangle', startTime, duration: 0.5, volume: 0.17, wetShare: 0.05,
      })
    }

    const isKickStep = step % 8 === 0
    if (energy > 0.5 && isKickStep) {
      playTone(output, { frequency: 118, endFrequency: 42, startTime, duration: 0.24, volume: 0.3, wetShare: 0.03 })
    }
    const isShakerStep = step % 4 === 2 || (flowShare > 0.5 && isEighth)
    if (energy > 0.5 && isShakerStep) {
      playNoiseBurst(output, {
        noise, filterType: 'highpass', frequency: 7000, endFrequency: 9000, startTime, attack: 0.004, duration: 0.07, volume: 0.045,
      })
    }
  }

  return {
    schedule: (mood) => {
      // After a pause the clock has moved on; start again from now instead of rushing to catch up
      if (nextStepTime < context.currentTime) nextStepTime = context.currentTime + 0.05
      while (nextStepTime < context.currentTime + SCHEDULE_AHEAD_SECONDS) {
        playStep(nextStep, nextStepTime, mood)
        nextStep += 1
        nextStepTime += SECONDS_PER_STEP
      }
    },
  }
}
