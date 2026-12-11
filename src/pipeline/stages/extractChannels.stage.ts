import type { ChannelName, ImageMode, RawImageBuffer } from '../../shared/types/image';
import type { ChannelMapping } from '../../shared/types/mapping';
import { ValidationError } from '../core/errors';
import type { PipelineStage } from '../core/pipeline';
import type { ValidateMappingsOutput } from './validateMappings.stage';

export type ExtractChannelsInput = ValidateMappingsOutput;

export interface ExtractedChannelPlanes {
  R: Uint8Array<ArrayBuffer>;
  G: Uint8Array<ArrayBuffer>;
  B: Uint8Array<ArrayBuffer>;
  A?: Uint8Array<ArrayBuffer>;
}

export interface ExtractChannelsOutput {
  width: number;
  height: number;
  includeAlpha: boolean;
  channels: ExtractedChannelPlanes;
}

function getStrideForMode(mode: ImageMode): 1 | 3 | 4 {
  switch (mode) {
    case 'L':
      return 1;
    case 'RGB':
      return 3;
    case 'RGBA':
      return 4;
  }
}

function getChannelOffset(channel: ChannelName, mode: ImageMode): number {
  if (mode === 'L') {
    if (channel !== 'L') {
      throw new ValidationError(`Channel "${channel}" is not available on grayscale source.`);
    }
    return 0;
  }

  switch (channel) {
    case 'R':
      return 0;
    case 'G':
      return 1;
    case 'B':
      return 2;
    case 'A':
      if (mode !== 'RGBA') {
        throw new ValidationError(`Channel "A" is not available on ${mode} source.`);
      }
      return 3;
    case 'L':
      throw new ValidationError(`Channel "L" is not available on ${mode} source.`);
  }
}

export function extractChannelPlane(
  mapping: ChannelMapping,
  sources: ReadonlyMap<string, RawImageBuffer>,
  pixelCount: number,
): Uint8Array<ArrayBuffer> {
  const plane = new Uint8Array(new ArrayBuffer(pixelCount));

  if (mapping.sourceType === 'constant') {
    if (
      mapping.constant === null ||
      !Number.isInteger(mapping.constant) ||
      mapping.constant < 0 ||
      mapping.constant > 255
    ) {
      throw new ValidationError(
        `Channel ${mapping.outputChannel} requires an integer constant between 0 and 255.`,
      );
    }
    plane.fill(mapping.constant);
    return plane;
  }

  if (!mapping.sourceId) {
    throw new ValidationError(`Channel ${mapping.outputChannel} has no source image assigned.`);
  }

  const source = sources.get(mapping.sourceId);
  if (!source) {
    throw new ValidationError(`Channel ${mapping.outputChannel} has no source image assigned.`);
  }

  const stride = getStrideForMode(source.mode);

  if (mapping.sourceType === 'grayscale') {
    if (source.mode === 'L') {
      plane.set(source.data.subarray(0, pixelCount));
      return plane;
    }

    for (let i = 0; i < pixelCount; i += 1) {
      const offset = i * stride;
      const r = source.data[offset] ?? 0;
      const g = source.data[offset + 1] ?? 0;
      const b = source.data[offset + 2] ?? 0;
      plane[i] = Math.floor((299 * r + 587 * g + 114 * b) / 1000);
    }
    return plane;
  }

  if (mapping.sourceChannel === null) {
    throw new ValidationError(
      `Channel ${mapping.outputChannel} requests unavailable source channel "none" on "${source.name}".`,
    );
  }

  const channelOffset = getChannelOffset(mapping.sourceChannel, source.mode);
  if (stride === 1) {
    plane.set(source.data.subarray(0, pixelCount));
    return plane;
  }

  for (let i = 0; i < pixelCount; i += 1) {
    plane[i] = source.data[i * stride + channelOffset] ?? 0;
  }
  return plane;
}

export const extractChannelsStage: PipelineStage<ExtractChannelsInput, ExtractChannelsOutput> = {
  name: 'extractChannels',
  execute(input) {
    const { width, height, includeAlpha, mappings, sources } = input;
    const pixelCount = width * height;

    const channels: ExtractedChannelPlanes = {
      R: extractChannelPlane(mappings.R, sources, pixelCount),
      G: extractChannelPlane(mappings.G, sources, pixelCount),
      B: extractChannelPlane(mappings.B, sources, pixelCount),
    };

    if (includeAlpha) {
      channels.A = extractChannelPlane(mappings.A, sources, pixelCount);
    }

    return {
      width,
      height,
      includeAlpha,
      channels,
    };
  },
};
