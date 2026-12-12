import type { ExportSettings } from './export';
import type { ImageSourceMeta, PreviewPlanes } from './image';
import type { ChannelMappings } from './mapping';

export type WorkerRequest =
  | {
      type: 'LOAD_SOURCE';
      requestId: number;
      sourceId: string;
      fileName: string;
      size: number;
      lastModified: number;
      buffer: ArrayBuffer;
    }
  | {
      type: 'REMOVE_SOURCE';
      sourceId: string;
    }
  | {
      type: 'CLEAR_SOURCES';
    }
  | {
      type: 'BUILD_PREVIEW';
      requestId: number;
      mappings: ChannelMappings;
      includeAlpha: boolean;
    }
  | {
      type: 'EXPORT_IMAGE';
      requestId: number;
      mappings: ChannelMappings;
      settings: ExportSettings;
    };

export type WorkerResponse =
  | {
      type: 'SOURCE_LOADED';
      requestId: number;
      meta: ImageSourceMeta;
    }
  | {
      type: 'SOURCE_ERROR';
      requestId: number;
      sourceId: string;
      fileName: string;
      message: string;
    }
  | {
      type: 'PREVIEW_READY';
      requestId: number;
      width: number;
      height: number;
      mode: 'RGB' | 'RGBA';
      planes: PreviewPlanes;
    }
  | {
      type: 'PREVIEW_VALIDATION';
      requestId: number;
      message: string;
    }
  | {
      type: 'EXPORT_READY';
      requestId: number;
      filename: string;
      mimeType: string;
      bytes: Uint8Array<ArrayBuffer>;
    }
  | {
      type: 'EXPORT_VALIDATION';
      requestId: number;
      message: string;
    }
  | {
      type: 'WORKER_ERROR';
      requestId: number;
      message: string;
    };
