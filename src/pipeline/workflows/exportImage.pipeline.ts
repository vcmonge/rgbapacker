import type { EncodedImage, ExportSettings } from '../../shared/types/export';
import type { RawImageBuffer } from '../../shared/types/image';
import type { ChannelMappings } from '../../shared/types/mapping';
import { createPipeline, type PipelineStage } from '../core/pipeline';
import { combineChannelsStage } from '../stages/combineChannels.stage';
import { encodeImageStage, type EncodeImageInput } from '../stages/encodeImage.stage';
import { extractChannelsStage } from '../stages/extractChannels.stage';
import {
  validateMappingsStage,
  type ValidateMappingsInput,
} from '../stages/validateMappings.stage';

export interface ExportImageInput {
  mappings: ChannelMappings;
  sources: ReadonlyMap<string, RawImageBuffer>;
  settings: ExportSettings;
}

const packChannelsPipeline = createPipeline<ValidateMappingsInput>()
  .pipe(validateMappingsStage)
  .pipe(extractChannelsStage)
  .pipe(combineChannelsStage)
  .build('packChannels');

const packForExportStage: PipelineStage<ExportImageInput, EncodeImageInput> = {
  name: 'packForExport',
  async execute(input) {
    const packed = await packChannelsPipeline.execute({
      mappings: input.mappings,
      sources: input.sources,
      includeAlpha: input.settings.includeAlpha,
    });

    return {
      packed,
      settings: input.settings,
    };
  },
};

export const exportImagePipeline = createPipeline<ExportImageInput>()
  .pipe(packForExportStage)
  .pipe(encodeImageStage)
  .build('exportImage');

export async function exportImage(input: ExportImageInput): Promise<EncodedImage> {
  return exportImagePipeline.execute(input);
}
