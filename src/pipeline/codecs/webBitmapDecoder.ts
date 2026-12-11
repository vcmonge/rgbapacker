import type { ImageMode } from '../../shared/types/image';
import { ImageLoadError } from '../core/errors';

export interface WebBitmapDecodedImage {
  width: number;
  height: number;
  mode: ImageMode;
  data: Uint8Array<ArrayBuffer>;
  warnings: string[];
}

const WEBP_FALLBACK_WARNING =
  'WebGL2 unavailable for WebP decoding; fell back to 2D canvas (RGB values where A = 0 may be premultiplied).';

function toArrayBufferView(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  if (bytes.buffer instanceof ArrayBuffer) {
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  const copy = new Uint8Array(new ArrayBuffer(bytes.byteLength));
  copy.set(bytes);
  return copy;
}

function readRgbaVia2DCanvas(bitmap: ImageBitmap): Uint8ClampedArray<ArrayBuffer> {
  const { width, height } = bitmap;
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new ImageLoadError('Failed to acquire 2D OffscreenCanvas context for bitmap decoding.');
  }
  ctx.drawImage(bitmap, 0, 0);
  const imageData = ctx.getImageData(0, 0, width, height);
  return imageData.data;
}

function readRgbaViaWebGL2(bitmap: ImageBitmap): Uint8Array<ArrayBuffer> | null {
  const { width, height } = bitmap;
  let gl: WebGL2RenderingContext | null = null;
  try {
    const canvas = new OffscreenCanvas(width, height);
    gl = canvas.getContext('webgl2', {
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
  } catch {
    return null;
  }

  if (!gl || gl.isContextLost()) {
    return null;
  }

  let texture: WebGLTexture | null = null;
  let framebuffer: WebGLFramebuffer | null = null;

  try {
    texture = gl.createTexture();
    framebuffer = gl.createFramebuffer();
    if (!texture || !framebuffer) {
      return null;
    }

    gl.bindTexture(gl.TEXTURE_2D, texture);
    // Keep alpha unpremultiplied and color space unconverted.
    // With UNPACK_FLIP_Y_WEBGL = 0, texImage2D places image row 0 (top) at texture y = 0.
    // Attaching that texture to a framebuffer and calling readPixels reads from y = 0 upward,
    // which yields top-to-bottom row order directly without flipping.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);

    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      return null;
    }

    const pixels = new Uint8Array(new ArrayBuffer(width * height * 4));
    gl.pixelStorei(gl.PACK_ALIGNMENT, 1);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

    if (gl.getError() !== gl.NO_ERROR) {
      return null;
    }

    return pixels;
  } catch {
    return null;
  } finally {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    if (framebuffer) {
      gl.deleteFramebuffer(framebuffer);
    }
    if (texture) {
      gl.deleteTexture(texture);
    }
  }
}

function compactRgbaToRgb(rgba: Uint8ClampedArray, pixelCount: number): Uint8Array<ArrayBuffer> {
  const rgb = new Uint8Array(new ArrayBuffer(pixelCount * 3));
  for (let i = 0, src = 0, dst = 0; i < pixelCount; i += 1, src += 4, dst += 3) {
    rgb[dst] = rgba[src] ?? 0;
    rgb[dst + 1] = rgba[src + 1] ?? 0;
    rgb[dst + 2] = rgba[src + 2] ?? 0;
  }
  return rgb;
}

export async function decodeWebBitmap(
  bytes: Uint8Array,
  format: 'JPG' | 'WEBP',
): Promise<WebBitmapDecodedImage> {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') {
    throw new ImageLoadError(
      `Browser environment lacks createImageBitmap or OffscreenCanvas required to decode ${format}.`,
    );
  }

  const mimeType = format === 'JPG' ? 'image/jpeg' : 'image/webp';
  const blob = new Blob([toArrayBufferView(bytes)], { type: mimeType });

  let bitmap: ImageBitmap;
  try {
    bitmap =
      format === 'WEBP'
        ? await createImageBitmap(blob, {
            premultiplyAlpha: 'none',
            colorSpaceConversion: 'none',
          })
        : await createImageBitmap(blob);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new ImageLoadError(`Failed to decode ${format} image: ${detail}`);
  }

  try {
    const { width, height } = bitmap;
    if (width <= 0 || height <= 0) {
      throw new ImageLoadError(`Decoded ${format} image has invalid dimensions (${width}x${height}).`);
    }

    if (format === 'JPG') {
      const rgba = readRgbaVia2DCanvas(bitmap);
      const data = compactRgbaToRgb(rgba, width * height);
      return {
        width,
        height,
        mode: 'RGB',
        data,
        warnings: [],
      };
    }

    const warnings: string[] = [];
    const webglPixels = readRgbaViaWebGL2(bitmap);
    if (webglPixels) {
      return {
        width,
        height,
        mode: 'RGBA',
        data: webglPixels,
        warnings,
      };
    }

    const fallbackRgba = readRgbaVia2DCanvas(bitmap);
    const data = new Uint8Array(
      fallbackRgba.buffer,
      fallbackRgba.byteOffset,
      fallbackRgba.byteLength,
    );
    warnings.push(WEBP_FALLBACK_WARNING);

    return {
      width,
      height,
      mode: 'RGBA',
      data,
      warnings,
    };
  } catch (error) {
    if (error instanceof ImageLoadError) {
      throw error;
    }
    const detail = error instanceof Error ? error.message : String(error);
    throw new ImageLoadError(`Failed to extract pixel data from ${format} image: ${detail}`);
  } finally {
    bitmap.close();
  }
}
