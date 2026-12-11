import type { ImageSourceMeta } from '../../shared/types';

export type ChannelSourceMode = 'channel' | 'grayscale';

export function isSourceCompatibleWithMode(
  source: ImageSourceMeta,
  mode: ChannelSourceMode,
): boolean {
  if (mode === 'grayscale') {
    return source.mode === 'L';
  }
  return source.mode === 'RGB' || source.mode === 'RGBA';
}

export function filterSourcesForMode(
  sources: readonly ImageSourceMeta[],
  mode: ChannelSourceMode,
): ImageSourceMeta[] {
  return sources.filter((source) => isSourceCompatibleWithMode(source, mode));
}
