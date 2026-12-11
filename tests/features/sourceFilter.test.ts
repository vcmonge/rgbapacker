import { describe, expect, it } from 'vitest';
import {
  filterSourcesForMode,
  isSourceCompatibleWithMode,
} from '../../src/features/channel-mapping';
import type { ImageMode, ImageSourceMeta } from '../../src/shared/types';

function createSourceMeta(sourceId: string, name: string, mode: ImageMode): ImageSourceMeta {
  const availableChannels =
    mode === 'L'
      ? (['L'] as const)
      : mode === 'RGB'
        ? (['R', 'G', 'B'] as const)
        : (['R', 'G', 'B', 'A'] as const);

  return {
    sourceId,
    name,
    width: 64,
    height: 64,
    mode,
    availableChannels,
    size: 1024,
    lastModified: 1,
    warnings: [],
  };
}

describe('sourceFilter', () => {
  const graySource = createSourceMeta('src-l', 'roughness.png', 'L');
  const rgbSource = createSourceMeta('src-rgb', 'albedo.png', 'RGB');
  const rgbaSource = createSourceMeta('src-rgba', 'packed.tga', 'RGBA');
  const allSources = [graySource, rgbSource, rgbaSource];

  it('returns only grayscale (L) images for grayscale mode', () => {
    expect(filterSourcesForMode(allSources, 'grayscale')).toEqual([graySource]);
    expect(isSourceCompatibleWithMode(graySource, 'grayscale')).toBe(true);
    expect(isSourceCompatibleWithMode(rgbSource, 'grayscale')).toBe(false);
    expect(isSourceCompatibleWithMode(rgbaSource, 'grayscale')).toBe(false);
  });

  it('returns only RGB and RGBA images for channel mode', () => {
    expect(filterSourcesForMode(allSources, 'channel')).toEqual([rgbSource, rgbaSource]);
    expect(isSourceCompatibleWithMode(graySource, 'channel')).toBe(false);
    expect(isSourceCompatibleWithMode(rgbSource, 'channel')).toBe(true);
    expect(isSourceCompatibleWithMode(rgbaSource, 'channel')).toBe(true);
  });
});
