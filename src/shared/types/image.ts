export type ImageMode = 'L' | 'RGB' | 'RGBA';

export type ChannelName = 'L' | 'R' | 'G' | 'B' | 'A';

export type OutputChannel = 'R' | 'G' | 'B' | 'A';

export type PreviewTab = 'result' | 'R' | 'G' | 'B' | 'A';

export interface ImageSourceMeta {
  sourceId: string;
  name: string;
  width: number;
  height: number;
  mode: ImageMode;
  availableChannels: readonly ChannelName[];
  size: number;
  lastModified: number;
  warnings: string[];
}

export interface RawImageBuffer {
  sourceId: string;
  name: string;
  width: number;
  height: number;
  mode: ImageMode;
  availableChannels: readonly ChannelName[];
  data: Uint8Array;
  warnings: string[];
}

export interface PackedImage {
  width: number;
  height: number;
  mode: 'RGB' | 'RGBA';
  data: Uint8Array;
}

export interface PreviewPlanes {
  result?: Uint8ClampedArray<ArrayBuffer>;
  R?: Uint8ClampedArray<ArrayBuffer>;
  G?: Uint8ClampedArray<ArrayBuffer>;
  B?: Uint8ClampedArray<ArrayBuffer>;
  A?: Uint8ClampedArray<ArrayBuffer>;
}

export interface PreviewData {
  width: number;
  height: number;
  mode: 'RGB' | 'RGBA';
  planes: PreviewPlanes;
}
