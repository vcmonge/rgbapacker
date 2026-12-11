import type { ImageMode } from '../../shared/types/image';
import { ExportError, ImageLoadError } from '../core/errors';

const TGA_HEADER_SIZE = 18;
const TGA_MAX_DIMENSION = 65535;

const IMAGE_TYPE_UNCOMPRESSED_TRUE_COLOR = 2;
const IMAGE_TYPE_UNCOMPRESSED_GRAYSCALE = 3;
const IMAGE_TYPE_RLE_TRUE_COLOR = 10;
const IMAGE_TYPE_RLE_GRAYSCALE = 11;

const DESCRIPTOR_RIGHT_TO_LEFT_BIT = 0x10;
const DESCRIPTOR_TOP_TO_BOTTOM_BIT = 0x20;
const ENCODE_DESCRIPTOR_TOP_LEFT_ALPHA8 = 0x28;

export interface TgaDecodedImage {
  width: number;
  height: number;
  mode: ImageMode;
  data: Uint8Array<ArrayBuffer>;
  warnings: string[];
}

function getModeAndBytesPerPixel(
  imageType: number,
  pixelDepth: number,
): { mode: ImageMode; bytesPerPixel: 1 | 3 | 4; isRle: boolean } {
  const isGrayscale =
    imageType === IMAGE_TYPE_UNCOMPRESSED_GRAYSCALE || imageType === IMAGE_TYPE_RLE_GRAYSCALE;
  const isTrueColor =
    imageType === IMAGE_TYPE_UNCOMPRESSED_TRUE_COLOR || imageType === IMAGE_TYPE_RLE_TRUE_COLOR;
  const isRle =
    imageType === IMAGE_TYPE_RLE_TRUE_COLOR || imageType === IMAGE_TYPE_RLE_GRAYSCALE;

  if (isGrayscale) {
    if (pixelDepth !== 8) {
      throw new ImageLoadError(
        `Unsupported TGA grayscale bit depth: ${pixelDepth}-bit. Only 8-bit grayscale TGA is supported.`,
      );
    }
    return { mode: 'L', bytesPerPixel: 1, isRle };
  }

  if (isTrueColor) {
    if (pixelDepth === 24) {
      return { mode: 'RGB', bytesPerPixel: 3, isRle };
    }
    if (pixelDepth === 32) {
      return { mode: 'RGBA', bytesPerPixel: 4, isRle };
    }
    throw new ImageLoadError(
      `Unsupported TGA true-color bit depth: ${pixelDepth}-bit. Only 24-bit and 32-bit true-color TGA are supported.`,
    );
  }

  throw new ImageLoadError(
    `Unsupported TGA image type: ${imageType}. Supported types are 2, 3, 10, and 11.`,
  );
}

function writePixel(
  output: Uint8Array<ArrayBuffer>,
  destOffset: number,
  bytesPerPixel: 1 | 3 | 4,
  c0: number,
  c1: number,
  c2: number,
  c3: number,
): void {
  if (bytesPerPixel === 1) {
    output[destOffset] = c0;
    return;
  }

  // TGA stores true-color pixels as BGR / BGRA; convert to RGB / RGBA without premultiplying alpha.
  output[destOffset] = c2;
  output[destOffset + 1] = c1;
  output[destOffset + 2] = c0;

  if (bytesPerPixel === 4) {
    output[destOffset + 3] = c3;
  }
}

