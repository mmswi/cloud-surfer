export interface SoundOutput {
  context: AudioContext
  // Straight to the speakers
  dry: AudioNode
  // Through the reverb
  wet: AudioNode
}

const REVERB_SECONDS = 3.2

const fillNoise = (context: AudioContext, seconds: number, shapeAt: (share: number) => number): AudioBuffer => {
  const frameCount = Math.floor(context.sampleRate * seconds)
  const buffer = context.createBuffer(2, frameCount, context.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const samples = buffer.getChannelData(channel)
    for (let frame = 0; frame < frameCount; frame++) {
      samples[frame] = (Math.random() * 2 - 1) * shapeAt(frame / frameCount)
    }
  }
  return buffer
}

export const createNoiseBuffer = (context: AudioContext): AudioBuffer => fillNoise(context, 3, () => 1)

// A room made of noise that dies away: open and long, like the sky
export const createReverb = (context: AudioContext): ConvolverNode => {
  const reverb = context.createConvolver()
  reverb.buffer = fillNoise(context, REVERB_SECONDS, (share) => (1 - share) ** 3.2)
  return reverb
}

export const midiToFrequency = (note: number): number => 440 * 2 ** ((note - 69) / 12)

interface ToneOptions {
  frequency: number
  endFrequency?: number
  type?: OscillatorType
  startTime: number
  attack?: number
  duration: number
  volume: number
  wetShare?: number
}

export const playTone = (
  { context, dry, wet }: SoundOutput,
  { frequency, endFrequency, type = 'sine', startTime, attack = 0.005, duration, volume, wetShare = 0.4 }: ToneOptions,
): void => {
  const oscillator = context.createOscillator()
  const envelope = context.createGain()
  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, startTime)
  if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, startTime + duration)
  envelope.gain.setValueAtTime(0, startTime)
  envelope.gain.linearRampToValueAtTime(volume, startTime + attack)
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)

  const wetSend = context.createGain()
  wetSend.gain.value = wetShare
  oscillator.connect(envelope)
  envelope.connect(dry)
  envelope.connect(wetSend).connect(wet)
  oscillator.start(startTime)
  oscillator.stop(startTime + duration + 0.05)
}

interface NoiseBurstOptions {
  noise: AudioBuffer
  filterType: BiquadFilterType
  frequency: number
  endFrequency: number
  startTime: number
  attack?: number
  duration: number
  volume: number
}

export const playNoiseBurst = (
  { context, dry, wet }: SoundOutput,
  { noise, filterType, frequency, endFrequency, startTime, attack = 0.01, duration, volume }: NoiseBurstOptions,
): void => {
  const source = context.createBufferSource()
  const filter = context.createBiquadFilter()
  const envelope = context.createGain()
  source.buffer = noise
  source.loop = true
  filter.type = filterType
  filter.frequency.setValueAtTime(frequency, startTime)
  filter.frequency.exponentialRampToValueAtTime(endFrequency, startTime + duration)
  envelope.gain.setValueAtTime(0, startTime)
  envelope.gain.linearRampToValueAtTime(volume, startTime + attack)
  envelope.gain.exponentialRampToValueAtTime(0.0001, startTime + duration)
  source.connect(filter).connect(envelope)
  envelope.connect(dry)
  envelope.connect(wet)
  source.start(startTime, Math.random() * 2)
  source.stop(startTime + duration + 0.05)
}
