/** Per-frame audio features extracted from the shared AnalyserNode. */
export interface AudioFeatures {
  /** Overall loudness (RMS of the waveform), 0..1 */
  rms: number
  /** Energy in the 20-250 Hz band, 0..1 */
  bass: number
  /** Energy in the 250-2000 Hz band, 0..1 */
  mid: number
  /** Energy in the 2-9 kHz band, 0..1 */
  treble: number
  /** Normalized spectral centroid: 0 = dark/dull sound, 1 = bright/sharp */
  centroid: number
  /** True only on the frame an onset (beat/attack) is detected */
  onset: boolean
  /** Strength of the onset on its trigger frame, 0..1 */
  onsetStrength: number
  /** Hz covered by each spectrum bin */
  binHz: number
  /** Raw byte spectrum — shared buffer, treat as read-only */
  spectrum: Uint8Array
  /** Raw time-domain samples — shared buffer, treat as read-only */
  waveform: Float32Array
}

const BASS_RANGE: readonly [number, number] = [20, 250]
const MID_RANGE: readonly [number, number] = [250, 2000]
const TREBLE_RANGE: readonly [number, number] = [2000, 9000]

// Byte-spectrum averages run low in the upper bands for typical music, so
// each band gets its own gain before clamping to 0..1.
const BASS_GAIN = 1.1
const MID_GAIN = 1.5
const TREBLE_GAIN = 2.2

// Onset detection: current energy must beat the recent average by this
// factor (plus an absolute floor so the noise floor never triggers).
const ONSET_HISTORY = 43 // ~0.7 s at 60 fps
const ONSET_FACTOR = 1.4
const ONSET_FLOOR = 0.015
const ONSET_COOLDOWN_MS = 110

export class FeatureExtractor {
  private readonly analyser: AnalyserNode
  private readonly freq: Uint8Array<ArrayBuffer>
  private readonly wave: Float32Array<ArrayBuffer>
  private readonly history = new Float32Array(ONSET_HISTORY)
  private historyIndex = 0
  private historyFilled = 0
  private lastOnsetAt = -Infinity
  private lastCentroid = 0.4
  private readonly features: AudioFeatures

  constructor(analyser: AnalyserNode) {
    this.analyser = analyser
    this.freq = new Uint8Array(analyser.frequencyBinCount)
    this.wave = new Float32Array(analyser.fftSize)
    this.features = {
      rms: 0,
      bass: 0,
      mid: 0,
      treble: 0,
      centroid: this.lastCentroid,
      onset: false,
      onsetStrength: 0,
      binHz: analyser.context.sampleRate / analyser.fftSize,
      spectrum: this.freq,
      waveform: this.wave,
    }
  }

  /** Read the analyser and refresh the (shared) features object. */
  update(nowMs: number): AudioFeatures {
    this.analyser.getByteFrequencyData(this.freq)
    this.analyser.getFloatTimeDomainData(this.wave)
    const f = this.features

    let sumSq = 0
    for (let i = 0; i < this.wave.length; i++) sumSq += this.wave[i] * this.wave[i]
    f.rms = Math.min(1, Math.sqrt(sumSq / this.wave.length) * 2.5)

    f.bass = Math.min(1, this.bandEnergy(BASS_RANGE) * BASS_GAIN)
    f.mid = Math.min(1, this.bandEnergy(MID_RANGE) * MID_GAIN)
    f.treble = Math.min(1, this.bandEnergy(TREBLE_RANGE) * TREBLE_GAIN)
    f.centroid = this.spectralCentroid()

    // Energy-based onset detection, weighted toward the low end where kicks
    // and snares live: trigger when energy jumps above its recent average.
    const energy = 0.6 * f.bass + 0.4 * f.rms
    const mean = this.historyMean()
    const threshold = mean * ONSET_FACTOR + ONSET_FLOOR
    const canTrigger =
      this.historyFilled >= ONSET_HISTORY / 2 && nowMs - this.lastOnsetAt > ONSET_COOLDOWN_MS
    if (canTrigger && energy > threshold) {
      f.onset = true
      f.onsetStrength = Math.min(1, ((energy - threshold) / Math.max(threshold, 0.05)) * 1.5)
      this.lastOnsetAt = nowMs
    } else {
      f.onset = false
      f.onsetStrength = 0
    }
    this.history[this.historyIndex] = energy
    this.historyIndex = (this.historyIndex + 1) % ONSET_HISTORY
    this.historyFilled = Math.min(this.historyFilled + 1, ONSET_HISTORY)

    return f
  }

  private bandEnergy([lo, hi]: readonly [number, number]): number {
    const binHz = this.features.binHz
    const start = Math.max(0, Math.floor(lo / binHz))
    const end = Math.min(this.freq.length - 1, Math.ceil(hi / binHz))
    if (end <= start) return 0
    let sum = 0
    for (let i = start; i <= end; i++) sum += this.freq[i]
    return sum / ((end - start + 1) * 255)
  }

  private spectralCentroid(): number {
    const binHz = this.features.binHz
    let weighted = 0
    let total = 0
    for (let i = 1; i < this.freq.length; i++) {
      weighted += this.freq[i] * i * binHz
      total += this.freq[i]
    }
    if (total < 1) return this.lastCentroid
    const hz = weighted / total
    // Log-scale 200 Hz..8 kHz down to 0..1 — perceptually even.
    const norm = (Math.log2(hz) - Math.log2(200)) / (Math.log2(8000) - Math.log2(200))
    this.lastCentroid = Math.min(1, Math.max(0, norm))
    return this.lastCentroid
  }

  private historyMean(): number {
    if (this.historyFilled === 0) return 0
    let sum = 0
    for (let i = 0; i < this.historyFilled; i++) sum += this.history[i]
    return sum / this.historyFilled
  }
}
