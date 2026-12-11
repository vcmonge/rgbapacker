import { describe, expect, it } from 'vitest';
import { decodePng } from '../../src/pipeline/codecs/pngCodec';
import { decodeTga } from '../../src/pipeline/codecs/tgaCodec';
import { ExportError } from '../../src/pipeline/core/errors';
import { exportImage } from '../../src/pipeline/workflows/exportImage.pipeline';
import type { RawImageBuffer } from '../../src/shared/types/image';
import type { ChannelMappings } from '../../src/shared/types/mapping';

function createRgbaSource(): RawImageBuffer {
  return {
    sourceId: 'src-rgba',
    name: 'texture.png',
    width: 2,
    height: 1,
    mode: 'RGBA',
    availableChannels: ['R', 'G', 'B', 'A'],
    data: new Uint8Array([
      123, 45, 200, 0, // Transparent pixel with non-zero RGB
      10, 20, 30, 255, // Opaque pixel
    ]),
    warnings: [],
  };
}

describe('exportImage pipeline', () => {
  it('exports 24-bit RGB PNG when includeAlpha is false', async () => {
    const src = createRgbaSource();
    const sources = new Map<string, RawImageBuffer>([[src.sourceId, src]]);
    const mappings: ChannelMappings = {
      R: { outputChannel: 'R', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'R', constant: null },
      G: { outputChannel: 'G', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'G', constant: null },
      B: { outputChannel: 'B', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'B', constant: null },
      A: { outputChannel: 'A', sourceType: 'channel', sourceId: null, sourceChannel: null, constant: null },
    };

    const result = await exportImage({
      mappings,
      sources,
      settings: {
        filename: 'packed_texture.png',
        format: 'PNG',
        includeAlpha: false,
      },
    });

    expect(result.filename).toBe('packed_texture.png');
    expect(result.mimeType).toBe('image/png');

    const decoded = decodePng(result.bytes);
    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(1);
    expect(decoded.mode).toBe('RGB');
    expect(Array.from(decoded.data)).toEqual([123, 45, 200, 10, 20, 30]);
  });

  it('exports 32-bit RGBA PNG when includeAlpha is true and preserves RGB where A = 0', async () => {
    const src = createRgbaSource();
    const sources = new Map<string, RawImageBuffer>([[src.sourceId, src]]);
    const mappings: ChannelMappings = {
      R: { outputChannel: 'R', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'R', constant: null },
      G: { outputChannel: 'G', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'G', constant: null },
      B: { outputChannel: 'B', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'B', constant: null },
      A: { outputChannel: 'A', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'A', constant: null },
    };

    const result = await exportImage({
      mappings,
      sources,
      settings: {
        filename: 'packed_alpha.tga', // Normalized to .png because format is PNG
        format: 'PNG',
        includeAlpha: true,
      },
    });

    expect(result.filename).toBe('packed_alpha.png');
    expect(result.mimeType).toBe('image/png');

    const decoded = decodePng(result.bytes);
    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(1);
    expect(decoded.mode).toBe('RGBA');
    expect(Array.from(decoded.data)).toEqual([123, 45, 200, 0, 10, 20, 30, 255]);
  });

  it('exports 32-bit TGA when includeAlpha is true, normalizes .png extension to .tga, and preserves RGB where A = 0', async () => {
    const src = createRgbaSource();
    const sources = new Map<string, RawImageBuffer>([[src.sourceId, src]]);
    const mappings: ChannelMappings = {
      R: { outputChannel: 'R', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'R', constant: null },
      G: { outputChannel: 'G', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'G', constant: null },
      B: { outputChannel: 'B', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'B', constant: null },
      A: { outputChannel: 'A', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'A', constant: null },
    };

    const result = await exportImage({
      mappings,
      sources,
      settings: {
        filename: 'packed_texture.png',
        format: 'TGA',
        includeAlpha: true,
      },
    });

    expect(result.filename).toBe('packed_texture.tga');
    expect(result.mimeType).toBe('image/x-tga');

    const decoded = decodeTga(result.bytes);
    expect(decoded.width).toBe(2);
    expect(decoded.height).toBe(1);
    expect(decoded.mode).toBe('RGBA');
    expect(Array.from(decoded.data)).toEqual([123, 45, 200, 0, 10, 20, 30, 255]);
  });

  it('rejects exporting TGA when includeAlpha is false with ExportError', async () => {
    const src = createRgbaSource();
    const sources = new Map<string, RawImageBuffer>([[src.sourceId, src]]);
    const mappings: ChannelMappings = {
      R: { outputChannel: 'R', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'R', constant: null },
      G: { outputChannel: 'G', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'G', constant: null },
      B: { outputChannel: 'B', sourceType: 'channel', sourceId: src.sourceId, sourceChannel: 'B', constant: null },
      A: { outputChannel: 'A', sourceType: 'channel', sourceId: null, sourceChannel: null, constant: null },
    };

    await expect(
      exportImage({
        mappings,
        sources,
        settings: {
          filename: 'packed_texture.tga',
          format: 'TGA',
          includeAlpha: false,
        },
      }),
    ).rejects.toThrow(ExportError);
  });
});
