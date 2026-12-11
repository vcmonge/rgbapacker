import { DEFAULT_CONSTANT_PREVIEW_SIZE, OUTPUT_CHANNELS } from '../../shared/constants';
import type { OutputChannel, RawImageBuffer } from '../../shared/types/image';
import type { ChannelMappings } from '../../shared/types/mapping';
import { ValidationError } from '../core/errors';
import type { PipelineStage } from '../core/pipeline';

export interface ResolvePreviewMappingsInput {
  mappings: ChannelMappings;
  sources: ReadonlyMap<string, RawImageBuffer>;
  includeAlpha: boolean;
}

export interface ResolvePreviewMappingsOutput {
  width: number;
  height: number;
  includeAlpha: boolean;
  activeChannels: readonly OutputChannel[];
  mappings: ChannelMappings;
  sources: ReadonlyMap<string, RawImageBuffer>;
}

export const resolvePreviewMappingsStage: PipelineStage<
  ResolvePreviewMappingsInput,
  ResolvePreviewMappingsOutput
> = {
  name: 'resolvePreviewMappings',
  execute(input) {
    const { mappings, sources } = input;
    const activeChannels: OutputChannel[] = [];

    let expectedWidth: number | null = null;
    let expectedHeight: number | null = null;

    for (const channel of OUTPUT_CHANNELS) {
      const mapping = mappings[channel];

      if (mapping.sourceType === 'constant') {
        if (
          mapping.constant !== null &&
          Number.isInteger(mapping.constant) &&
          mapping.constant >= 0 &&
          mapping.constant <= 255
        ) {
          activeChannels.push(channel);
        }
        continue;
      }

      if (!mapping.sourceId) {
        continue;
      }

      const source = sources.get(mapping.sourceId);
      if (!source) {
        continue;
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

      activeChannels.push(channel);
    }

    if (activeChannels.length === 0) {
      throw new ValidationError('Assign at least one channel to generate a preview.');
    }

    const width = expectedWidth ?? DEFAULT_CONSTANT_PREVIEW_SIZE;
    const height = expectedHeight ?? DEFAULT_CONSTANT_PREVIEW_SIZE;
    const includeAlpha = activeChannels.includes('A');

    return {
      width,
      height,
      includeAlpha,
      activeChannels,
      mappings,
      sources,
    };
  },
};
