import type { ImageMode } from '../../shared/types/image';
import { decodePng } from '../codecs/pngCodec';
import { decodeTga } from '../codecs/tgaCodec';
import { decodeWebBitmap } from '../codecs/webBitmapDecoder';
import type { PipelineStage } from '../core/pipeline';
import type { DetectFormatOutput } from './detectFormat.stage';

export type DecodeImageInput = DetectFormatOutput;

export interface DecodeImageOutput {
  sourceId: string;
  fileName: string;
  width: number;
  height: number;
  mode: ImageMode;
  data: Uint8Array<ArrayBuffer>;
  warnings: string[];
}

export const decodeImageStage: PipelineStage<DecodeImageInput, DecodeImageOutput> = {
  name: 'decodeImage',
  async execute(input: DecodeImageInput): Promise<DecodeImageOutput> {
    const { sourceId, fileName, bytes, format } = input;

    let decoded: {
      width: number;
      height: number;
      mode: ImageMode;
      data: Uint8Array<ArrayBuffer>;
      warnings: string[];
    };

    switch (format) {
      case 'PNG':
        decoded = decodePng(bytes);
        break;
      case 'TGA':
        decoded = decodeTga(bytes);
        break;
      case 'JPG':
      case 'WEBP':
        decoded = await decodeWebBitmap(bytes, format);
        break;
    }

    return {
      sourceId,
      fileName,
      width: decoded.width,
      height: decoded.height,
      mode: decoded.mode,
      data: decoded.data,
      warnings: decoded.warnings,
    };
  },
};