export function decodeTga(bytes: Uint8Array): TgaDecodedImage {
  if (bytes.length < TGA_HEADER_SIZE) {
    throw new ImageLoadError(
      `Invalid TGA file: expected at least ${TGA_HEADER_SIZE} header bytes, got ${bytes.length}.`,
    );
  }

  const idLength = bytes[0] ?? 0;
  const colorMapType = bytes[1] ?? 0;
  const imageType = bytes[2] ?? 0;
  const width = (bytes[12] ?? 0) | ((bytes[13] ?? 0) << 8);
  const height = (bytes[14] ?? 0) | ((bytes[15] ?? 0) << 8);
  const pixelDepth = bytes[16] ?? 0;
  const descriptor = bytes[17] ?? 0;

  if (colorMapType !== 0) {
    throw new ImageLoadError(
      `Unsupported TGA color map type: ${colorMapType}. Color-mapped TGA images are not supported.`,
    );
  }

  if (width <= 0 || height <= 0) {
    throw new ImageLoadError(`Invalid TGA dimensions: ${width}x${height}.`);
  }

  const { mode, bytesPerPixel, isRle } = getModeAndBytesPerPixel(imageType, pixelDepth);

  const dataOffset = TGA_HEADER_SIZE + idLength;
  if (dataOffset > bytes.length) {
    throw new ImageLoadError(
      `Truncated TGA file: image ID field exceeds file length (${dataOffset} > ${bytes.length}).`,
    );
  }

  const pixelCount = width * height;
  const output = new Uint8Array(new ArrayBuffer(pixelCount * bytesPerPixel));
  const isTopOrigin = (descriptor & DESCRIPTOR_TOP_TO_BOTTOM_BIT) !== 0;
  const isRightOrigin = (descriptor & DESCRIPTOR_RIGHT_TO_LEFT_BIT) !== 0;

  let srcX = 0;
  let srcY = 0;

  const getNextDestOffset = (): number => {
    const destY = isTopOrigin ? srcY : height - 1 - srcY;
    const destX = isRightOrigin ? width - 1 - srcX : srcX;
    srcX += 1;
    if (srcX === width) {
      srcX = 0;
      srcY += 1;
    }
    return (destY * width + destX) * bytesPerPixel;
  };

  if (!isRle) {
    const requiredBytes = pixelCount * bytesPerPixel;
    if (dataOffset + requiredBytes > bytes.length) {
      throw new ImageLoadError(
        `Truncated TGA pixel data: expected ${requiredBytes} bytes, found ${bytes.length - dataOffset}.`,
      );
    }

    let offset = dataOffset;
    for (let i = 0; i < pixelCount; i += 1) {
      const destOffset = getNextDestOffset();
      const c0 = bytes[offset] ?? 0;
      const c1 = bytesPerPixel >= 3 ? (bytes[offset + 1] ?? 0) : 0;
      const c2 = bytesPerPixel >= 3 ? (bytes[offset + 2] ?? 0) : 0;
      const c3 = bytesPerPixel === 4 ? (bytes[offset + 3] ?? 0) : 0;
      writePixel(output, destOffset, bytesPerPixel, c0, c1, c2, c3);
      offset += bytesPerPixel;
    }
  } else {
    let offset = dataOffset;
    let pixelsDecoded = 0;

    while (pixelsDecoded < pixelCount) {
      if (offset >= bytes.length) {
        throw new ImageLoadError(
          `Truncated TGA RLE stream: decoded ${pixelsDecoded} of ${pixelCount} pixels.`,
        );
      }

      const packetHeader = bytes[offset] ?? 0;
      offset += 1;

      const isRlePacket = (packetHeader & 0x80) !== 0;
      const runLength = (packetHeader & 0x7f) + 1;

      if (pixelsDecoded + runLength > pixelCount) {
        throw new ImageLoadError(
          `Corrupted TGA RLE stream: packet run of ${runLength} pixels exceeds remaining ${pixelCount - pixelsDecoded} pixels.`,
        );
      }

      if (isRlePacket) {
        if (offset + bytesPerPixel > bytes.length) {
          throw new ImageLoadError('Truncated TGA RLE packet: missing pixel value.');
        }

        const c0 = bytes[offset] ?? 0;
        const c1 = bytesPerPixel >= 3 ? (bytes[offset + 1] ?? 0) : 0;
        const c2 = bytesPerPixel >= 3 ? (bytes[offset + 2] ?? 0) : 0;
        const c3 = bytesPerPixel === 4 ? (bytes[offset + 3] ?? 0) : 0;
        offset += bytesPerPixel;

        for (let i = 0; i < runLength; i += 1) {
          const destOffset = getNextDestOffset();
          writePixel(output, destOffset, bytesPerPixel, c0, c1, c2, c3);
        }
      } else {
        const rawByteCount = runLength * bytesPerPixel;
        if (offset + rawByteCount > bytes.length) {
          throw new ImageLoadError(
            `Truncated TGA raw packet: expected ${rawByteCount} bytes, found ${bytes.length - offset}.`,
          );
        }

        for (let i = 0; i < runLength; i += 1) {
          const destOffset = getNextDestOffset();
          const c0 = bytes[offset] ?? 0;
          const c1 = bytesPerPixel >= 3 ? (bytes[offset + 1] ?? 0) : 0;
          const c2 = bytesPerPixel >= 3 ? (bytes[offset + 2] ?? 0) : 0;
          const c3 = bytesPerPixel === 4 ? (bytes[offset + 3] ?? 0) : 0;
          writePixel(output, destOffset, bytesPerPixel, c0, c1, c2, c3);
          offset += bytesPerPixel;
        }
      }

      pixelsDecoded += runLength;
    }
  }

  return {
    width,
    height,
    mode,
    data: output,
    warnings: [],
  };
}

export function encodeTga32(
  width: number,
  height: number,
  rgbaData: Uint8Array,
): Uint8Array<ArrayBuffer> {
  if (!Number.isInteger(width) || width <= 0 || width > TGA_MAX_DIMENSION) {
    throw new ExportError(
      `Invalid TGA export width: ${width}. Width must be an integer between 1 and ${TGA_MAX_DIMENSION}.`,
    );
  }

  if (!Number.isInteger(height) || height <= 0 || height > TGA_MAX_DIMENSION) {
    throw new ExportError(
      `Invalid TGA export height: ${height}. Height must be an integer between 1 and ${TGA_MAX_DIMENSION}.`,
    );
  }

  const expectedLength = width * height * 4;
  if (rgbaData.length !== expectedLength) {
    throw new ExportError(
      `Invalid RGBA buffer length for TGA export: expected ${expectedLength} bytes, got ${rgbaData.length}.`,
    );
  }

  const output = new Uint8Array(new ArrayBuffer(TGA_HEADER_SIZE + expectedLength));

  output[0] = 0; // ID length
  output[1] = 0; // Color map type (none)
  output[2] = IMAGE_TYPE_UNCOMPRESSED_TRUE_COLOR; // Uncompressed true-color
  // Bytes 3..11 remain 0 (color map specification + X/Y origins)
  output[12] = width & 0xff;
  output[13] = (width >> 8) & 0xff;
  output[14] = height & 0xff;
  output[15] = (height >> 8) & 0xff;
  output[16] = 32; // 32-bit BGRA
  output[17] = ENCODE_DESCRIPTOR_TOP_LEFT_ALPHA8; // Top-left origin (0x20) + 8-bit alpha (0x08)

  let dst = TGA_HEADER_SIZE;
  for (let src = 0; src < expectedLength; src += 4) {
    output[dst] = rgbaData[src + 2] ?? 0; // B
    output[dst + 1] = rgbaData[src + 1] ?? 0; // G
    output[dst + 2] = rgbaData[src] ?? 0; // R
    output[dst + 3] = rgbaData[src + 3] ?? 0; // A
    dst += 4;
  }

  return output;
}
