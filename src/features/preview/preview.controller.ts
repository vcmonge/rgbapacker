import type { WorkerClient } from '../../app/workerClient';
import { DEBOUNCE_MS, OUTPUT_CHANNELS } from '../../shared/constants';
import type { AppStore } from '../../shared/store/appStore';
import type { ChannelMappings, ImageSourceMeta } from '../../shared/types';

export interface PreviewController {
  destroy(): void;
}

function hasAnyAssignedChannel(
  mappings: ChannelMappings,
  sources: readonly ImageSourceMeta[],
): boolean {
  for (const channel of OUTPUT_CHANNELS) {
    const mapping = mappings[channel];
    if (mapping.sourceType === 'constant') {
      if (
        mapping.constant !== null &&
        Number.isInteger(mapping.constant) &&
        mapping.constant >= 0 &&
        mapping.constant <= 255
      ) {
        return true;
      }
      continue;
    }

    if (
      mapping.sourceId !== null &&
      sources.some((source) => source.sourceId === mapping.sourceId)
    ) {
      return true;
    }
  }

  return false;
}

export function createPreviewController(
  store: AppStore,
  workerClient: WorkerClient,
): PreviewController {
  let debounceTimerId: ReturnType<typeof setTimeout> | null = null;
  let requestGeneration = 0;
  let destroyed = false;

  function cancelPendingTimer(): void {
    if (debounceTimerId !== null) {
      clearTimeout(debounceTimerId);
      debounceTimerId = null;
    }
  }

  function runPreviewBuild(generation: number): void {
    if (destroyed || generation !== requestGeneration) {
      return;
    }

    const currentState = store.getState();
    if (!hasAnyAssignedChannel(currentState.mappings, currentState.sources)) {
      store.setPreviewEmpty();
      return;
    }

    const includeAlpha = store.getIncludeAlpha();

    void workerClient
      .buildPreview(currentState.mappings, includeAlpha)
      .then((result) => {
        if (destroyed || generation !== requestGeneration) {
          return;
        }

        if (result.kind === 'stale') {
          return;
        }

        if (result.kind === 'ready') {
          store.setPreviewReady(result.data);
          store.appendLog(
            'info',
            `Preview updated: ${result.data.width}x${result.data.height} ${result.data.mode}`,
          );
          return;
        }

        store.setPreviewPending(result.message);
        store.appendLog('warning', `Preview pending: ${result.message}`);
      })
      .catch((error: unknown) => {
        if (destroyed || generation !== requestGeneration) {
          return;
        }

        const message = error instanceof Error ? error.message : String(error);
        store.setPreviewPending(message);
        store.appendLog('error', `Error: ${message}`);
      });
  }

  function schedulePreviewBuild(): void {
    cancelPendingTimer();
    requestGeneration += 1;
    const generation = requestGeneration;

    debounceTimerId = setTimeout(() => {
      debounceTimerId = null;
      runPreviewBuild(generation);
    }, DEBOUNCE_MS);
  }

  function handleInputsChanged(): void {
    const state = store.getState();
    if (!hasAnyAssignedChannel(state.mappings, state.sources)) {
      cancelPendingTimer();
      requestGeneration += 1;
      store.setPreviewEmpty();
      return;
    }

    schedulePreviewBuild();
  }

  const unsubscribe = store.subscribe((state, prevState) => {
    if (state.sources === prevState.sources && state.mappings === prevState.mappings) {
      return;
    }

    handleInputsChanged();
  });

  const initialState = store.getState();
  if (hasAnyAssignedChannel(initialState.mappings, initialState.sources)) {
    schedulePreviewBuild();
  }

  return {
    destroy(): void {
      if (destroyed) {
        return;
      }

      destroyed = true;
      requestGeneration += 1;
      cancelPendingTimer();
      unsubscribe();
    },
  };
}
