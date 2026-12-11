import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/pipeline/core/errors';
import { buildPreview } from '../../src/pipeline/workflows/buildPreview.pipeline';
import { exportImage } from '../../src/pipeline/workflows/exportImage.pipeline';
import { DEFAULT_CONSTANT_PREVIEW_SIZE } from '../../src/shared/constants';
import type { OutputChannel, RawImageBuffer } from '../../src/shared/types/image';
import type { ChannelMapping, ChannelMappings } from '../../src/shared/types/mapping';

function emptyMapping(outputChannel: OutputChannel): ChannelMapping {
  return {
    outputChannel,
    sourceType: 'channel',
    sourceId: null,
    sourceChannel: null,
    constant: null,
  };
}

function constantMapping(outputChannel: OutputChannel, constant: number | null): ChannelMapping {
  return {
    outputChannel,
    sourceType: 'constant',
    sourceId: null,
    sourceChannel: null,
    constant,
  };
}

function createMappings(overrides: Partial<ChannelMappings> = {}): ChannelMappings {
  return {
    R: emptyMapping('R'),
    G: emptyMapping('G'),
    B: emptyMapping('B'),
    A: emptyMapping('A'),
    ...overrides,
  };
}

function createRgbSource(sourceId: string, width: number, height: number, fill: [number, number, number]): RawImageBuffer {
  const data = new Uint8Array(width * height * 3);
  for (let i = 0; i < width * height; i += 1) {
    data[i * 3] = fill[0];
    data[i * 3 + 1] = fill[1];
    data[i * 3 + 2] = fill[2];
  }
  return {
    sourceId,
    name: `${sourceId}.png`,
    width,
    height,
    mode: 'RGB',
    availableChannels: ['R', 'G', 'B'],
    data,
    warnings: [],
  };
}

describe('buildPreview progressive pipeline', () => {
  it('builds only assigned channel planes and omits Result until R, G, and B are all assigned', async () => {
    const source = createRgbSource('tex-a', 2, 2, [120, 45, 200]);
    const sources = new Map<string, RawImageBuffer>([[source.sourceId, source]]);

    const preview = await buildPreview({
      mappings: createMappings({
        R: {
          outputChannel: 'R',
          sourceType: 'channel',
          sourceId: source.sourceId,
          sourceChannel: 'R',
          constant: null,
        },
      }),
      sources,
      includeAlpha: false,
    });

    expect(preview.width).toBe(2);
    expect(preview.height).toBe(2);
    expect(preview.mode).toBe('RGB');
    expect(preview.planes.R).toBeDefined();
    expect(preview.planes.G).toBeUndefined();
    expect(preview.planes.B).toBeUndefined();
    expect(preview.planes.A).toBeUndefined();
    expect(preview.planes.result).toBeUndefined();

    expect(Array.from(preview.planes.R!.slice(0, 4))).toEqual([120, 120, 120, 255]);
  });

  it('uses 256x256 temporary resolution when only constant channels are assigned with no source images', async () => {
    const preview = await buildPreview({
      mappings: createMappings({
        R: constantMapping('R', 88),
        G: constantMapping('G', 90),
        B: constantMapping('B', 100),
        A: constantMapping('A', 22),
      }),
      sources: new Map(),
      includeAlpha: true,
    });

    expect(preview.width).toBe(DEFAULT_CONSTANT_PREVIEW_SIZE);
    expect(preview.height).toBe(DEFAULT_CONSTANT_PREVIEW_SIZE);
    expect(preview.mode).toBe('RGBA');
    expect(preview.planes.result).toBeDefined();
    expect(preview.planes.R).toBeDefined();
    expect(preview.planes.G).toBeDefined();
    expect(preview.planes.B).toBeDefined();
    expect(preview.planes.A).toBeDefined();

    expect(Array.from(preview.planes.result!.slice(0, 4))).toEqual([88, 90, 100, 22]);
    expect(Array.from(preview.planes.G!.slice(0, 4))).toEqual([90, 90, 90, 255]);
    expect(Array.from(preview.planes.A!.slice(0, 4))).toEqual([22, 22, 22, 255]);
  });

  it('builds Result in RGB mode when R, G, and B are assigned and A is unassigned', async () => {
    const source = createRgbSource('tex-a', 2, 2, [10, 20, 30]);
    const sources = new Map<string, RawImageBuffer>([[source.sourceId, source]]);

    const preview = await buildPreview({
      mappings: createMappings({
        R: {
          outputChannel: 'R',
          sourceType: 'channel',
          sourceId: source.sourceId,
          sourceChannel: 'R',
          constant: null,
        },
        G: constantMapping('G', 128),
        B: constantMapping('B', 255),
      }),
      sources,
      includeAlpha: false,
    });

    expect(preview.width).toBe(2);
    expect(preview.height).toBe(2);
    expect(preview.mode).toBe('RGB');
    expect(preview.planes.result).toBeDefined();
    expect(preview.planes.A).toBeUndefined();
    expect(Array.from(preview.planes.result!.slice(0, 4))).toEqual([10, 128, 255, 255]);
  });

  it('treats an empty custom constant as unassigned without blocking other assigned channels', async () => {
    const preview = await buildPreview({
      mappings: createMappings({
        R: constantMapping('R', 88),
        G: constantMapping('G', null),
        B: constantMapping('B', 100),
      }),
      sources: new Map(),
      includeAlpha: false,
    });

    expect(preview.planes.R).toBeDefined();
    expect(preview.planes.G).toBeUndefined();
    expect(preview.planes.B).toBeDefined();
    expect(preview.planes.result).toBeUndefined();
  });

  it('still throws ValidationError when assigned image sources have mismatched resolutions', async () => {
    const small = createRgbSource('small', 2, 2, [10, 10, 10]);
    const large = createRgbSource('large', 4, 4, [20, 20, 20]);
    const sources = new Map<string, RawImageBuffer>([
      [small.sourceId, small],
      [large.sourceId, large],
    ]);

    await expect(
      buildPreview({
        mappings: createMappings({
          R: {
            outputChannel: 'R',
            sourceType: 'channel',
            sourceId: small.sourceId,
            sourceChannel: 'R',
            constant: null,
          },
          G: {
            outputChannel: 'G',
            sourceType: 'channel',
            sourceId: large.sourceId,
            sourceChannel: 'G',
            constant: null,
          },
        }),
        sources,
        includeAlpha: false,
      }),
    ).rejects.toThrow(ValidationError);
  });

  it('keeps export validation strict for constant-only mappings without a source image', async () => {
    await expect(
      exportImage({
        mappings: createMappings({
          R: constantMapping('R', 88),
          G: constantMapping('G', 90),
          B: constantMapping('B', 100),
        }),
        sources: new Map(),
        settings: {
          filename: 'packed_texture.png',
          format: 'PNG',
          includeAlpha: false,
        },
      }),
    ).rejects.toThrow(ValidationError);
  });
});
