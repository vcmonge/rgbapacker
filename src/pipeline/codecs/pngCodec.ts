import { convertIndexedToRgb, decode, encode } from 'fast-png';
import type { DecodedPng } from 'fast-png';
import type { ImageMode } from '../../shared/types/image';
import { ExportError, ImageLoadError } from '../core/errors';

export interface PngDecodedImage {
  width: number;
  height: number;
  mode: ImageMode;
  data: Uint8Array<ArrayBuffer>;
  warnings: string[];
}

function toOwnedUint8Array(source: Uint8Array | Uint8ClampedArray): Uint8Array<ArrayBuffer> {
  if (
    source instanceof Uint8Array &&
    source.buffer instanceof ArrayBuffer &&
    source.byteOffset === 0 &&
    source.byteLength === source.buffer.byteLength
  ) {
    return source as Uint8Array<ArrayBuffer>;
  }

  const copy = new Uint8Array(source.length);
  copy.set(source);
  return copy;
}

function getSubByteScale(depth: 1 | 2 | 4): number {
  switch (depth) {
    case 1:
      return 255;
    case 2:
      return 85;
    case 4:
      return 17;
  }
}

function unpackSubByteGrayscale(
  raw: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  depth: 1 | 2 | 4,
): Uint8Array<ArrayBuffer> {
  const bytesPerRow = Math.ceil((width * depth) / 8);
  const expectedLength = bytesPerRow * height;
  if (raw.length !== expectedLength) {
    throw new ImageLoadError(
      `Invalid ${depth}-bit grayscale PNG data size: expected ${expectedLength} bytes, got ${raw.length}.`,
    );
  }

  const mask = (1 << depth) - 1;
  const unpacked = new Uint8Array(width * height);
  let dest = 0;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * bytesPerRow;
    for (let x = 0; x < width; x++) {
      const bitOffset = x * depth;
      const byte = raw[rowOffset + (bitOffset >> 3)] ?? 0;
      const shift = 8 - depth - (bitOffset & 7);
      unpacked[dest++] = (byte >> shift) & mask;
    }
  }

  return unpacked;
}

function decodeIndexedPng(decoded: DecodedPng, warnings: string[]): PngDecodedImage {
  const palette = decoded.palette;
  const firstEntry = palette?.[0];
  if (!palette || !firstEntry || (firstEntry.length !== 3 && firstEntry.length !== 4)) {
    throw new ImageLoadError('Invalid PNG color palette.');
  }

  const hasAlpha = firstEntry.length === 4;
  const expanded = convertIndexedToRgb(decoded);
  const expectedLength = decoded.width * decoded.height * (hasAlpha ? 4 : 3);
  if (expanded.length !== expectedLength) {
    throw new ImageLoadError(
      `Invalid expanded palette PNG size: expected ${expectedLength} bytes, got ${expanded.length}.`,
    );
  }

  warnings.push(
    hasAlpha
      ? 'Expanded indexed palette PNG with transparency to RGBA.'
      : 'Expanded indexed palette PNG to RGB.',
  );

  return {
    width: decoded.width,
    height: decoded.height,
    mode: hasAlpha ? 'RGBA' : 'RGB',
    data: toOwnedUint8Array(expanded),
    warnings,
  };
}

function downscale16BitTo8Bit(source: Uint16Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(source.length);
  for (let i = 0; i < source.length; i++) {
    out[i] = Math.floor((source[i] ?? 0) / 257);
  }
  return out;
}

function expandLaToRgba(source: Uint8Array, pixelCount: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(pixelCount * 4);
  for (let i = 0; i < pixelCount; i++) {
    const srcOffset = i * 2;
    const dstOffset = i * 4;
    const l = source[srcOffset] ?? 0;
    const a = source[srcOffset + 1] ?? 0;
    out[dstOffset] = l;
    out[dstOffset + 1] = l;
    out[dstOffset + 2] = l;
    out[dstOffset + 3] = a;
  }
  return out;
}

function applyGrayscaleTransparency(
  rawSamples: ArrayLike<number>,
  scaledSamples: Uint8Array,
  pixelCount: number,
  transparentGray: number,
): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(pixelCount * 4);
  for (let i = 0; i < pixelCount; i++) {
    const dstOffset = i * 4;
    const l = scaledSamples[i] ?? 0;
    out[dstOffset] = l;
    out[dstOffset + 1] = l;
    out[dstOffset + 2] = l;
    out[dstOffset + 3] = rawSamples[i] === transparentGray ? 0 : 255;
  }
  return out;
}

function applyRgbTransparency(
  rawSamples: ArrayLike<number>,
  scaledSamples: Uint8Array,
  pixelCount: number,
  tR: number,
  tG: number,
  tB: number,
): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(pixelCount * 4);
  for (let i = 0; i < pixelCount; i++) {
    const srcOffset = i * 3;
    const dstOffset = i * 4;
    const r = scaledSamples[srcOffset] ?? 0;
    const g = scaledSamples[srcOffset + 1] ?? 0;
    const b = scaledSamples[srcOffset + 2] ?? 0;
    const isTransparent =
      rawSamples[srcOffset] === tR &&
      rawSamples[srcOffset + 1] === tG &&
      rawSamples[srcOffset + 2] === tB;

    out[dstOffset] = r;
    out[dstOffset + 1] = g;
    out[dstOffset + 2] = b;
    out[dstOffset + 3] = isTransparent ? 0 : 255;
  }
  return out;
}

