import './AppShell.css';
import { createSourcesFeature } from '../features/sources';
import { createChannelMappingFeature } from '../features/channel-mapping';
import { createPreviewFeature } from '../features/preview';
import { createExportFeature } from '../features/export';
import { createOperationLogFeature } from '../features/operation-log';
import { el } from '../shared/dom/elements';
import type { AppStore } from '../shared/store/appStore';
import type { WorkerClient } from './workerClient';

export interface AppShellInstance {
  element: HTMLElement;
  destroy: () => void;
}

export function createAppShell(store: AppStore, workerClient: WorkerClient): AppShellInstance {
  const sources = createSourcesFeature(store, workerClient);
  const preview = createPreviewFeature(store, workerClient);
  const channelMapping = createChannelMappingFeature(store);
  const exportFeature = createExportFeature(store, workerClient);
  const operationLog = createOperationLogFeature(store);

  const leftColumn = el('div', { className: 'app-column app-column--left' }, [
    sources.element,
    preview.element,
  ]);

  const rightColumn = el('div', { className: 'app-column app-column--right' }, [
    channelMapping.element,
    exportFeature.element,
    operationLog.element,
  ]);

  const shell = el('main', { className: 'app-shell' }, [leftColumn, rightColumn]);

  return {
    element: shell,
    destroy: () => {
      sources.destroy();
      preview.destroy();
      channelMapping.destroy();
      exportFeature.destroy();
      operationLog.destroy();
    },
  };
}
