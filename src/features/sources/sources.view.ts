import './sources.css';

import type { WorkerClient } from '../../app/workerClient';
import { ACCEPT_EXTENSIONS } from '../../shared/constants';
import { clearElement, el } from '../../shared/dom/elements';
import {
  hasClearableState,
  type AppState,
  type AppStore,
} from '../../shared/store/appStore';
import {
  createSourceId,
  formatSourceMetadata,
  isDuplicateSource,
} from './sources.logic';

export interface SourcesViewHandle {
  element: HTMLElement;
  destroy: () => void;
}

function hasDraggedFiles(event: DragEvent): boolean {
  const types = event.dataTransfer?.types;
  if (!types) {
    return false;
  }
  return Array.from(types).includes('Files');
}

export function createSourcesView(
  store: AppStore,
  workerClient: WorkerClient,
): SourcesViewHandle {
  let destroyed = false;
  let windowDragDepth = 0;
  let clearGeneration = 0;

  const listElement = el('ul', {
    className: 'sources-list',
    role: 'listbox',
    'aria-label': 'Loaded source images',
  });

  const emptyHint = el(
    'div',
    { className: 'sources-empty' },
    'Drop images here or click "Add images" to load textures.',
  );

  const listContainer = el('div', { className: 'sources-list-container' }, [
    listElement,
    emptyHint,
  ]);

  const fileInput = el('input', {
    type: 'file',
    multiple: true,
    accept: ACCEPT_EXTENSIONS,
    hidden: true,
  });

  const addButton = el('button', { type: 'button' }, 'Add images');
  const removeButton = el(
    'button',
    { type: 'button', disabled: true, hidden: true },
    'Remove selected',
  );
  const clearAllButton = el(
    'button',
    { type: 'button', disabled: true },
    'Clear all',
  );

  const actionsRow = el('div', { className: 'sources-actions' }, [
    addButton,
    removeButton,
    clearAllButton,
    fileInput,
  ]);

  const header = el('div', { className: 'panel-header' }, [
    el('h2', { className: 'panel-title' }, 'Sources'),
  ]);

  const body = el('div', { className: 'sources-body' }, [
    listContainer,
    actionsRow,
  ]);

  const panel = el('section', { className: 'panel sources-panel' }, [
    header,
    body,
  ]);

  const setDragOver = (active: boolean): void => {
    panel.classList.toggle('is-drag-over', active);
  };

  const handleFiles = async (files: readonly File[]): Promise<void> => {
    const generation = clearGeneration;
    for (const file of files) {
      if (destroyed || generation !== clearGeneration) {
        return;
      }

      if (isDuplicateSource(file, store.getState().sources)) {
        store.appendLog('warning', `Warning: ${file.name} is already loaded.`);
        continue;
      }

      const sourceId = createSourceId();
      try {
        const meta = await workerClient.loadSource(file, sourceId);
        if (destroyed || generation !== clearGeneration) {
          workerClient.removeSource(sourceId);
          return;
        }

        if (isDuplicateSource(file, store.getState().sources)) {
          workerClient.removeSource(sourceId);
          store.appendLog('warning', `Warning: ${file.name} is already loaded.`);
          continue;
        }

        store.addSource(meta);
        store.appendLog('info', `Loaded: ${formatSourceMetadata(meta)}`);
        for (const warning of meta.warnings) {
          store.appendLog('warning', `Warning: ${meta.name}: ${warning}`);
        }
      } catch (error) {
        if (destroyed || generation !== clearGeneration) {
          return;
        }
        const message = error instanceof Error ? error.message : String(error);
        store.appendLog('error', `Error: ${message}`);
      }
    }
  };

  const handleAddClick = (): void => {
    fileInput.click();
  };

  const handleFileInputChange = (): void => {
    if (!fileInput.files || fileInput.files.length === 0) {
      return;
    }

    const selectedFiles = Array.from(fileInput.files);
    fileInput.value = '';
    void handleFiles(selectedFiles);
  };

  const handleRemoveClick = (): void => {
    const state = store.getState();
    const { selectedSourceId } = state;
    if (selectedSourceId === null) {
      return;
    }

    const meta = state.sources.find((source) => source.sourceId === selectedSourceId);
    if (!meta) {
      return;
    }

    workerClient.removeSource(selectedSourceId);
    store.removeSource(selectedSourceId);
    store.appendLog('info', `Removed: ${meta.name}`);
  };

  const handleClearAllClick = (): void => {
    if (!hasClearableState(store.getState())) {
      return;
    }

    clearGeneration += 1;
    workerClient.clearSources();
    store.clearAll();
  };

  const handleListClick = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const item = target.closest<HTMLElement>('[data-source-id]');
    if (!item) {
      return;
    }

    const sourceId = item.dataset.sourceId;
    if (sourceId) {
      store.selectSource(sourceId);
    }
  };

  const handleListKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }

    const target = event.target;
    if (!(target instanceof HTMLElement)) {
      return;
    }

    const sourceId = target.dataset.sourceId;
    if (sourceId) {
      event.preventDefault();
      store.selectSource(sourceId);
    }
  };

  const handlePanelDragOver = (event: DragEvent): void => {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
    setDragOver(true);
  };

  const handlePanelDragLeave = (event: DragEvent): void => {
    const related = event.relatedTarget;
    if (related instanceof Node && panel.contains(related)) {
      return;
    }
    if (windowDragDepth === 0) {
      setDragOver(false);
    }
  };

  const handlePanelDrop = (event: DragEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    windowDragDepth = 0;
    setDragOver(false);

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      void handleFiles(Array.from(files));
    }
  };

  const handleWindowDragEnter = (event: DragEvent): void => {
    if (!hasDraggedFiles(event)) {
      return;
    }
    windowDragDepth += 1;
    setDragOver(true);
  };

  const handleWindowDragOver = (event: DragEvent): void => {
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleWindowDragLeave = (event: DragEvent): void => {
    if (!hasDraggedFiles(event)) {
      return;
    }
    windowDragDepth = Math.max(0, windowDragDepth - 1);
    if (windowDragDepth === 0) {
      setDragOver(false);
    }
  };

  const handleWindowDrop = (event: DragEvent): void => {
    event.preventDefault();
    windowDragDepth = 0;
    setDragOver(false);

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      void handleFiles(Array.from(files));
    }
  };

  const render = (state: AppState): void => {
    const hasSources = state.sources.length > 0;
    listElement.hidden = !hasSources;
    emptyHint.hidden = hasSources;

    clearElement(listElement);
    for (const meta of state.sources) {
      const label = formatSourceMetadata(meta);
      const isSelected = state.selectedSourceId === meta.sourceId;
      const item = el(
        'li',
        {
          className: 'sources-item',
          role: 'option',
          tabIndex: 0,
          title: label,
          'aria-selected': isSelected ? 'true' : 'false',
          dataset: { sourceId: meta.sourceId },
        },
        label,
      );
      listElement.appendChild(item);
    }

    const hasSelectedSource =
      state.selectedSourceId !== null &&
      state.sources.some((source) => source.sourceId === state.selectedSourceId);
    removeButton.hidden = !hasSelectedSource;
    removeButton.disabled = !hasSelectedSource;
    clearAllButton.disabled = !hasClearableState(state);
  };

  addButton.addEventListener('click', handleAddClick);
  fileInput.addEventListener('change', handleFileInputChange);
  removeButton.addEventListener('click', handleRemoveClick);
  clearAllButton.addEventListener('click', handleClearAllClick);
  listElement.addEventListener('click', handleListClick);
  listElement.addEventListener('keydown', handleListKeyDown);

  panel.addEventListener('dragover', handlePanelDragOver);
  panel.addEventListener('dragleave', handlePanelDragLeave);
  panel.addEventListener('drop', handlePanelDrop);

  window.addEventListener('dragenter', handleWindowDragEnter);
  window.addEventListener('dragover', handleWindowDragOver);
  window.addEventListener('dragleave', handleWindowDragLeave);
  window.addEventListener('drop', handleWindowDrop);

  const unsubscribe = store.subscribe((state, prevState) => {
    const sourcesOrSelectionChanged =
      state.sources !== prevState.sources ||
      state.selectedSourceId !== prevState.selectedSourceId;

    if (sourcesOrSelectionChanged) {
      render(state);
      return;
    }

    if (
      state.mappings !== prevState.mappings ||
      state.exportSettings !== prevState.exportSettings ||
      state.preview !== prevState.preview ||
      state.logs !== prevState.logs
    ) {
      clearAllButton.disabled = !hasClearableState(state);
    }
  });

  render(store.getState());

  return {
    element: panel,
    destroy: () => {
      destroyed = true;
      unsubscribe();

      addButton.removeEventListener('click', handleAddClick);
      fileInput.removeEventListener('change', handleFileInputChange);
      removeButton.removeEventListener('click', handleRemoveClick);
      clearAllButton.removeEventListener('click', handleClearAllClick);
      listElement.removeEventListener('click', handleListClick);
      listElement.removeEventListener('keydown', handleListKeyDown);

      panel.removeEventListener('dragover', handlePanelDragOver);
      panel.removeEventListener('dragleave', handlePanelDragLeave);
      panel.removeEventListener('drop', handlePanelDrop);

      window.removeEventListener('dragenter', handleWindowDragEnter);
      window.removeEventListener('dragover', handleWindowDragOver);
      window.removeEventListener('dragleave', handleWindowDragLeave);
      window.removeEventListener('drop', handleWindowDrop);
    },
  };
}
