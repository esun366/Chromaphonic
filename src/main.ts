import './style.css'
import { AudioInput } from './audio/input'
import { FeatureExtractor, type AudioFeatures } from './audio/analyser'
import { SoundToVisual } from './mapping/soundToVisual'
import { PALETTES, paletteById } from './mapping/palettes'
import { Renderer } from './visual/renderer'
import type { VisualMode } from './visual/modes/types'
import { ParticleField } from './visual/modes/particles'
import { RadialBloom } from './visual/modes/rings'
import { SpectrumMode } from './visual/modes/spectrum'

const $ = <T extends HTMLElement>(sel: string): T => {
  const el = document.querySelector<T>(sel)
  if (!el) throw new Error(`missing element: ${sel}`)
  return el
}

const canvas = $<HTMLCanvasElement>('#stage')
const fileBtn = $<HTMLButtonElement>('#btn-file')
const micBtn = $<HTMLButtonElement>('#btn-mic')
const playBtn = $<HTMLButtonElement>('#btn-play')
const fileInput = $<HTMLInputElement>('#file-input')
const modeGroup = $<HTMLDivElement>('#mode-group')
const paletteSelect = $<HTMLSelectElement>('#palette-select')
const statusEl = $<HTMLDivElement>('#status')
const idleHint = $<HTMLDivElement>('#idle-hint')

// --- Audio graph is created lazily on first user gesture (autoplay policy) ---
let audio: AudioInput | null = null
let extractor: FeatureExtractor | null = null
const mapper = new SoundToVisual(PALETTES[0])

// Empty features so the renderer can run (and show idle state) before audio exists.
const silentFeatures: AudioFeatures = {
  rms: 0,
  bass: 0,
  mid: 0,
  treble: 0,
  centroid: 0.4,
  onset: false,
  onsetStrength: 0,
  binHz: 1,
  spectrum: new Uint8Array(1024),
  waveform: new Float32Array(2048),
}

const modes: VisualMode[] = [new ParticleField(), new RadialBloom(), new SpectrumMode()]
let activeModeId = modes[0].id

const renderer = new Renderer(canvas, modes[0], (dt) => {
  const features = extractor ? extractor.update(performance.now()) : silentFeatures
  return mapper.update(features, dt)
})
renderer.start()

// --- Status toast ---
let statusTimer = 0
function status(msg: string, sticky = false): void {
  statusEl.textContent = msg
  statusEl.classList.add('show')
  window.clearTimeout(statusTimer)
  if (!sticky) statusTimer = window.setTimeout(() => statusEl.classList.remove('show'), 2600)
}

function ensureAudio(): AudioInput {
  if (audio) return audio
  audio = new AudioInput()
  extractor = new FeatureExtractor(audio.analyser)
  audio.onStateChange = syncTransport
  return audio
}

function syncTransport(): void {
  const a = audio
  playBtn.disabled = !a?.source
  playBtn.textContent = a?.playing ? 'Pause' : 'Play'
  if (a?.source) idleHint.classList.add('hidden')
}

// --- Source: file ---
fileBtn.addEventListener('click', () => fileInput.click())
fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0]
  if (!file) return
  try {
    await ensureAudio().useFile(file)
    status(`Playing: ${file.name}`)
  } catch (err) {
    status(`Could not play file: ${errMsg(err)}`)
  }
})

// --- Source: mic ---
micBtn.addEventListener('click', async () => {
  try {
    await ensureAudio().useMic()
    status('Listening to microphone', true)
  } catch (err) {
    status(`Mic unavailable: ${errMsg(err)}`)
  }
})

// --- Transport ---
playBtn.addEventListener('click', async () => {
  if (!audio?.source) return
  try {
    await audio.togglePlay()
  } catch (err) {
    status(`Playback error: ${errMsg(err)}`)
  }
})

// --- Drag & drop an audio file anywhere ---
window.addEventListener('dragover', (e) => e.preventDefault())
window.addEventListener('drop', async (e) => {
  e.preventDefault()
  const file = e.dataTransfer?.files?.[0]
  if (!file) return
  if (!file.type.startsWith('audio/')) {
    status('Drop an audio file to visualize it')
    return
  }
  try {
    await ensureAudio().useFile(file)
    status(`Playing: ${file.name}`)
  } catch (err) {
    status(`Could not play file: ${errMsg(err)}`)
  }
})

// --- Mode buttons ---
for (const mode of modes) {
  const btn = document.createElement('button')
  btn.className = 'btn' + (mode.id === activeModeId ? ' active' : '')
  btn.textContent = mode.name
  btn.addEventListener('click', () => {
    activeModeId = mode.id
    renderer.setMode(mode)
    for (const child of modeGroup.children) {
      child.classList.toggle('active', child === btn)
    }
  })
  modeGroup.appendChild(btn)
}

// --- Palette select ---
for (const p of PALETTES) {
  const opt = document.createElement('option')
  opt.value = p.id
  opt.textContent = p.name
  paletteSelect.appendChild(opt)
}
paletteSelect.addEventListener('change', () => {
  mapper.setPalette(paletteById(paletteSelect.value))
})

// --- Keyboard shortcuts ---
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault()
    playBtn.click()
  } else if (e.key >= '1' && e.key <= String(modes.length)) {
    ;(modeGroup.children[Number(e.key) - 1] as HTMLButtonElement | undefined)?.click()
  }
})

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

syncTransport()
