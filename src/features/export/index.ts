import type { WorkerClient } from '../../app/workerClient';
import type { AppStore } from '../../shared/store/appStore';
import { createExportView } from './export.view';

export {
  getAvailableExportFormats,
  getExportButtonLabel,
  normalizeFilenameForFormat,
  resolveNextExportState,
  triggerBrowserDownload,
} from './export.logic';
export type { ExportFormState } from './export.logic';

export function createExportFeature(
  store: AppStore,
  workerClient: WorkerClient,
): { element: HTMLElement; destroy: () => void } {
  return createExportView(store, workerClient);
}
