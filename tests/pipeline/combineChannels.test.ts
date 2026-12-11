import { describe, expect, it } from 'vitest';
import { combineChannelsStage } from '../../src/pipeline/stages/combineChannels.stage';
import { extractChannelsStage } from '../../src/pipeline/stages/extractChannels.stage';
import { validateMappingsStage } from '../../src/pipeline/stages/validateMappings.stage';
import type { ImageMode, PackedImage, RawImageBuffer } from '../../src/shared/types/image';
import type { ChannelMappings } from '../../src/shared/types/mapping';

function makeSource(
  sourceId: string,
  name: string,
  width: number,
  height: number,
  mode: ImageMode,
  pixels: number[],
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
    data: new Uint8Array(pixels),
    warnings: [],
  };
}

async function runPack(
  mappings: ChannelMappings,
  sources: ReadonlyMap<string, RawImageBuffer>,
  includeAlpha: boolean,
): Promise<PackedImage> {
  const validated = await validateMappingsStage.execute({ mappings, sources, includeAlpha });
  const extracted = await extractChannelsStage.execute(validated);
  return combineChannelsStage.execute(extracted);
}

describe('extractChannelsStage + combineChannelsStage', () => {
  it('combines three L sources into exact RGB output', async () => {
    const srcR = makeSource('r', 'metallic.png', 2, 1, 'L', [10, 200]);
    const srcG = makeSource('g', 'emissive.png', 2, 1, 'L', [20, 150]);
    const srcB = makeSource('b', 'roughness.png', 2, 1, 'L', [30, 50]);

    const sources = new Map<string, RawImageBuffer>([
      [srcR.sourceId, srcR],
      [srcG.sourceId, srcG],
      [srcB.sourceId, srcB],
    ]);

    const mappings: ChannelMappings = {
      R: { outputChannel: 'R', sourceType: 'channel', sourceId: 'r', sourceChannel: 'L', constant: null },
      G: { outputChannel: 'G', sourceType: 'channel', sourceId: 'g', sourceChannel: 'L', constant: null },
      B: { outputChannel: 'B', sourceType: 'channel', sourceId: 'b', sourceChannel: 'L', constant: null },
      A: { outputChannel: 'A', sourceType: 'channel', sourceId: null, sourceChannel: null, constant: null },
    };

    const packed = await runPack(mappings, sources, false);
    expect(packed.width).toBe(2);
    expect(packed.height).toBe(1);
    expect(packed.mode).toBe('RGB');
    expect(Array.from(packed.data)).toEqual([10, 20, 30, 200, 150, 50]);
  });

  it('extracts a single channel from RGB/RGBA and combines with constants 0, 255, and custom values', async () => {
    const srcRgba = makeSource('rgba', 'packed.tga', 2, 1, 'RGBA', [
      11, 22, 33, 44,
      55, 66, 77, 88,
    ]);
    const sources = new Map<string, RawImageBuffer>([[srcRgba.sourceId, srcRgba]]);

    const mappings: ChannelMappings = {
      R: { outputChannel: 'R', sourceType: 'channel', sourceId: 'rgba', sourceChannel: 'B', constant: null },
      G: { outputChannel: 'G', sourceType: 'constant', sourceId: null, sourceChannel: null, constant: 0 },
      B: { outputChannel: 'B', sourceType: 'constant', sourceId: null, sourceChannel: null, constant: 255 },
      A: { outputChannel: 'A', sourceType: 'constant', sourceId: null, sourceChannel: null, constant: 128 },
    };

    const packed = await runPack(mappings, sources, true);
    expect(packed.mode).toBe('RGBA');
    expect(Array.from(packed.data)).toEqual([
      33, 0, 255, 128,
      77, 0, 255, 128,
    ]);
  });

  it('uses exact integer grayscale formula Math.floor((299*r + 587*g + 114*b) / 1000) and passes L sources directly', async () => {
    const srcRgb = makeSource('rgb', 'color.png', 2, 1, 'RGB', [
      100, 50, 0, // (29900 + 29350 + 0) / 1000 = 59.25 -> 59
      255, 255, 255, // -> 255
    ]);
    const srcL = makeSource('l', 'height.png', 2, 1, 'L', [77, 188]);
    const sources = new Map<string, RawImageBuffer>([
      [srcRgb.sourceId, srcRgb],
      [srcL.sourceId, srcL],
    ]);

    const mappings: ChannelMappings = {
      R: { outputChannel: 'R', sourceType: 'grayscale', sourceId: 'rgb', sourceChannel: null, constant: null },
      G: { outputChannel: 'G', sourceType: 'grayscale', sourceId: 'l', sourceChannel: null, constant: null },
      B: { outputChannel: 'B', sourceType: 'constant', sourceId: null, sourceChannel: null, constant: 0 },
      A: { outputChannel: 'A', sourceType: 'channel', sourceId: null, sourceChannel: null, constant: null },
    };

    const packed = await runPack(mappings, sources, false);
    expect(packed.mode).toBe('RGB');
    expect(Array.from(packed.data)).toEqual([
      59, 77, 0,
      255, 188, 0,
    ]);
  });

  it('combines into RGBA without mutating source buffers and preserves exact RGB when A = 0', async () => {
    const originalPixels = [
      123, 45, 200, 0,
      10, 20, 30, 255,
    ];
    const srcRgba = makeSource('rgba', 'transparent.png', 2, 1, 'RGBA', originalPixels);
    const sources = new Map<string, RawImageBuffer>([[srcRgba.sourceId, srcRgba]]);

    const mappings: ChannelMappings = {
      R: { outputChannel: 'R', sourceType: 'channel', sourceId: 'rgba', sourceChannel: 'R', constant: null },
      G: { outputChannel: 'G', sourceType: 'channel', sourceId: 'rgba', sourceChannel: 'G', constant: null },
      B: { outputChannel: 'B', sourceType: 'channel', sourceId: 'rgba', sourceChannel: 'B', constant: null },
      A: { outputChannel: 'A', sourceType: 'channel', sourceId: 'rgba', sourceChannel: 'A', constant: null },
    };

    const packed = await runPack(mappings, sources, true);
    expect(packed.mode).toBe('RGBA');
    expect(Array.from(packed.data)).toEqual(originalPixels);

    // Mutate output buffer and verify source buffer remains completely untouched
    packed.data.fill(0);
    expect(Array.from(srcRgba.data)).toEqual(originalPixels);
  });
});
