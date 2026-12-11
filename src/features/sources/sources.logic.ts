import type { ImageSourceMeta } from '../../shared/types';

export interface SourceFileIdentity {
  name: string;
  size: number;
  lastModified: number;
}

let fallbackSourceCounter = 0;

export function isDuplicateSource(
  file: SourceFileIdentity,
  sources: readonly ImageSourceMeta[],
): boolean {
  return sources.some(
    (source) =>
      source.name === file.name &&
      source.size === file.size &&
      source.lastModified === file.lastModified,
  );
}

export function formatSourceMetadata(meta: ImageSourceMeta): string {
  return `${meta.name} — ${meta.width}x${meta.height}, ${meta.mode}, ${meta.availableChannels.length} channel(s)`;
}

export function createSourceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  fallbackSourceCounter += 1;
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `src-${Date.now().toString(36)}-${fallbackSourceCounter}-${randomPart}`;
}
