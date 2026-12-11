# AGENTS.md

Guidelines and technical reference for agents and contributors working on **RGBAPacker**.

## 1. Project Purpose and Strict Scope

- **Purpose**: 100% client-side web application for packing texture channels (`R`, `G`, `B`, and optionally `A`) from multiple source images, grayscale conversions, or constant byte values (`0-255`), with combined and per-channel preview and lossless export.
- **Stack**: Vanilla HTML5, CSS, strict TypeScript, and Vite. **No UI frameworks** (no React, Vue, Svelte, etc.). The only runtime dependency is `fast-png`.
- **Functional Parity**: Strict parity with `EmpaquetadoPBR`. Do **not** add out-of-scope features (no TIFF support, no File System Access API / folder picker, no presets, no channel inversion, no auto-resizing, no backend/remote persistence).
- **Language**: All UI labels, validation messages, operation log entries, code identifiers, comments, and commit messages must be in **English**.
- **Styling**: Minimalist dark theme using CSS custom properties in `src/shared/styles/tokens.css`.

## 2. Architecture and Import Boundaries

RGBAPacker combines **Feature-Based Architecture** for the UI/interactive domain with **Pipeline Architecture** for image processing.

```text
src/
├── app/            # AppShell composition and typed Web Worker client (workerClient.ts)
├── shared/         # Types, constants, reactive AppStore, DOM helpers, base styles
├── features/       # Independent UI features (sources, channel-mapping, preview, export, operation-log)
├── pipeline/       # Pure image processing stages, codecs, and composed workflows
└── worker/         # Dedicated Web Worker orchestrating pipelines and source buffer registry
```

### Strict Import Boundaries

1. **Features (`src/features/*`)**:
   - Each feature encapsulates its DOM view, event handling, local logic, and CSS.
   - A feature **must never import internals from another feature**. Cross-feature communication goes exclusively through `src/shared/store` and contracts in `src/shared/types`.
   - Features **must never run pixel processing on the main thread**; they dispatch actions through `src/app/workerClient.ts` and react to store updates.
2. **Pipeline (`src/pipeline/*`)**:
   - Built from pure, typed stages (`PipelineStage<TInput, TOutput>`) composed sequentially (`ingestImage`, `buildPreview`, `exportImage`).
   - **Zero DOM dependencies** (no `document`, `window`, styles, or feature imports) so every stage runs cleanly inside the Web Worker and in Node under Vitest.
3. **Worker (`src/worker/*`)**:
   - Owns the in-memory `RawImageBuffer` registry keyed by `sourceId` and orchestrates `src/pipeline/*` workflows.
   - The main thread only stores lightweight metadata (`ImageSourceMeta`), avoiding repeated cloning of raw pixel buffers.

## 3. Critical Technical Invariants

- **Web Worker Processing**: All image decoding, validation, channel extraction, packing, preview plane splitting, and encoding run in the dedicated Web Worker (`src/worker/processing.worker.ts`) using `Transferable` buffers and `requestId` staleness checks.
- **No Alpha Premultiplication (Exact RGB when A = 0)**:
  - Never use `<canvas>` 2D `drawImage` + `getImageData` for PNG, TGA, or WebP decoding when alpha may exist, as browser 2D canvas premultiplies alpha and destroys `R/G/B` data where `A = 0`.
  - Exact RGB values must be preserved bit-for-bit even when `A = 0`.
- **Codec Strategy**:
  - **PNG** (input & output): `fast-png` operating directly on `Uint8Array`. Preserves `L`, `RGB`, and `RGBA` modes, converts 16-bit to 8-bit via `Math.floor(v / 257)`, normalizes `LA` to `RGBA` and indexed palettes, and encodes 24-bit RGB (colorType `2`) or 32-bit RGBA (colorType `6`).
  - **TGA** (input & output): Custom pure-TypeScript codec (`src/pipeline/codecs/tgaCodec.ts`). Decodes 8-bit grayscale (`L`), 24-bit BGR (`RGB`), and 32-bit BGRA (`RGBA`), uncompressed (types `2`/`3`) and RLE (types `10`/`11`), both top-left and bottom-left origins. Encodes uncompressed 32-bit BGRA with top-left origin (`0x28` descriptor).
  - **JPG / JPEG** (input only): `createImageBitmap` + `OffscreenCanvas` in the Worker, compacted to `RGB` (no alpha channel exists in JPEG).
  - **WebP** (input only): `createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })` read via WebGL2 (`UNPACK_PREMULTIPLY_ALPHA_WEBGL = false`, `readPixels`) in the Worker, with a controlled fallback to `OffscreenCanvas` 2D that records a warning.
- **Exact Integer Grayscale Formula**:
  - For `RGB` and `RGBA` sources mapped as `grayscale`, always compute:
    ```ts
    Math.floor((299 * r + 587 * g + 114 * b) / 1000)
    ```
  - For `L` sources, return the single luminance channel directly.
- **Alpha Inference from Channel `A` Mapping**:
  - There is no manual alpha checkbox.
  - `includeAlpha` is derived strictly as `mappings.A.sourceType === 'constant' || Boolean(mappings.A.sourceId)`.
  - Assigning content to `A` for the first time enables and automatically selects `Targa 32-bit (.tga)`. Clearing `A` switches back to `PNG` and hides `TGA`.
  - Exporting `TGA` is valid only when `includeAlpha === true` and the packed image mode is `RGBA`.

## 4. Main Commands

- `npm run dev` — Start the Vite development server.
- `npm run typecheck` — Run strict TypeScript type checking (`tsc --noEmit`).
- `npm run test` — Run the Vitest unit test suite (`vitest run`).
- `npm run build` — Build the production bundle with Vite.

## 5. Git Commit Policy

- Make **incremental commits** as each phase or coherent milestone is completed.
- Write all commit messages in **English**.
- Use an **imperative title** (for example: `Initialize Vite and TypeScript project`).
- Include a **mandatory description body** separated from the title by a blank line explaining what was built and why.
- **NEVER use the semicolon character (`;`)** anywhere in a commit message (neither in the title nor in the description).
- Keep `PLAN.md` out of Git at all times (it is listed in `.gitignore` and must never be committed).
