export type SourceKind = 'file' | 'mic'

export interface SourceInfo {
  kind: SourceKind
  label: string
}

/**
 * Owns the AudioContext and the audio graph. Every source feeds the shared
 * AnalyserNode; file playback is additionally routed to the speakers, while
 * mic input is analysis-only (no monitoring, to avoid feedback).
 */
export class AudioInput {
  readonly ctx: AudioContext
  readonly analyser: AnalyserNode

  /** Notified whenever playback state or the active source changes. */
  onStateChange: (() => void) | null = null

  private readonly mediaEl: HTMLAudioElement
  private micSource: MediaStreamAudioSourceNode | null = null
  private micStream: MediaStream | null = null
  private micLive = false
  private objectUrl: string | null = null
  private info: SourceInfo | null = null

  constructor() {
    this.ctx = new AudioContext()
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 2048
    this.analyser.smoothingTimeConstant = 0.65

    this.mediaEl = new Audio()
    const fileSource = this.ctx.createMediaElementSource(this.mediaEl)
    fileSource.connect(this.ctx.destination)
    fileSource.connect(this.analyser)

    for (const event of ['play', 'pause', 'ended'] as const) {
      this.mediaEl.addEventListener(event, () => this.onStateChange?.())
    }
  }

  get source(): SourceInfo | null {
    return this.info
  }

  get playing(): boolean {
    if (this.info?.kind === 'file') return !this.mediaEl.paused
    if (this.info?.kind === 'mic') return this.micLive
    return false
  }

  async useFile(file: File): Promise<void> {
    this.teardownMic()
    await this.ctx.resume()
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl)
    this.objectUrl = URL.createObjectURL(file)
    this.mediaEl.src = this.objectUrl
    this.info = { kind: 'file', label: file.name }
    await this.mediaEl.play()
    this.onStateChange?.()
  }

  async useMic(): Promise<void> {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
    this.mediaEl.pause()
    this.teardownMic()
    void this.ctx.resume()
    this.micStream = stream
    this.micSource = this.ctx.createMediaStreamSource(stream)
    this.micSource.connect(this.analyser)
    this.micLive = true
    this.info = { kind: 'mic', label: 'Microphone' }
    this.onStateChange?.()
  }

  /** Toggle playback of the active source. Mic "pause" just mutes analysis. */
  async togglePlay(): Promise<void> {
    if (this.info?.kind === 'file') {
      if (this.mediaEl.paused) {
        await this.ctx.resume()
        await this.mediaEl.play()
      } else {
        this.mediaEl.pause()
      }
    } else if (this.info?.kind === 'mic' && this.micSource) {
      if (this.micLive) {
        this.micSource.disconnect()
      } else {
        this.micSource.connect(this.analyser)
      }
      this.micLive = !this.micLive
    }
    this.onStateChange?.()
  }

  private teardownMic(): void {
    if (this.micSource) {
      this.micSource.disconnect()
      this.micSource = null
    }
    if (this.micStream) {
      for (const track of this.micStream.getTracks()) track.stop()
      this.micStream = null
    }
    this.micLive = false
  }
}
