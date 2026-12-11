import { describe, expect, it } from 'vitest';
import { decodeTga, encodeTga32 } from '../../src/pipeline/codecs/tgaCodec';
import { ExportError, ImageLoadError } from '../../src/pipeline/core/errors';

function buildTga(options: {
  imageType: number;
  width: number;
  height: number;
  pixelDepth: number;
  descriptor?: number;
  idBytes?: number[];
  colorMapType?: number;
  pixelPayload: number[];
}): Uint8Array {
  const idBytes = options.idBytes ?? [];
  const header = new Uint8Array(18);
  header[0] = idBytes.length;
  header[1] = options.colorMapType ?? 0;
  header[2] = options.imageType;
  header[12] = options.width & 0xff;
  header[13] = (options.width >> 8) & 0xff;
  header[14] = options.height & 0xff;
  header[15] = (options.height >> 8) & 0xff;
  header[16] = options.pixelDepth;
  header[17] = options.descriptor ?? 0x00;

  const result = new Uint8Array(header.length + idBytes.length + options.pixelPayload.length);
  result.set(header, 0);
  result.set(idBytes, header.length);
  result.set(options.pixelPayload, header.length + idBytes.length);
  return result;
}

describe('tgaCodec', () => {
  it('round-trips 32-bit BGRA preserving exact RGB values when A = 0', () => {
    const width = 2;
    const height = 2;
    const rgba = new Uint8Array([
      123, 45, 200, 0, // Transparent pixel with non-zero RGB
      10, 20, 30, 255, // Opaque pixel
      255, 0, 128, 0, // Another transparent pixel with non-zero RGB
      0, 255, 64, 127, // Semi-transparent pixel
    ]);

    const encoded = encodeTga32(width, height, rgba);

    expect(encoded.length).toBe(18 + rgba.length);
    expect(encoded[2]).toBe(2); // Uncompressed true-color
    expect(encoded[16]).toBe(32); // 32-bit BGRA
    expect(encoded[17]).toBe(0x28); // Top-left origin + 8-bit alpha

    const decoded = decodeTga(encoded);
    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);
    expect(decoded.mode).toBe('RGBA');
    expect(decoded.warnings).toEqual([]);
    expect(Array.from(decoded.data)).toEqual(Array.from(rgba));
  });

  it('decodes uncompressed 8-bit grayscale TGA (mode L) with top-left and bottom-left origins', () => {
    // Visual rows:
    // Row 0 (top):    [10, 20]
    // Row 1 (bottom): [30, 40]
    const topLeft = buildTga({
      imageType: 3,
      width: 2,
      height: 2,
      pixelDepth: 8,
      descriptor: 0x20,
      pixelPayload: [10, 20, 30, 40],
    });

    const bottomLeft = buildTga({
      imageType: 3,
      width: 2,
      height: 2,
      pixelDepth: 8,
      descriptor: 0x00,
      pixelPayload: [30, 40, 10, 20],
    });

    const decodedTop = decodeTga(topLeft);
    const decodedBottom = decodeTga(bottomLeft);

    expect(decodedTop.mode).toBe('L');
    expect(Array.from(decodedTop.data)).toEqual([10, 20, 30, 40]);

    expect(decodedBottom.mode).toBe('L');
    expect(Array.from(decodedBottom.data)).toEqual([10, 20, 30, 40]);
  });

  it('decodes uncompressed 24-bit BGR TGA (mode RGB) with bottom-left origin', () => {
    // Visual rows (RGB):
    // Row 0 (top):    (1, 2, 3), (4, 5, 6)
    // Row 1 (bottom): (7, 8, 9), (10, 11, 12)
    // Stored bottom-left in BGR order:
    const tga = buildTga({
      imageType: 2,
      width: 2,
      height: 2,
      pixelDepth: 24,
      descriptor: 0x00,
      pixelPayload: [
        9, 8, 7, 12, 11, 10, // Bottom row (BGR)
        3, 2, 1, 6, 5, 4, // Top row (BGR)
      ],
    });

    const decoded = decodeTga(tga);
    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(2);
    expect(decoded.mode).toBe('RGB');
    expect(Array.from(decoded.data)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('decodes uncompressed 32-bit BGRA TGA (mode RGBA) with bottom-left origin and image ID field', () => {
    // Visual rows (RGBA):
    // Row 0 (top):    (100, 150, 200, 0), (1, 2, 3, 255)
    // Row 1 (bottom): (50, 60, 70, 128),  (250, 240, 230, 0)
    const tga = buildTga({
      imageType: 2,
      width: 2,
      height: 2,
      pixelDepth: 32,
      descriptor: 0x08, // Bottom-left + 8-bit alpha
      idBytes: [0x41, 0x42, 0x43],
      pixelPayload: [
        70, 60, 50, 128, 230, 240, 250, 0, // Bottom row (BGRA)
        200, 150, 100, 0, 3, 2, 1, 255, // Top row (BGRA)
      ],
    });

    const decoded = decodeTga(tga);
    expect(decoded.mode).toBe('RGBA');
    expect(Array.from(decoded.data)).toEqual([
      100, 150, 200, 0,
      1, 2, 3, 255,
      50, 60, 70, 128,
      250, 240, 230, 0,
    ]);
  });

  it('decodes RLE true-color 32-bit TGA (type 10) with both RLE and raw packets', () => {
    // 2x2 top-left RGBA:
    // Pixel 0 & 1 (RLE run of 2): RGBA(123, 45, 200, 0) -> BGRA(200, 45, 123, 0)
    // Pixel 2 & 3 (raw run of 2): RGBA(10, 20, 30, 255), RGBA(40, 50, 60, 0)
    const tga = buildTga({
      imageType: 10,
      width: 2,
      height: 2,
      pixelDepth: 32,
      descriptor: 0x28,
      pixelPayload: [
        0x81, 200, 45, 123, 0, // RLE packet: repeat 2x
        0x01, 30, 20, 10, 255, 60, 50, 40, 0, // Raw packet: 2 pixels
      ],
    });

    const decoded = decodeTga(tga);
    expect(decoded.mode).toBe('RGBA');
    expect(Array.from(decoded.data)).toEqual([
      123, 45, 200, 0,
      123, 45, 200, 0,
      10, 20, 30, 255,
      40, 50, 60, 0,
    ]);
  });

  it('decodes RLE grayscale 8-bit TGA (type 11) with bottom-left origin', () => {
    // 2x2 bottom-left grayscale:
    // Bottom row (RLE run of 2): [99, 99]
    // Top row (raw run of 2):    [12, 34]
    const tga = buildTga({
      imageType: 11,
      width: 2,
      height: 2,
      pixelDepth: 8,
      descriptor: 0x00,
      pixelPayload: [
        0x81, 99, // Bottom row
        0x01, 12, 34, // Top row
      ],
    });

    const decoded = decodeTga(tga);
    expect(decoded.mode).toBe('L');
    expect(Array.from(decoded.data)).toEqual([12, 34, 99, 99]);
  });

  it('throws ImageLoadError on invalid or truncated TGA buffers', () => {
    // Too short for header
    expect(() => decodeTga(new Uint8Array(10))).toThrow(ImageLoadError);

    // Zero dimensions
    const zeroDim = buildTga({
      imageType: 2,
      width: 0,
      height: 2,
      pixelDepth: 32,
      pixelPayload: [],
    });
    expect(() => decodeTga(zeroDim)).toThrow(ImageLoadError);

    // Unsupported color map
    const colorMapped = buildTga({
      imageType: 1,
      width: 1,
      height: 1,
      pixelDepth: 8,
      colorMapType: 1,
      pixelPayload: [0],
    });
    expect(() => decodeTga(colorMapped)).toThrow(ImageLoadError);

    // Unsupported image type
    const unsupportedType = buildTga({
      imageType: 9,
      width: 1,
      height: 1,
      pixelDepth: 8,
      pixelPayload: [0],
    });
    expect(() => decodeTga(unsupportedType)).toThrow(ImageLoadError);

    // Unsupported bit depth
    const unsupportedDepth = buildTga({
      imageType: 2,
      width: 1,
      height: 1,
      pixelDepth: 16,
      pixelPayload: [0, 0],
    });
    expect(() => decodeTga(unsupportedDepth)).toThrow(ImageLoadError);

    // Truncated uncompressed pixel payload
    const truncatedRaw = buildTga({
      imageType: 2,
      width: 2,
      height: 2,
      pixelDepth: 32,
      pixelPayload: [0, 0, 0, 0], // Needs 16 bytes
    });
    expect(() => decodeTga(truncatedRaw)).toThrow(ImageLoadError);

    // Truncated RLE stream
    const truncatedRle = buildTga({
      imageType: 10,
      width: 2,
      height: 2,
      pixelDepth: 24,
      pixelPayload: [0x80, 10, 20], // Missing third byte of pixel
    });
    expect(() => decodeTga(truncatedRle)).toThrow(ImageLoadError);

    // Corrupted RLE run exceeding pixel count
    const overflowRle = buildTga({
      imageType: 11,
      width: 2,
      height: 1,
      pixelDepth: 8,
      pixelPayload: [0x83, 255], // Run of 4 for a 2-pixel image
    });
    expect(() => decodeTga(overflowRle)).toThrow(ImageLoadError);
  });

  it('throws ExportError when encodeTga32 receives invalid dimensions or buffer length', () => {
    expect(() => encodeTga32(0, 2, new Uint8Array(0))).toThrow(ExportError);
    expect(() => encodeTga32(2, 2, new Uint8Array(12))).toThrow(ExportError);
  });
});
