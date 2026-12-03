# Lyric Studio

**Live at https://adarshnair.in/lyrics-studio/**

Painted, stop-motion lyric videos from your pictures, clips and songs. Everything runs in
the browser: no server, no FFmpeg and no API keys. Your files are not uploaded.

Made for **current Chrome or Edge on a computer**.

## Use it

1. Add pictures or clips of about 3 seconds (several become scenes).
2. Add a song and pick the section.
3. **Transcribe lyrics**, or paste your own and use **Tap to sync**. Fix any words.
4. Choose a look, then **Export MP4**.

For just the words on one colour, set **Background → Plain colour** and pick any colour.
Pictures are then optional, and the ink switches to black or white so it stays readable.

Long lyrics play **one line at a time**. To show the whole lyric at once, change
**Lettering → On screen**.

Your project is saved in the browser as you work. **New project** clears it. Projects are
tied to the browser and web address, and clearing site data removes them.

## Speech models

Downloaded from Hugging Face the first time, then kept in the browser's cache.

| Model | With graphics processor (WebGPU) | Without |
|---|---|---|
| Draft | 210 MB | 80 MB |
| Balanced | 590 MB | 250 MB |
| Best (large-v3-turbo) | 1.6 GB (about 760 MB on some GPUs) | not available |

Sizes are approximate. **Best** is the one to try for Indian-language songs. English
meanings are rough; with Best they come from the Balanced model (an extra download).

## Deploying

Every push to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes
`dist/` to the `gh-pages` branch (GitHub Pages).

## Known limits

- Some words may be transcribed wrongly; every line can be edited.
- HEVC and HDR clips depend on what your browser and computer can decode.
- Firefox and Linux use a bundled AAC encoder. Safari and phones are untested.

## Development

```bash
npm install
npm run dev       # live-reloading development server
npm test          # unit tests
npm run build     # rebuild dist/
```

```
src/engine/       drawing: looks, lyrics, effects, timing
src/lib/          media, audio, MP4 export, saving, romanizer
src/transcribe/   Whisper in a background worker
```
