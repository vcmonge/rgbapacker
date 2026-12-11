import type { RawImageBuffer } from '../../shared/types/image';
import { createPipeline } from '../core/pipeline';
import { decodeImageStage } from '../stages/decodeImage.stage';
import { detectFormatStage, type DetectFormatInput } from '../stages/detectFormat.stage';
import { normalizePixelsStage } from '../stages/normalizePixels.stage';

export type IngestImageInput = DetectFormatInput;

export const ingestImagePipeline = createPipeline<IngestImageInput>()
  .pipe(detectFormatStage)
  .pipe(decodeImageStage)
  .pipe(normalizePixelsStage)
  .build('ingestImage');

export async function ingestImage(input: IngestImageInput): Promise<RawImageBuffer> {
  return ingestImagePipeline.execute(input);
}
