import { encode } from 'fast-png';
import { describe, expect, it } from 'vitest';
import { decodePng, encodePng } from '../../src/pipeline/codecs/pngCodec';
import { ExportError, ImageLoadError } from '../../src/pipeline/core/errors';

describe('pngCodec', () => {
  it('round-trips 24-bit RGB PNG without alpha', () => {
    const width = 2;
    const height = 2;
    const rgb = new Uint8Array([
      10, 20, 30,
      40, 50, 60,
      70, 80, 90,
      255, 128, 0,
    ]);

    const encoded = encodePng(width, height, 'RGB', rgb);
    const decoded = decodePng(encoded);

    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);
    expect(decoded.mode).toBe('RGB');
    expect(decoded.warnings).toEqual([]);
    expect(Array.from(decoded.data)).toEqual(Array.from(rgb));
  });

  it('round-trips 32-bit RGBA PNG preserving exact RGB values when A = 0', () => {
    const width = 2;
    const height = 2;
    const rgba = new Uint8Array([
      123, 45, 200, 0, // Transparent pixel with non-zero RGB
      15, 25, 35, 255,
      250, 12, 99, 0, // Another transparent pixel with non-zero RGB
      80, 90, 100, 128,
    ]);

    const encoded = encodePng(width, height, 'RGBA', rgba);
    const decoded = decodePng(encoded);

    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);
    expect(decoded.mode).toBe('RGBA');
    expect(decoded.warnings).toEqual([]);
    expect(Array.from(decoded.data)).toEqual(Array.from(rgba));
  });

  it('decodes 16-bit PNG using Math.floor(v / 257) and emits a warning', () => {
    const width = 2;
    const height = 1;
    const samples16 = new Uint16Array([
      0, 256, 257, // -> 0, 0, 1
      513, 32768, 65535, // -> 1, 127, 255
    ]);

    const encoded16 = encode({
      width,
      height,
      depth: 16,
      channels: 3,
      data: samples16,
    });

    const decoded = decodePng(encoded16);
    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);
    expect(decoded.mode).toBe('RGB');
    expect(Array.from(decoded.data)).toEqual([
      Math.floor(0 / 257),
      Math.floor(256 / 257),
      Math.floor(257 / 257),
      Math.floor(513 / 257),
      Math.floor(32768 / 257),
      Math.floor(65535 / 257),
    ]);
    expect(decoded.warnings.length).toBeGreaterThan(0);
    expect(decoded.warnings[0]).toMatch(/16-bit/i);
  });

  it('decodes 8-bit grayscale PNG preserving mode L', () => {
    const width = 2;
    const height = 2;
    const gray = new Uint8Array([0, 64, 192, 255]);

    const encodedGray = encode({
      width,
      height,
      depth: 8,
      channels: 1,
      data: gray,
    });

    const decoded = decodePng(encodedGray);
    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);
    expect(decoded.mode).toBe('L');
    expect(decoded.warnings).toEqual([]);
    expect(Array.from(decoded.data)).toEqual([0, 64, 192, 255]);
  });

  it('decodes grayscale+alpha (LA) PNG expanding to RGBA with warning and preserving L when A = 0', () => {
    const width = 2;
    const height = 1;
    const la = new Uint8Array([
      120, 0, // L = 120, A = 0
      200, 180, // L = 200, A = 180
    ]);

    const encodedLa = encode({
      width,
      height,
      depth: 8,
      channels: 2,
      data: la,
    });

    const decoded = decodePng(encodedLa);
    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);
    expect(decoded.mode).toBe('RGBA');
    expect(Array.from(decoded.data)).toEqual([
      120, 120, 120, 0,
      200, 200, 200, 180,
    ]);
    expect(decoded.warnings.length).toBeGreaterThan(0);
    expect(decoded.warnings[0]).toMatch(/LA|grayscale\+alpha/i);
  });

  it('throws ImageLoadError on empty or corrupted PNG input and ExportError on invalid encode args', () => {
    expect(() => decodePng(new Uint8Array(0))).toThrow(ImageLoadError);
    expect(() => decodePng(new Uint8Array([1, 2, 3, 4]))).toThrow(ImageLoadError);
    expect(() => encodePng(0, 2, 'RGB', new Uint8Array(0))).toThrow(ExportError);
    expect(() => encodePng(2, 2, 'RGB', new Uint8Array(4))).toThrow(ExportError);
  });
});
