import type { PreviewData } from '../../shared/types/image';
import { createPipeline } from '../core/pipeline';
import { buildPreviewPlanesStage } from '../stages/buildPreviewPlanes.stage';
import {
  resolvePreviewMappingsStage,
  type ResolvePreviewMappingsInput,
} from '../stages/resolvePreviewMappings.stage';

export type BuildPreviewInput = ResolvePreviewMappingsInput;

export const buildPreviewPipeline = createPipeline<BuildPreviewInput>()
  .pipe(resolvePreviewMappingsStage)
  .pipe(buildPreviewPlanesStage)
  .build('buildPreview');

export async function buildPreview(input: BuildPreviewInput): Promise<PreviewData> {
  return buildPreviewPipeline.execute(input);
}
