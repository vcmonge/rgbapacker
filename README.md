# RGBAPacker

RGBAPacker is a client-side web tool for packing texture channels (`R`, `G`, `B`, and optionally `A`) into a single image. You can feed each output channel from a source image channel, a grayscale conversion, or a constant byte value (`0-255`), inspect the combined and per-channel previews, and export a lossless file.

Everything runs locally in the browser with no server or external uploads.

## What It Does

- Loads multiple source images (`PNG`, `TGA`, `JPG`/`JPEG`, `WebP`)
- Maps `R`, `G`, `B`, and optional `A` from individual image channels, grayscale conversions, or constant values (`0-255`)
- Preserves exact RGB values even when `A = 0` by avoiding premultiplied alpha decoding
- Renders combined and individual channel previews
- Exports lossless `PNG` (24-bit RGB or 32-bit RGBA) and uncompressed 32-bit `TGA` (when the `A` channel is assigned)
- Runs decoding, channel packing, preview generation, and encoding inside a Web Worker to keep the UI responsive

## Tech Stack

- **HTML5, CSS, and strict TypeScript** with no UI framework
- **Vite** for local development and production builds
- **Vitest** for unit testing
- **`fast-png`** for PNG decoding and encoding (the only runtime dependency)
- **Custom TypeScript TGA codec** for reading and writing Targa files
- **Web Workers** for off-main-thread image processing

## Getting Started

Make sure you have [Node.js](https://nodejs.org/) and `npm` installed.

```bash
npm install
```

### Available Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Run strict TypeScript checks without emitting files |
| `npm run test` | Run the Vitest unit test suite |

## Project Structure

```text
src/
├── app/        # Application shell and Web Worker client
├── features/   # UI modules (sources, channel mapping, preview, export, log)
├── pipeline/   # Pure image processing stages and codecs
├── shared/     # Shared types, constants, store, helpers, and base styles
└── worker/     # Dedicated Web Worker orchestrating the image pipeline
tests/          # Unit tests
```

## License

MIT. See [LICENSE](./LICENSE) for details.
