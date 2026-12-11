import type { AppStore } from '../../shared/store/appStore';
import { createChannelMappingView, type ChannelMappingFeature } from './channelMapping.view';

export { isAllowedByteInput, parseChannelValue } from './byteValidator';
export type { ByteValidationResult } from './byteValidator';
export { filterSourcesForMode, isSourceCompatibleWithMode } from './sourceFilter';
export type { ChannelSourceMode } from './sourceFilter';
export type { ChannelMappingFeature };

export function createChannelMappingFeature(store: AppStore): {
  element: HTMLElement;
  destroy: () => void;
} {
  return createChannelMappingView(store);
}
