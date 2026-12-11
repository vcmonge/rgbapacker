export type ExportFormat = 'PNG' | 'TGA';

export interface ExportSettings {
  filename: string;
  format: ExportFormat;
  includeAlpha: boolean;
}

export interface EncodedImage {
  filename: string;
  mimeType: string;
  bytes: Uint8Array<ArrayBuffer>;
}