export function decodePng(bytes: Uint8Array): PngDecodedImage {
  if (bytes.byteLength === 0) {
    throw new ImageLoadError('PNG input buffer is empty.');
  }

  let decoded: DecodedPng;
  try {
    decoded = decode(bytes);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ImageLoadError(`Failed to decode PNG: ${message}`);
  }

  try {
    const { width, height, depth, channels, palette, transparency } = decoded;
    if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
      throw new ImageLoadError(`Invalid PNG dimensions: ${width}x${height}.`);
    }

    const warnings: string[] = [];

    // Indexed color PNGs have channels === 1 and a mandatory PLTE chunk.
    // Truecolor PNGs may carry an optional suggested PLTE chunk and must not be treated as indexed.
    if (palette && channels === 1) {
      return decodeIndexedPng(decoded, warnings);
    }

    if (channels !== 1 && channels !== 2 && channels !== 3 && channels !== 4) {
      throw new ImageLoadError(`Unsupported PNG channel count: ${channels}.`);
    }

    const pixelCount = width * height;
    let rawSamples: ArrayLike<number>;
    let samples8: Uint8Array<ArrayBuffer>;

    if (depth === 16) {
      if (!(decoded.data instanceof Uint16Array)) {
        throw new ImageLoadError('Expected 16-bit PNG decoder output to be a Uint16Array.');
      }
      const expectedSamples = pixelCount * channels;
      if (decoded.data.length !== expectedSamples) {
        throw new ImageLoadError(
          `Invalid 16-bit PNG sample count: expected ${expectedSamples}, got ${decoded.data.length}.`,
        );
      }
      rawSamples = decoded.data;
      samples8 = downscale16BitTo8Bit(decoded.data);
      warnings.push('Converted 16-bit PNG to 8-bit.');
    } else if (depth === 8) {
      if (decoded.data instanceof Uint16Array) {
        throw new ImageLoadError('Unexpected Uint16Array output for 8-bit PNG.');
      }
      const expectedBytes = pixelCount * channels;
      if (decoded.data.length !== expectedBytes) {
        throw new ImageLoadError(
          `Invalid 8-bit PNG byte count: expected ${expectedBytes}, got ${decoded.data.length}.`,
        );
      }
      rawSamples = decoded.data;
      samples8 = toOwnedUint8Array(decoded.data);
    } else if (depth === 1 || depth === 2 || depth === 4) {
      if (channels !== 1) {
        throw new ImageLoadError(
          `Unsupported sub-8-bit PNG with ${channels} channels and bit depth ${depth}.`,
        );
      }
      if (decoded.data instanceof Uint16Array) {
        throw new ImageLoadError(`Unexpected Uint16Array output for ${depth}-bit PNG.`);
      }
      const unpacked = unpackSubByteGrayscale(decoded.data, width, height, depth);
      const scale = getSubByteScale(depth);
      const scaled = new Uint8Array(pixelCount);
      for (let i = 0; i < pixelCount; i++) {
        scaled[i] = (unpacked[i] ?? 0) * scale;
      }
      rawSamples = unpacked;
      samples8 = scaled;
      warnings.push(`Normalized ${depth}-bit grayscale PNG to 8-bit.`);
    } else {
      throw new ImageLoadError(`Unsupported PNG bit depth: ${String(depth)}.`);
    }

    if (channels === 1) {
      const transparentGray = transparency?.[0];
      if (transparentGray !== undefined) {
        warnings.push('Applied PNG transparency key (tRNS) and expanded to RGBA.');
        return {
          width,
          height,
          mode: 'RGBA',
          data: applyGrayscaleTransparency(rawSamples, samples8, pixelCount, transparentGray),
          warnings,
        };
      }
      return {
        width,
        height,
        mode: 'L',
        data: samples8,
        warnings,
      };
    }

    if (channels === 2) {
      warnings.push('Expanded grayscale+alpha (LA) PNG to RGBA.');
      return {
        width,
        height,
        mode: 'RGBA',
        data: expandLaToRgba(samples8, pixelCount),
        warnings,
      };
    }

    if (channels === 3) {
      if (transparency && transparency.length >= 3) {
        const tR = transparency[0] ?? 0;
        const tG = transparency[1] ?? 0;
        const tB = transparency[2] ?? 0;
        warnings.push('Applied PNG transparency key (tRNS) and expanded to RGBA.');
        return {
          width,
          height,
          mode: 'RGBA',
          data: applyRgbTransparency(rawSamples, samples8, pixelCount, tR, tG, tB),
          warnings,
        };
      }
      return {
        width,
        height,
        mode: 'RGB',
        data: samples8,
        warnings,
      };
    }

    return {
      width,
      height,
      mode: 'RGBA',
      data: samples8,
      warnings,
    };
  } catch (error) {
    if (error instanceof ImageLoadError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new ImageLoadError(`Failed to normalize decoded PNG: ${message}`);
  }
}

export function encodePng(
  width: number,
  height: number,
  mode: 'RGB' | 'RGBA',
  data: Uint8Array,
): Uint8Array<ArrayBuffer> {
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
    throw new ExportError(`Invalid PNG export dimensions: ${width}x${height}.`);
  }

  if (mode !== 'RGB' && mode !== 'RGBA') {
    throw new ExportError(`Unsupported PNG export mode: ${String(mode)}.`);
  }

  const channels = mode === 'RGBA' ? 4 : 3;
  const expectedLength = width * height * channels;
  if (data.length !== expectedLength) {
    throw new ExportError(
      `Invalid PNG export data length: expected ${expectedLength} bytes for ${width}x${height} ${mode}, got ${data.length}.`,
    );
  }

  try {
    const encoded = encode({
      width,
      height,
      data,
      depth: 8,
      channels,
    });
    return toOwnedUint8Array(encoded);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ExportError(`Failed to encode PNG: ${message}`);
  }
}
