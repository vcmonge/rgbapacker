import type { EncodedImage, ExportFormat, ExportSettings } from '../../shared/types/export';
import type { PackedImage } from '../../shared/types/image';
import { encodePng } from '../codecs/pngCodec';
import { encodeTga32 } from '../codecs/tgaCodec';
import { ExportError } from '../core/errors';
import type { PipelineStage } from '../core/pipeline';

export interface EncodeImageInput {
  packed: PackedImage;
  settings: ExportSettings;
}

const DEFAULT_EXPORT_BASENAME = 'packed_texture';
const TRAILING_EXTENSION_PATTERN = /\.[^./\\]+$/;

export function normalizeExportFilename(filename: string, format: ExportFormat): string {
  const targetExtension = format === 'TGA' ? '.tga' : '.png';
  const trimmed = filename.trim();
  const base = trimmed.length > 0 ? trimmed : DEFAULT_EXPORT_BASENAME;

  if (TRAILING_EXTENSION_PATTERN.test(base)) {
    return base.replace(TRAILING_EXTENSION_PATTERN, targetExtension);
  }

  return `${base}${targetExtension}`;
}

export const encodeImageStage: PipelineStage<EncodeImageInput, EncodedImage> = {
  name: 'encodeImage',
  execute(input) {
    const { packed, settings } = input;
    const filename = normalizeExportFilename(settings.filename, settings.format);

    if (settings.format === 'TGA') {
      if (!settings.includeAlpha || packed.mode !== 'RGBA') {
        throw new ExportError(
          'Targa 32-bit (.tga) export requires the Alpha channel to be assigned.',
        );
      }

      const bytes = encodeTga32(packed.width, packed.height, packed.data);
      return {
        filename,
        mimeType: 'image/x-tga',
        bytes,
      };
    }

    const bytes = encodePng(packed.width, packed.height, packed.mode, packed.data);
    return {
      filename,
      mimeType: 'image/png',
      bytes,
    };
  },
};
