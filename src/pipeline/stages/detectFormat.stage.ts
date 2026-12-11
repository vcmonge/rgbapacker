import { SUPPORTED_EXTENSIONS } from '../../shared/constants';
import { ImageLoadError } from '../core/errors';
import type { PipelineStage } from '../core/pipeline';

export type DetectedImageFormat = 'PNG' | 'JPG' | 'WEBP' | 'TGA';

export interface DetectFormatInput {
  sourceId: string;
  fileName: string;
  buffer: ArrayBuffer;
}

export interface DetectFormatOutput {
  sourceId: string;
  fileName: string;
  bytes: Uint8Array<ArrayBuffer>;
  format: DetectedImageFormat;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const JPG_MAGIC = [0xff, 0xd8, 0xff] as const;
const RIFF_MAGIC = [0x52, 0x49, 0x46, 0x46] as const;
const WEBP_MAGIC = [0x57, 0x45, 0x42, 0x50] as const;
const TGA_HEADER_SIZE = 18;
const VALID_TGA_IMAGE_TYPES = new Set([2, 3, 10, 11]);

function extractExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === fileName.length - 1) {
    return '';
  }
  return fileName.slice(lastDot).toLowerCase();
}

function extensionToFormat(extension: string, fileName: string): DetectedImageFormat {
  if (!(SUPPORTED_EXTENSIONS as readonly string[]).includes(extension)) {
    const extLabel = extension || '(none)';
    throw new ImageLoadError(
      `Unsupported file extension "${extLabel}" for "${fileName}". Supported extensions: ${SUPPORTED_EXTENSIONS.join(', ')}.`,
    );
  }

  switch (extension) {
    case '.png':
      return 'PNG';
    case '.jpg':
    case '.jpeg':
      return 'JPG';
    case '.webp':
      return 'WEBP';
    case '.tga':
      return 'TGA';
    default:
      throw new ImageLoadError(
        `Unsupported file extension "${extension}" for "${fileName}". Supported extensions: ${SUPPORTED_EXTENSIONS.join(', ')}.`,
      );
  }
}

function matchesSequence(
  bytes: Uint8Array<ArrayBuffer>,
  offset: number,
  expected: readonly number[],
): boolean {
  if (bytes.length < offset + expected.length) {
    return false;
  }
  for (let i = 0; i < expected.length; i += 1) {
    if (bytes[offset + i] !== expected[i]) {
      return false;
    }
  }
  return true;
}

function validateMagicBytes(
  bytes: Uint8Array<ArrayBuffer>,
  format: DetectedImageFormat,
  fileName: string,
): void {
  if (bytes.byteLength === 0) {
    throw new ImageLoadError(`File "${fileName}" is empty.`);
  }

  switch (format) {
    case 'PNG': {
      if (!matchesSequence(bytes, 0, PNG_MAGIC)) {
        throw new ImageLoadError(
          `File "${fileName}" does not have a valid PNG signature.`,
        );
      }
      return;
    }
    case 'JPG': {
      if (!matchesSequence(bytes, 0, JPG_MAGIC)) {
        throw new ImageLoadError(
          `File "${fileName}" does not have a valid JPEG signature.`,
        );
      }
      return;
    }
    case 'WEBP': {
      if (!matchesSequence(bytes, 0, RIFF_MAGIC) || !matchesSequence(bytes, 8, WEBP_MAGIC)) {
        throw new ImageLoadError(
          `File "${fileName}" does not have a valid WebP (RIFF/WEBP) signature.`,
        );
      }
      return;
    }
    case 'TGA': {
      if (bytes.length < TGA_HEADER_SIZE) {
        throw new ImageLoadError(
          `File "${fileName}" is truncated: TGA files require at least ${TGA_HEADER_SIZE} header bytes, got ${bytes.length}.`,
        );
      }
      const colorMapType = bytes[1] ?? -1;
      const imageType = bytes[2] ?? -1;
      if (colorMapType !== 0) {
        throw new ImageLoadError(
          `File "${fileName}" has unsupported TGA color map type ${colorMapType}. Color-mapped TGA images are not supported.`,
        );
      }
      if (!VALID_TGA_IMAGE_TYPES.has(imageType)) {
        throw new ImageLoadError(
          `File "${fileName}" has unsupported TGA image type ${imageType}. Supported TGA types are 2, 3, 10, and 11.`,
        );
      }
      return;
    }
  }
}

export const detectFormatStage: PipelineStage<DetectFormatInput, DetectFormatOutput> = {
  name: 'detectFormat',
  execute(input: DetectFormatInput): DetectFormatOutput {
    const extension = extractExtension(input.fileName);
    const format = extensionToFormat(extension, input.fileName);
    const bytes = new Uint8Array(input.buffer);

    validateMagicBytes(bytes, format, input.fileName);

    return {
      sourceId: input.sourceId,
      fileName: input.fileName,
      bytes,
      format,
    };
  },
};
