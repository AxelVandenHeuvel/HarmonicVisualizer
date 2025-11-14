# Cosmic Harmonic Visualizer

Cosmic Harmonic Visualizer is an interactive React + Vite + Three.js experience that turns your audio files into a responsive cosmic starfield. Upload a track, hit play, and watch constellations breathe, pulse, and sparkle in sync with low, mid, and high frequencies via the Web Audio API.

## Getting Started

```bash
npm install
npm run dev
```

Open the printed local URL (default `http://localhost:5173`) in a modern desktop browser that supports the Web Audio API.

## Usage

1. Click **Upload Audio** and choose an `mp3`, `wav`, or similar file.
2. Press **Play** to begin audio playback and visualization.
3. Use **Pause** / **Play** to toggle playback, or **Stop** to reset.

### Notes

- Browsers block autoplaying audio. Playback only starts after you explicitly press **Play**, which also resumes the underlying `AudioContext`.
- Visualization intensity depends on the track’s frequency content—try different songs for varied constellations.
