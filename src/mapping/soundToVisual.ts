import type { AudioFeatures } from '../audio/analyser'
import { paletteHue, type Palette } from './palettes'

/**
 * The visual parameters every render mode consumes. This is the single
 * contract between "what the audio is doing" and "what the screen shows",
 * so modes stay decoupled from the raw FFT.
 */
export interface VisualParams {
  /** Primary hue, degrees 0..360 */
  hue: number
  /** Secondary/accent hue, degrees 0..360 */
  accentHue: number
  /** Color saturation 0..1 */
  saturation: number
  /** Scene brightness 0..1 (drives lightness / global alpha) */
  brightness: number
  /** Overall motion energy 0..1 — how fast/large things move */
  energy: number
  /** Low-band intensity 0..1 (scale pulses, background swell) */
  bass: number
  /** Mid-band intensity 0..1 */
  mid: number
  /** High-band intensity 0..1 (particle density, sharp detail) */
  treble: number
  /** Decaying beat envelope 0..1 — spikes on onset, falls smoothly */
  beat: number
  /** True on the exact onset frame (for discrete triggers) */
  onset: boolean
  /** Onset strength on the trigger frame, 0..1 */
  onsetStrength: number
  /** Passthrough to raw spectrum for modes that draw it directly */
  features: AudioFeatures
}

/**
 * Stateful mapper: smooths noisy per-frame features and maintains the
 * decaying beat envelope so downstream modes get stable, expressive params.
 */
export class SoundToVisual {
  private smoothBass = 0
  private smoothMid = 0
  private smoothTreble = 0
  private smoothCentroid = 0.4
  private smoothRms = 0
  private hue = 200
  private beatEnv = 0
  private readonly params: VisualParams

  constructor(private palette: Palette) {
    this.params = {
      hue: 200,
      accentHue: 240,
      saturation: palette.saturation,
      brightness: 0,
      energy: 0,
      bass: 0,
      mid: 0,
      treble: 0,
      beat: 0,
      onset: false,
      onsetStrength: 0,
      features: undefined as unknown as AudioFeatures,
    }
  }

  setPalette(p: Palette): void {
    this.palette = p
  }

  /** dt is seconds since last frame; used for frame-rate-independent decay. */
  update(f: AudioFeatures, dt: number): VisualParams {
    // Attack fast, release slow — visuals feel responsive on hits but don't jitter.
    this.smoothBass = attackRelease(this.smoothBass, f.bass, 0.5, 0.12, dt)
    this.smoothMid = attackRelease(this.smoothMid, f.mid, 0.45, 0.14, dt)
    this.smoothTreble = attackRelease(this.smoothTreble, f.treble, 0.6, 0.2, dt)
    this.smoothRms = attackRelease(this.smoothRms, f.rms, 0.5, 0.12, dt)
    this.smoothCentroid += (f.centroid - this.smoothCentroid) * Math.min(1, dt * 6)

    // Beat envelope: jump to onset strength, then exponential decay (~350ms).
    if (f.onset) this.beatEnv = Math.max(this.beatEnv, 0.4 + f.onsetStrength * 0.6)
    this.beatEnv *= Math.exp(-dt / 0.18)

    // Hue: centroid picks the palette anchor; bass slowly rotates it so the
    // scene drifts in color over time rather than sitting on one hue.
    const anchor = paletteHue(this.palette, this.smoothCentroid)
    this.hue += (angleDelta(this.hue, anchor) * Math.min(1, dt * 2))
    this.hue = (this.hue + this.smoothBass * dt * 30 + 360) % 360

    const p = this.params
    p.hue = this.hue
    p.accentHue = (this.hue + this.palette.accentShift + 360) % 360
    p.saturation = clamp01(this.palette.saturation + this.smoothTreble * 0.15)
    p.brightness = clamp01(0.18 + this.smoothRms * 0.9 + this.beatEnv * 0.2)
    p.energy = clamp01(this.smoothRms * 0.7 + this.smoothMid * 0.3)
    p.bass = this.smoothBass
    p.mid = this.smoothMid
    p.treble = this.smoothTreble
    p.beat = this.beatEnv
    p.onset = f.onset
    p.onsetStrength = f.onsetStrength
    p.features = f
    return p
  }
}

function attackRelease(
  current: number,
  target: number,
  attack: number,
  release: number,
  dt: number,
): number {
  const rate = target > current ? attack : release
  return current + (target - current) * Math.min(1, dt / Math.max(rate, 1e-3))
}

function angleDelta(from: number, to: number): number {
  return ((to - from + 540) % 360) - 180
}

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x
}
