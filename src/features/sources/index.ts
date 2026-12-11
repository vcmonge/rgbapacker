import type { WorkerClient } from '../../app/workerClient';
import type { AppStore } from '../../shared/store/appStore';
import { createSourcesView } from './sources.view';

export {
  createSourceId,
  formatSourceMetadata,
  isDuplicateSource,
} from './sources.logic';
export type { SourceFileIdentity } from './sources.logic';
export type { SourcesViewHandle } from './sources.view';

export function createSourcesFeature(
  store: AppStore,
  workerClient: WorkerClient,
): { element: HTMLElement; destroy: () => void } {
  return createSourcesView(store, workerClient);
}
