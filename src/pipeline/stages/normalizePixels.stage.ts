import type { ChannelName, ImageMode, RawImageBuffer } from '../../shared/types/image';
import { ImageLoadError } from '../core/errors';
import type { PipelineStage } from '../core/pipeline';
import type { DecodeImageOutput } from './decodeImage.stage';

export type NormalizePixelsInput = DecodeImageOutput;

const CHANNELS_L = ['L'] as const;
const CHANNELS_RGB = ['R', 'G', 'B'] as const;
const CHANNELS_RGBA = ['R', 'G', 'B', 'A'] as const;

export function getAvailableChannels(mode: ImageMode): readonly ChannelName[] {
  switch (mode) {
    case 'L':
      return CHANNELS_L;
    case 'RGB':
      return CHANNELS_RGB;
    case 'RGBA':
      return CHANNELS_RGBA;
  }
}

function channelCountForMode(mode: ImageMode): 1 | 3 | 4 {
  switch (mode) {
    case 'L':
      return 1;
    case 'RGB':
      return 3;
    case 'RGBA':
      return 4;
  }
}

export const normalizePixelsStage: PipelineStage<NormalizePixelsInput, RawImageBuffer> = {
  name: 'normalizePixels',
  execute(input: NormalizePixelsInput): RawImageBuffer {
    const { sourceId, fileName, width, height, mode, data, warnings } = input;

    if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
      throw new ImageLoadError(
        `Invalid image dimensions for "${fileName}": ${width}x${height}.`,
      );
    }

    const expectedLength = width * height * channelCountForMode(mode);
    if (data.length !== expectedLength) {
      throw new ImageLoadError(
        `Invalid pixel buffer length for "${fileName}": expected ${expectedLength} bytes for ${width}x${height} ${mode}, got ${data.length}.`,
      );
    }

    return {
      sourceId,
      name: fileName,
      width,
      height,
      mode,
      availableChannels: getAvailableChannels(mode),
      data,
      warnings,
    };
  },
};
