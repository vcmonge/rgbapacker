import './export.css';

import type { WorkerClient } from '../../app/workerClient';
import { clearElement, el } from '../../shared/dom/elements';
import type { AppStore } from '../../shared/store/appStore';
import type { ExportFormat } from '../../shared/types';
import {
  getAvailableExportFormats,
  getExportButtonLabel,
  triggerBrowserDownload,
} from './export.logic';

const FORMAT_TOOLTIP =
  'Targa 32-bit (.tga) is available when the Alpha (A) channel is assigned.';

const FORMAT_LABELS: Record<ExportFormat, string> = {
  PNG: 'PNG',
  TGA: 'Targa 32-bit (.tga)',
};

export interface ExportViewHandle {
  element: HTMLElement;
  destroy: () => void;
}

export function createExportView(store: AppStore, workerClient: WorkerClient): ExportViewHandle {
  let isExporting = false;
  let lastIncludeAlpha: boolean | null = null;

  const filenameInput = el('input', {
    id: 'export-filename',
    className: 'export-input',
    type: 'text',
    placeholder: 'packed_texture.png',
  });

  const formatSelect = el('select', {
    id: 'export-format',
    className: 'export-select',
    title: FORMAT_TOOLTIP,
  });

  const exportButton = el(
    'button',
    {
      className: 'btn-primary export-button',
      type: 'button',
    },
    getExportButtonLabel(store.getState().exportSettings.format),
  );

  const root = el('section', { className: 'panel export-panel' }, [
    el('div', { className: 'panel-header' }, [
      el('h2', { className: 'panel-title' }, 'Export'),
    ]),
    el('div', { className: 'export-body' }, [
      el('div', { className: 'export-row' }, [
        el('label', { className: 'export-label', htmlFor: 'export-filename' }, 'Filename:'),
        filenameInput,
      ]),
      el('div', { className: 'export-row' }, [
        el('label', { className: 'export-label', htmlFor: 'export-format' }, 'Format:'),
        formatSelect,
      ]),
      el('div', { className: 'export-actions' }, [exportButton]),
    ]),
  ]);

  function renderFormatOptions(includeAlpha: boolean): void {
    clearElement(formatSelect);
    const formats = getAvailableExportFormats(includeAlpha);
    for (const format of formats) {
      formatSelect.appendChild(
        el('option', { value: format }, FORMAT_LABELS[format]),
      );
    }
  }

  function syncFromStore(): void {
    const state = store.getState();
    const includeAlpha = store.getIncludeAlpha();

    if (filenameInput.value !== state.exportSettings.filename) {
      filenameInput.value = state.exportSettings.filename;
    }

    if (lastIncludeAlpha !== includeAlpha) {
      renderFormatOptions(includeAlpha);
      lastIncludeAlpha = includeAlpha;
    }

    if (formatSelect.value !== state.exportSettings.format) {
      formatSelect.value = state.exportSettings.format;
    }

    exportButton.textContent = getExportButtonLabel(state.exportSettings.format);
    exportButton.disabled = isExporting;
  }

  const handleFilenameInput = (): void => {
    store.setExportFilename(filenameInput.value);
  };

  const handleFormatChange = (): void => {
    const value = formatSelect.value;
    if (value === 'PNG' || value === 'TGA') {
      store.setExportFormat(value);
    }
  };

  const handleExportClick = async (): Promise<void> => {
    if (isExporting) {
      return;
    }

    isExporting = true;
    exportButton.disabled = true;
    store.appendLog('info', 'Export started...');

    try {
      const state = store.getState();
      const result = await workerClient.exportImage(state.mappings, {
        filename: state.exportSettings.filename,
        format: state.exportSettings.format,
        includeAlpha: store.getIncludeAlpha(),
      });

      if (result.kind === 'ready') {
        triggerBrowserDownload(result.image);
        store.appendLog('info', `Export completed: ${result.image.filename}`);
      } else {
        store.appendLog('warning', `Export pending: ${result.message}`);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      store.appendLog('error', `Error: ${message}`);
    } finally {
      isExporting = false;
      exportButton.disabled = false;
    }
  };

  filenameInput.addEventListener('input', handleFilenameInput);
  formatSelect.addEventListener('change', handleFormatChange);
  exportButton.addEventListener('click', handleExportClick);

  const unsubscribe = store.subscribe(() => {
    syncFromStore();
  });

  syncFromStore();

  return {
    element: root,
    destroy(): void {
      unsubscribe();
      filenameInput.removeEventListener('input', handleFilenameInput);
      formatSelect.removeEventListener('change', handleFormatChange);
      exportButton.removeEventListener('click', handleExportClick);
    },
  };
}
