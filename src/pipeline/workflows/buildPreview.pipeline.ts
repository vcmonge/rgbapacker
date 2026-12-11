import type { PreviewData } from '../../shared/types/image';
import { createPipeline } from '../core/pipeline';
import { combineChannelsStage } from '../stages/combineChannels.stage';
import { extractChannelsStage } from '../stages/extractChannels.stage';
import { splitPreviewPlanesStage } from '../stages/splitPreviewPlanes.stage';
import {
  validateMappingsStage,
  type ValidateMappingsInput,
} from '../stages/validateMappings.stage';

export type BuildPreviewInput = ValidateMappingsInput;

export const buildPreviewPipeline = createPipeline<BuildPreviewInput>()
  .pipe(validateMappingsStage)
  .pipe(extractChannelsStage)
  .pipe(combineChannelsStage)
  .pipe(splitPreviewPlanesStage)
  .build('buildPreview');

export async function buildPreview(input: BuildPreviewInput): Promise<PreviewData> {
  return buildPreviewPipeline.execute(input);
}
