import type { ChannelName, OutputChannel } from './image';

export type ChannelSourceType = 'channel' | 'grayscale' | 'constant';

export interface ChannelMapping {
  outputChannel: OutputChannel;
  sourceType: ChannelSourceType;
  sourceId: string | null;
  sourceChannel: ChannelName | null;
  constant: number | null;
}

export type ChannelMappings = Record<OutputChannel, ChannelMapping>;
