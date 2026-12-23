import type { RunEvent } from '../game/run.ts'
import { RUN_EVENTS } from '../game/run.ts'
import { clamp } from '../math/scalar.ts'
import type { SurferEvent } from '../surfer/surfer.ts'
import { SURFER_EVENTS } from '../surfer/surfer.ts'
import type { Music } from './music.ts'
import { createMusic } from './music.ts'
import type { SoundOutput } from './synth.ts'
import { createNoiseBuffer, createReverb, midiToFrequency, playNoiseBurst, playTone } from './synth.ts'

const STORAGE_KEY = 'cloud-surfer.is-muted'
const MASTER_VOLUME = 0.8
const D_MAJOR_PENTATONIC = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95, 98] as const

export interface RideSound {
  isRiding: boolean
  speedShare: number
  carve: number
  isAirborne: boolean
  stormDarkness: number
  flowShare: number
}

export interface Sound {
  // Must be called from a key press or a click: browsers keep audio silent until then
  unlock: () => void
  // A hidden tab draws no frames, so nothing there would turn the wind and the storm down
  setAsleep: (isAsleep: boolean) => void
  toggle: () => boolean
  isOn: () => boolean
  follow: (ride: RideSound) => void
  playSurferEvents: (events: readonly SurferEvent[]) => void
  playRunEvents: (events: readonly RunEvent[]) => void
  playThunder: (closeness: number) => void
  playWhaleSong: () => void
}

interface NoiseLayer {
  filter: BiquadFilterNode
  volume: GainNode
}

interface Engine {
  output: SoundOutput
  master: GainNode
  noise: AudioBuffer
  wind: NoiseLayer
  hiss: NoiseLayer
  rumble: NoiseLayer
  music: Music
}

const createEngine = (): Engine => {
  const context = new AudioContext()
  const master = context.createGain()
  const limiter = context.createDynamicsCompressor()
  const reverb = createReverb(context)
  const reverbVolume = context.createGain()
  reverbVolume.gain.value = 0.3
  master.connect(limiter).connect(context.destination)
  reverb.connect(reverbVolume).connect(master)
  const noise = createNoiseBuffer(context)

  const createNoiseLayer = (filterType: BiquadFilterType, frequency: number): NoiseLayer => {
    const source = context.createBufferSource()
    const filter = context.createBiquadFilter()
    const volume = context.createGain()
    source.buffer = noise
    source.loop = true
    filter.type = filterType
    filter.frequency.value = frequency
    volume.gain.value = 0
    source.connect(filter).connect(volume).connect(master)
    source.start()
    return { filter, volume }
  }

  const output: SoundOutput = { context, dry: master, wet: reverb }
  return {
    output,
    master,
    noise,
    wind: createNoiseLayer('bandpass', 400),
    hiss: createNoiseLayer('bandpass', 2600),
    rumble: createNoiseLayer('lowpass', 90),
    music: createMusic(output, noise),
  }
}

