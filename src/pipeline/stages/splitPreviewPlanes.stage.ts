import type { PackedImage, PreviewData, PreviewPlanes } from '../../shared/types/image';
import type { PipelineStage } from '../core/pipeline';

export const splitPreviewPlanesStage: PipelineStage<PackedImage, PreviewData> = {
  name: 'splitPreviewPlanes',
  execute(packed) {
    const { width, height, mode, data } = packed;
    const pixelCount = width * height;
    const rgbaByteLength = pixelCount * 4;

    const result = new Uint8ClampedArray(new ArrayBuffer(rgbaByteLength));
    const planeR = new Uint8ClampedArray(new ArrayBuffer(rgbaByteLength));
    const planeG = new Uint8ClampedArray(new ArrayBuffer(rgbaByteLength));
    const planeB = new Uint8ClampedArray(new ArrayBuffer(rgbaByteLength));

    if (mode === 'RGBA') {
      const planeA = new Uint8ClampedArray(new ArrayBuffer(rgbaByteLength));

      for (let i = 0; i < pixelCount; i += 1) {
        const offset = i * 4;
        const r = data[offset] ?? 0;
        const g = data[offset + 1] ?? 0;
        const b = data[offset + 2] ?? 0;
        const a = data[offset + 3] ?? 0;

        result[offset] = r;
        result[offset + 1] = g;
        result[offset + 2] = b;
        result[offset + 3] = a;

        planeR[offset] = r;
        planeR[offset + 1] = r;
        planeR[offset + 2] = r;
        planeR[offset + 3] = 255;

        planeG[offset] = g;
        planeG[offset + 1] = g;
        planeG[offset + 2] = g;
        planeG[offset + 3] = 255;

        planeB[offset] = b;
        planeB[offset + 1] = b;
        planeB[offset + 2] = b;
        planeB[offset + 3] = 255;

        planeA[offset] = a;
        planeA[offset + 1] = a;
        planeA[offset + 2] = a;
        planeA[offset + 3] = 255;
      }

      const planes: PreviewPlanes = {
        result,
        R: planeR,
        G: planeG,
        B: planeB,
        A: planeA,
      };

      return {
        width,
        height,
        mode,
        planes,
      };
    }

    for (let i = 0; i < pixelCount; i += 1) {
      const srcOffset = i * 3;
      const dstOffset = i * 4;
      const r = data[srcOffset] ?? 0;
      const g = data[srcOffset + 1] ?? 0;
      const b = data[srcOffset + 2] ?? 0;

      result[dstOffset] = r;
      result[dstOffset + 1] = g;
      result[dstOffset + 2] = b;
      result[dstOffset + 3] = 255;

      planeR[dstOffset] = r;
      planeR[dstOffset + 1] = r;
      planeR[dstOffset + 2] = r;
      planeR[dstOffset + 3] = 255;

      planeG[dstOffset] = g;
      planeG[dstOffset + 1] = g;
      planeG[dstOffset + 2] = g;
      planeG[dstOffset + 3] = 255;

      planeB[dstOffset] = b;
      planeB[dstOffset + 1] = b;
      planeB[dstOffset + 2] = b;
      planeB[dstOffset + 3] = 255;
    }

    const planes: PreviewPlanes = {
      result,
      R: planeR,
      G: planeG,
      B: planeB,
    };

    return {
      width,
      height,
      mode,
      planes,
    };
  },
};
