import type { WorkerClient } from '../../app/workerClient';
import type { AppStore } from '../../shared/store/appStore';
import { createPreviewController } from './preview.controller';
import { createPreviewView } from './preview.view';

export function createPreviewFeature(
  store: AppStore,
  workerClient: WorkerClient,
): { element: HTMLElement; destroy: () => void } {
  const controller = createPreviewController(store, workerClient);
  const view = createPreviewView(store);

  return {
    element: view.element,
    destroy(): void {
      controller.destroy();
      view.destroy();
    },
  };
}
