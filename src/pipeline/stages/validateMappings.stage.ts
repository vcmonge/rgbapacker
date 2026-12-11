import type { OutputChannel, RawImageBuffer } from '../../shared/types/image';
import type { ChannelMappings } from '../../shared/types/mapping';
import { ValidationError } from '../core/errors';
import type { PipelineStage } from '../core/pipeline';

export interface ValidateMappingsInput {
  mappings: ChannelMappings;
  sources: ReadonlyMap<string, RawImageBuffer>;
  includeAlpha: boolean;
}

export interface ValidateMappingsOutput {
  width: number;
  height: number;
  includeAlpha: boolean;
  requiredChannels: readonly OutputChannel[];
  mappings: ChannelMappings;
  sources: ReadonlyMap<string, RawImageBuffer>;
}

const RGB_CHANNELS: readonly OutputChannel[] = ['R', 'G', 'B'];
const RGBA_CHANNELS: readonly OutputChannel[] = ['R', 'G', 'B', 'A'];

export const validateMappingsStage: PipelineStage<ValidateMappingsInput, ValidateMappingsOutput> = {
  name: 'validateMappings',
  execute(input) {
    const { mappings, sources, includeAlpha } = input;
    const requiredChannels = includeAlpha ? RGBA_CHANNELS : RGB_CHANNELS;

    let expectedWidth: number | null = null;
    let expectedHeight: number | null = null;

    for (const channel of requiredChannels) {
      const mapping = mappings[channel];

      if (mapping.sourceType === 'constant') {
        if (
          mapping.constant === null ||
          !Number.isInteger(mapping.constant) ||
          mapping.constant < 0 ||
          mapping.constant > 255
        ) {
          throw new ValidationError(
            `Channel ${channel} requires an integer constant between 0 and 255.`,
          );
        }
        continue;
      }

      if (!mapping.sourceId) {
        throw new ValidationError(`Channel ${channel} has no source image assigned.`);
      }

      const source = sources.get(mapping.sourceId);
      if (!source) {
        throw new ValidationError(`Channel ${channel} has no source image assigned.`);
      }

      if (mapping.sourceType === 'channel') {
        if (
          mapping.sourceChannel === null ||
          !source.availableChannels.includes(mapping.sourceChannel)
        ) {
          throw new ValidationError(
            `Channel ${channel} requests unavailable source channel "${mapping.sourceChannel ?? 'none'}" on "${source.name}".`,
          );
        }
      }

      if (expectedWidth === null || expectedHeight === null) {
        expectedWidth = source.width;
        expectedHeight = source.height;
      } else if (source.width !== expectedWidth || source.height !== expectedHeight) {
        throw new ValidationError(
          `Source resolution mismatch: "${source.name}" (${source.width}x${source.height}) does not match expected ${expectedWidth}x${expectedHeight}.`,
        );
      }
    }

    if (expectedWidth === null || expectedHeight === null) {
      throw new ValidationError(
        'Assign at least one source image to determine output resolution.',
      );
    }

    return {
      width: expectedWidth,
      height: expectedHeight,
      includeAlpha,
      requiredChannels,
      mappings,
      sources,
    };
  },
};
