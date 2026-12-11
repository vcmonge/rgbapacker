import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/pipeline/core/errors';
import { validateMappingsStage } from '../../src/pipeline/stages/validateMappings.stage';
import type { ImageMode, RawImageBuffer } from '../../src/shared/types/image';
import type { ChannelMapping, ChannelMappings } from '../../src/shared/types/mapping';

function createSource(
  sourceId: string,
  name: string,
  width: number,
  height: number,
  mode: ImageMode,
): RawImageBuffer {
  const availableChannels =
    mode === 'L'
      ? (['L'] as const)
      : mode === 'RGB'
        ? (['R', 'G', 'B'] as const)
        : (['R', 'G', 'B', 'A'] as const);

  return {
    sourceId,
    name,
    width,
    height,
    mode,
    availableChannels,
    data: new Uint8Array(width * height * availableChannels.length),
    warnings: [],
  };
}

function channelMap(
  outputChannel: ChannelMapping['outputChannel'],
  sourceId: string | null,
  sourceChannel: ChannelMapping['sourceChannel'],
): ChannelMapping {
  return {
    outputChannel,
    sourceType: 'channel',
    sourceId,
    sourceChannel,
    constant: null,
  };
}

function constantMap(
  outputChannel: ChannelMapping['outputChannel'],
  constant: number | null,
): ChannelMapping {
  return {
    outputChannel,
    sourceType: 'constant',
    sourceId: null,
    sourceChannel: null,
    constant,
  };
}

describe('validateMappingsStage', () => {
  it('accepts valid RGB configuration and ignores unassigned A channel', async () => {
    const src = createSource('src-1', 'albedo.png', 4, 4, 'RGB');
    const sources = new Map<string, RawImageBuffer>([[src.sourceId, src]]);
    const mappings: ChannelMappings = {
      R: channelMap('R', 'src-1', 'R'),
      G: channelMap('G', 'src-1', 'G'),
      B: constantMap('B', 255),
      A: channelMap('A', null, null),
    };

    const result = await validateMappingsStage.execute({
      mappings,
      sources,
      includeAlpha: false,
    });

    expect(result.width).toBe(4);
    expect(result.height).toBe(4);
    expect(result.includeAlpha).toBe(false);
    expect(result.requiredChannels).toEqual(['R', 'G', 'B']);
  });

  it('accepts valid RGBA configuration across multiple same-resolution sources', async () => {
    const srcRgb = createSource('src-rgb', 'base.png', 8, 4, 'RGB');
    const srcL = createSource('src-l', 'roughness.png', 8, 4, 'L');
    const srcRgba = createSource('src-rgba', 'mask.tga', 8, 4, 'RGBA');
    const sources = new Map<string, RawImageBuffer>([
      [srcRgb.sourceId, srcRgb],
      [srcL.sourceId, srcL],
      [srcRgba.sourceId, srcRgba],
    ]);

    const mappings: ChannelMappings = {
      R: { outputChannel: 'R', sourceType: 'grayscale', sourceId: 'src-rgb', sourceChannel: null, constant: null },
      G: channelMap('G', 'src-l', 'L'),
      B: constantMap('B', 0),
      A: channelMap('A', 'src-rgba', 'A'),
    };

    const result = await validateMappingsStage.execute({
      mappings,
      sources,
      includeAlpha: true,
    });

    expect(result.width).toBe(8);
    expect(result.height).toBe(4);
    expect(result.includeAlpha).toBe(true);
    expect(result.requiredChannels).toEqual(['R', 'G', 'B', 'A']);
  });

  it('rejects mismatched resolutions across assigned sources', () => {
    const srcA = createSource('a', 'a.png', 4, 4, 'L');
    const srcB = createSource('b', 'b.png', 8, 4, 'L');
    const sources = new Map<string, RawImageBuffer>([
      [srcA.sourceId, srcA],
      [srcB.sourceId, srcB],
    ]);

    const mappings: ChannelMappings = {
      R: channelMap('R', 'a', 'L'),
      G: channelMap('G', 'b', 'L'),
      B: constantMap('B', 0),
      A: channelMap('A', null, null),
    };

    expect(() =>
      validateMappingsStage.execute({ mappings, sources, includeAlpha: false }),
    ).toThrow(ValidationError);
  });

  it('rejects unavailable source channels on L and RGB sources', () => {
    const srcL = createSource('l', 'gray.png', 4, 4, 'L');
    const srcRgb = createSource('rgb', 'color.png', 4, 4, 'RGB');
    const sources = new Map<string, RawImageBuffer>([
      [srcL.sourceId, srcL],
      [srcRgb.sourceId, srcRgb],
    ]);

    // Requesting 'A' from an 'L' source
    const mappingsFromL: ChannelMappings = {
      R: channelMap('R', 'l', 'A'),
      G: constantMap('G', 0),
      B: constantMap('B', 0),
      A: channelMap('A', null, null),
    };
    expect(() =>
      validateMappingsStage.execute({ mappings: mappingsFromL, sources, includeAlpha: false }),
    ).toThrow(ValidationError);

    // Requesting 'A' from an 'RGB' source
    const mappingsFromRgb: ChannelMappings = {
      R: channelMap('R', 'rgb', 'R'),
      G: channelMap('G', 'rgb', 'G'),
      B: channelMap('B', 'rgb', 'B'),
      A: channelMap('A', 'rgb', 'A'),
    };
    expect(() =>
      validateMappingsStage.execute({ mappings: mappingsFromRgb, sources, includeAlpha: true }),
    ).toThrow(ValidationError);
  });

  it('rejects constants-only configurations with no source image', () => {
    const sources = new Map<string, RawImageBuffer>();
    const mappings: ChannelMappings = {
      R: constantMap('R', 0),
      G: constantMap('G', 128),
      B: constantMap('B', 255),
      A: constantMap('A', 255),
    };

    expect(() =>
      validateMappingsStage.execute({ mappings, sources, includeAlpha: false }),
    ).toThrow(ValidationError);
    expect(() =>
      validateMappingsStage.execute({ mappings, sources, includeAlpha: true }),
    ).toThrow(ValidationError);
  });

  it('rejects null, negative, non-integer, and > 255 constants', () => {
    const src = createSource('s', 'tex.png', 2, 2, 'L');
    const sources = new Map<string, RawImageBuffer>([[src.sourceId, src]]);

    for (const invalidValue of [null, -1, 12.5, 256, Number.NaN]) {
      const mappings: ChannelMappings = {
        R: channelMap('R', 's', 'L'),
        G: constantMap('G', invalidValue),
        B: constantMap('B', 0),
        A: channelMap('A', null, null),
      };

      expect(() =>
        validateMappingsStage.execute({ mappings, sources, includeAlpha: false }),
      ).toThrow(ValidationError);
    }
  });
});