const readIsMuted = (): boolean => {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export const createSound = (): Sound => {
  let engine: Engine | null = null
  let isMuted = readIsMuted()

  const glide = (parameter: AudioParam, value: number, seconds: number): void => {
    parameter.setTargetAtTime(value, engine!.output.context.currentTime, seconds)
  }

  return {
    unlock: () => {
      engine ??= createEngine()
      engine.master.gain.value = isMuted ? 0 : MASTER_VOLUME
      void engine.output.context.resume()
    },

    setAsleep: (isAsleep) => {
      if (!engine) return
      const { context } = engine.output
      void (isAsleep ? context.suspend() : context.resume())
    },

    isOn: () => !isMuted,

    toggle: () => {
      isMuted = !isMuted
      try {
        localStorage.setItem(STORAGE_KEY, String(isMuted))
      } catch {
        // Without storage the choice lasts until the page closes
      }
      if (engine) glide(engine.master.gain, isMuted ? 0 : MASTER_VOLUME, 0.05)
      return !isMuted
    },

    follow: ({ isRiding, speedShare, carve, isAirborne, stormDarkness, flowShare }) => {
      if (!engine) return
      const { wind, hiss, rumble, music } = engine
      const presence = isRiding ? 1 : 0.35
      glide(wind.volume.gain, (0.03 + speedShare * 0.16 + Number(isAirborne) * 0.05) * presence, 0.12)
      glide(wind.filter.frequency, 280 + speedShare * 900 + Number(isAirborne) * 260, 0.15)
      glide(hiss.volume.gain, isAirborne ? 0 : (0.015 + Math.abs(carve) * 0.12) * speedShare * presence, 0.05)
      glide(hiss.filter.frequency, 1800 + Math.abs(carve) * 1700, 0.08)
      glide(rumble.volume.gain, stormDarkness * 0.9 * presence, 0.3)
      music.schedule({ energy: isRiding ? clamp(0.25 + speedShare * 0.9, 0, 1) : 0.1, flowShare })
    },

    playSurferEvents: (events) => {
      if (!engine) return
      const { output, noise } = engine
      const startTime = output.context.currentTime
      for (const event of events) {
        if (event.type === SURFER_EVENTS.launched && event.isJump) {
          playNoiseBurst(output, {
            noise, filterType: 'bandpass', frequency: 500, endFrequency: 2600, startTime, duration: 0.28, volume: 0.2,
          })
        }
        if (event.type === SURFER_EVENTS.landed && event.airSeconds > 0.25) {
          const weight = clamp(event.impactSpeed / 14, 0.2, 1)
          playTone(output, { frequency: 130, endFrequency: 45, startTime, duration: 0.3, volume: 0.4 * weight, wetShare: 0.1 })
          playNoiseBurst(output, {
            noise, filterType: 'lowpass', frequency: 3200, endFrequency: 300, startTime, duration: 0.5, volume: 0.26 * weight,
          })
        }
        if (event.type === SURFER_EVENTS.crashed) {
          playTone(output, { frequency: 170, endFrequency: 35, type: 'triangle', startTime, duration: 0.5, volume: 0.5 })
          playNoiseBurst(output, {
            noise, filterType: 'lowpass', frequency: 1800, endFrequency: 120, startTime, duration: 0.8, volume: 0.45,
          })
        }
        if (event.type === SURFER_EVENTS.fell) {
          playTone(output, { frequency: 620, endFrequency: 70, startTime, duration: 1.8, volume: 0.16, wetShare: 0.9 })
        }
      }
    },

    playRunEvents: (events) => {
      if (!engine) return
      const { output, noise } = engine
      const startTime = output.context.currentTime
      const playChord = (notes: readonly number[], volume: number, gapSeconds: number): void =>
        notes.forEach((note, index) =>
          playTone(output, {
            frequency: midiToFrequency(note), type: 'triangle', startTime: startTime + index * gapSeconds, duration: 0.8, volume, wetShare: 0.8,
          }),
        )

      for (const event of events) {
        if (event.type === RUN_EVENTS.lightCollected) {
          const note = D_MAJOR_PENTATONIC[Math.min(event.streak - 1, D_MAJOR_PENTATONIC.length - 1)]
          playTone(output, { frequency: midiToFrequency(note), startTime, duration: 0.55, volume: 0.13, wetShare: 0.7 })
          playTone(output, { frequency: midiToFrequency(note + 12), startTime, duration: 0.25, volume: 0.05, wetShare: 0.7 })
        }
        if (event.type === RUN_EVENTS.haloCrossed) playChord([74, 78, 81, 86, 90], 0.11, 0.055)
        if (event.type === RUN_EVENTS.trickLanded) playChord([69, 74, 78], 0.12, 0.03)
        if (event.type === RUN_EVENTS.balloonBounced) {
          playTone(output, { frequency: 140, endFrequency: 560, startTime, duration: 0.4, volume: 0.3, wetShare: 0.3 })
        }
        if (event.type === RUN_EVENTS.passedRockClosely) playChord([81, 88], 0.09, 0.06)
        if (event.type === RUN_EVENTS.flowStarted) playChord([62, 66, 69, 74, 78, 81, 86], 0.12, 0.05)
        if (event.type === RUN_EVENTS.hitRock || event.type === RUN_EVENTS.brokeRock) {
          playTone(output, { frequency: 150, endFrequency: 32, type: 'square', startTime, duration: 0.35, volume: 0.24 })
          playNoiseBurst(output, {
            noise, filterType: 'lowpass', frequency: 2600, endFrequency: 100, startTime, duration: 0.7, volume: 0.5,
          })
        }
      }
    },

    playWhaleSong: () => {
      if (!engine) return
      const { output } = engine
      const { currentTime } = output.context
      const calls = [
        { frequency: 147, endFrequency: 294, delay: 0, duration: 1.7 },
        { frequency: 330, endFrequency: 185, delay: 1.3, duration: 2.2 },
      ]
      for (const { frequency, endFrequency, delay, duration } of calls) {
        playTone(output, {
          frequency, endFrequency, startTime: currentTime + delay, attack: 0.35, duration, volume: 0.16, wetShare: 1,
        })
      }
    },

    playThunder: (closeness) => {
      if (!engine) return
      const { output, noise } = engine
      // Light arrives before sound: the closer the storm, the shorter the wait
      const startTime = output.context.currentTime + (1 - clamp(closeness, 0, 1)) * 1.2
      playNoiseBurst(output, {
        noise, filterType: 'lowpass', frequency: 700, endFrequency: 50, startTime, attack: 0.03, duration: 2.6, volume: 0.35 + 0.4 * closeness,
      })
    },
  }
}
