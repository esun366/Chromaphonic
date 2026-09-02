# Chromaphonic

A cross-modal synesthesia engine. **Phase 1 (this build): Sound → Sight** — feed
it audio (a file, your mic, or a drag-and-drop track) and it generates real-time
animated visuals whose color, motion, and effects are driven by the audio's
frequency content, dynamics, and beats.

<!-- Phase 2 (Sight → Sound) is scoped but not yet built. -->

## Run it

```sh
npm install
npm run dev      # http://localhost:5173
```

Then **Open file**, drag an audio file onto the window, or click **Use mic**.
(Autoplay policies mean audio only starts after you interact.)

Build for production with `npm run build`; preview it with `npm run preview`.

## How it works

The pipeline is four decoupled stages, each in its own module:

1. **Input** (`src/audio/input.ts`) — a Web Audio graph. File and mic sources feed
   a shared `AnalyserNode`; file audio also routes to the speakers, mic does not
   (avoids feedback).
2. **Analysis** (`src/audio/analyser.ts`) — per-frame FFT feature extraction:
   RMS loudness, bass/mid/treble band energy, spectral centroid (a "brightness of
   the sound" measure), and energy-based onset/beat detection with a cooldown.
3. **Mapping** (`src/mapping/`) — the synesthesia rules engine, and the creative
   heart of the project. `soundToVisual.ts` smooths the noisy features (fast
   attack, slow release), maintains a decaying beat envelope, and maps everything
   onto a stable `VisualParams` contract. `palettes.ts` biases color: the spectral
   centroid picks a hue along each palette's cool→warm arc, bass slowly rotates it,
   and onsets fire in an accent color.
4. **Rendering** (`src/visual/`) — `renderer.ts` owns the canvas, DPR-aware sizing,
   and the rAF loop. Each visual **mode** is a self-contained module implementing a
   small `VisualMode` interface.

Because the mapping layer is the single contract between audio and pixels, modes
never touch the raw FFT — they just consume `VisualParams`. Tuning the "feel" of
the synesthesia happens in one place.

## Visual modes

| Mode | What it does |
| --- | --- |
| **Particles** | Flagship mode. A particle field drifts under a flow field; treble spawns sparks, bass swells them, and every beat fires a radial burst from center. |
| **Bloom** | A radial, kaleidoscope-symmetric spectrum. Bass sets the core radius, treble the petal detail, onsets snap-rotate the figure. |
| **Spectrum** | Baseline scope: mirrored frequency bars plus the raw waveform. The sanity check that proves the audio pipeline is live. |

Five palettes (Aurora, Ember, Spectrum, Ivory, Reef) change the color mapping.

## Controls

- **Open file / Use mic** — choose an audio source (or drag a file anywhere).
- **Play / Pause** — transport (**Space** also works).
- **Mode buttons** — switch visual style (keys **1–3**).
- **Palette dropdown** — recolor the mapping.

## Tech

Frontend-only: Vite + TypeScript, Web Audio API for analysis, Canvas 2D for
rendering. No backend, no build-time asset dependencies.

## Project layout

```
src/
├── audio/      # input graph + FFT feature extraction
├── mapping/    # synesthesia rules: features → visual params, palettes
├── visual/     # renderer + one module per visual mode
└── main.ts     # wiring, UI, transport, keyboard shortcuts
```
