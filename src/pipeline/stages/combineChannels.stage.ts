import type { PackedImage } from '../../shared/types/image';
import { ValidationError } from '../core/errors';
import type { PipelineStage } from '../core/pipeline';
import type { ExtractChannelsOutput } from './extractChannels.stage';

export type CombineChannelsInput = ExtractChannelsOutput;

export const combineChannelsStage: PipelineStage<CombineChannelsInput, PackedImage> = {
  name: 'combineChannels',
  execute(input) {
    const { width, height, includeAlpha, channels } = input;
    const pixelCount = width * height;

    if (includeAlpha) {
      const alphaPlane = channels.A;
      if (!alphaPlane) {
        throw new ValidationError('Alpha channel plane is required for RGBA packing.');
      }

      const data = new Uint8Array(new ArrayBuffer(pixelCount * 4));
      for (let i = 0; i < pixelCount; i += 1) {
        const offset = i * 4;
        data[offset] = channels.R[i] ?? 0;
        data[offset + 1] = channels.G[i] ?? 0;
        data[offset + 2] = channels.B[i] ?? 0;
        data[offset + 3] = alphaPlane[i] ?? 0;
      }

      return {
        width,
        height,
        mode: 'RGBA',
        data,
      };
    }

    const data = new Uint8Array(new ArrayBuffer(pixelCount * 3));
    for (let i = 0; i < pixelCount; i += 1) {
      const offset = i * 3;
      data[offset] = channels.R[i] ?? 0;
      data[offset + 1] = channels.G[i] ?? 0;
      data[offset + 2] = channels.B[i] ?? 0;
    }

    return {
      width,
      height,
      mode: 'RGB',
      data,
    };
  },
};
