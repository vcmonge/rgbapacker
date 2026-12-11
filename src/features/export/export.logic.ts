import { normalizeFilenameExtension } from '../../shared/store/appStore';
import type { EncodedImage, ExportFormat } from '../../shared/types';

export interface ExportFormState {
  filename: string;
  format: ExportFormat;
}

export function getAvailableExportFormats(includeAlpha: boolean): readonly ExportFormat[] {
  return includeAlpha ? ['PNG', 'TGA'] : ['PNG'];
}

export function getExportButtonLabel(format: ExportFormat): string {
  return format === 'TGA' ? 'Export Targa 32-bit' : 'Export PNG';
}

export function normalizeFilenameForFormat(filename: string, format: ExportFormat): string {
  return normalizeFilenameExtension(filename, format);
}

export function resolveNextExportState(
  prevIncludeAlpha: boolean,
  nextIncludeAlpha: boolean,
  current: ExportFormState,
): ExportFormState {
  if (!prevIncludeAlpha && nextIncludeAlpha) {
    return {
      filename: normalizeFilenameForFormat(current.filename, 'TGA'),
      format: 'TGA',
    };
  }

  if (prevIncludeAlpha && !nextIncludeAlpha) {
    return {
      filename: normalizeFilenameForFormat(current.filename, 'PNG'),
      format: 'PNG',
    };
  }

  return current;
}

export function triggerBrowserDownload(image: EncodedImage): void {
  const blob = new Blob([image.bytes], { type: image.mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = image.filename;
  anchor.style.display = 'none';

  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(url);
  }
}
