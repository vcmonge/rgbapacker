import type { OutputChannel, PreviewData, PreviewPlanes } from '../../shared/types/image';
import type { PipelineStage } from '../core/pipeline';
import { extractChannelPlane } from './extractChannels.stage';
import type { ResolvePreviewMappingsOutput } from './resolvePreviewMappings.stage';

export type BuildPreviewPlanesInput = ResolvePreviewMappingsOutput;

function buildGrayscalePreviewPlane(
  channelData: Uint8Array<ArrayBuffer>,
  pixelCount: number,
): Uint8ClampedArray<ArrayBuffer> {
  const rgba = new Uint8ClampedArray(new ArrayBuffer(pixelCount * 4));
  for (let i = 0; i < pixelCount; i += 1) {
    const value = channelData[i] ?? 0;
    const offset = i * 4;
    rgba[offset] = value;
    rgba[offset + 1] = value;
    rgba[offset + 2] = value;
    rgba[offset + 3] = 255;
  }
  return rgba;
}

export const buildPreviewPlanesStage: PipelineStage<BuildPreviewPlanesInput, PreviewData> = {
  name: 'buildPreviewPlanes',
  execute(input) {
    const { width, height, activeChannels, mappings, sources } = input;
    const pixelCount = width * height;

    const extracted: Partial<Record<OutputChannel, Uint8Array<ArrayBuffer>>> = {};
    const planes: PreviewPlanes = {};

    for (const channel of activeChannels) {
      const channelData = extractChannelPlane(mappings[channel], sources, pixelCount);
      extracted[channel] = channelData;
      planes[channel] = buildGrayscalePreviewPlane(channelData, pixelCount);
    }

    const rawR = extracted.R;
    const rawG = extracted.G;
    const rawB = extracted.B;
    const rawA = extracted.A;

    if (rawR && rawG && rawB) {
      const result = new Uint8ClampedArray(new ArrayBuffer(pixelCount * 4));
      if (rawA) {
        for (let i = 0; i < pixelCount; i += 1) {
          const offset = i * 4;
          result[offset] = rawR[i] ?? 0;
          result[offset + 1] = rawG[i] ?? 0;
          result[offset + 2] = rawB[i] ?? 0;
          result[offset + 3] = rawA[i] ?? 0;
        }
      } else {
        for (let i = 0; i < pixelCount; i += 1) {
          const offset = i * 4;
          result[offset] = rawR[i] ?? 0;
          result[offset + 1] = rawG[i] ?? 0;
          result[offset + 2] = rawB[i] ?? 0;
          result[offset + 3] = 255;
        }
      }
      planes.result = result;
    }

    return {
      width,
      height,
      mode: rawA ? 'RGBA' : 'RGB',
      planes,
    };
  },
};
