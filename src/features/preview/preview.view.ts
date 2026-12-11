import { el } from '../../shared/dom/elements';
import type { AppStore, PreviewState } from '../../shared/store/appStore';
import type { PreviewTab } from '../../shared/types';
import './preview.css';

interface TabDefinition {
  readonly id: PreviewTab;
  readonly label: string;
}

const PREVIEW_TABS: readonly TabDefinition[] = [
  { id: 'result', label: 'Result' },
  { id: 'R', label: 'R' },
  { id: 'G', label: 'G' },
  { id: 'B', label: 'B' },
  { id: 'A', label: 'A' },
];

export interface PreviewView {
  element: HTMLElement;
  destroy(): void;
}

export function createPreviewView(store: AppStore): PreviewView {
  let activeTab: PreviewTab = 'result';

  const tabButtons = new Map<PreviewTab, HTMLButtonElement>();
  const tabListeners: Array<{ button: HTMLButtonElement; handler: () => void }> = [];

  const titleEl = el('h2', { className: 'panel-title' }, 'Result');
  const headerEl = el('div', { className: 'panel-header' }, titleEl);

  const tabListEl = el('div', {
    className: 'preview-tabs',
    role: 'tablist',
    'aria-label': 'Preview channels',
  });

  for (const tab of PREVIEW_TABS) {
    const isSelected = tab.id === activeTab;
    const button = el(
      'button',
      {
        type: 'button',
        className: isSelected ? 'preview-tab is-active' : 'preview-tab',
        role: 'tab',
        'aria-selected': isSelected ? 'true' : 'false',
        dataset: { tab: tab.id },
      },
      tab.label,
    );

    const handler = (): void => {
      if (activeTab === tab.id) {
        return;
      }
      activeTab = tab.id;
      updateTabStates();
      renderPreview(store.getState().preview);
    };

    button.addEventListener('click', handler);
    tabListeners.push({ button, handler });
    tabButtons.set(tab.id, button);
    tabListEl.appendChild(button);
  }

  const canvasEl = el('canvas', {
    className: 'preview-canvas',
    hidden: true,
  });

  const messageEl = el('div', { className: 'preview-message' }, 'No preview');

  const stageEl = el('div', { className: 'preview-stage', role: 'tabpanel' }, [
    canvasEl,
    messageEl,
  ]);

  const rootEl = el('section', { className: 'panel preview-panel' }, [
    headerEl,
    tabListEl,
    stageEl,
  ]);

  function updateTabStates(): void {
    for (const [tabId, button] of tabButtons) {
      const isSelected = tabId === activeTab;
      button.classList.toggle('is-active', isSelected);
      button.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    }
  }

  function showMessage(text: string): void {
    canvasEl.hidden = true;
    messageEl.hidden = false;
    messageEl.textContent = text;
  }

  function getActivePlane(preview: PreviewState): Uint8ClampedArray<ArrayBuffer> | undefined {
    const data = preview.data;
    if (!data) {
      return undefined;
    }

    switch (activeTab) {
      case 'result':
        return data.planes.result;
      case 'R':
        return data.planes.R;
      case 'G':
        return data.planes.G;
      case 'B':
        return data.planes.B;
      case 'A':
        return data.planes.A;
    }
  }

  function renderPreview(preview: PreviewState): void {
    if (preview.status === 'empty') {
      showMessage('No preview');
      return;
    }

    if (preview.status === 'pending') {
      showMessage(`Preview pending\n${preview.message ?? ''}`);
      return;
    }

    const data = preview.data;
    if (!data) {
      showMessage('No preview');
      return;
    }

    const plane = getActivePlane(preview);
    if (!plane) {
      showMessage('Not available');
      return;
    }

    if (canvasEl.width !== data.width) {
      canvasEl.width = data.width;
    }
    if (canvasEl.height !== data.height) {
      canvasEl.height = data.height;
    }

    const ctx = canvasEl.getContext('2d');
    if (!ctx) {
      showMessage('Canvas 2D context is not available.');
      return;
    }

    const imageData = new ImageData(plane, data.width, data.height);
    ctx.putImageData(imageData, 0, 0);

    messageEl.hidden = true;
    canvasEl.hidden = false;
  }

  const unsubscribe = store.subscribe((state, prevState) => {
    if (state.preview === prevState.preview) {
      return;
    }

    renderPreview(state.preview);
  });

  renderPreview(store.getState().preview);

  return {
    element: rootEl,
    destroy(): void {
      unsubscribe();
      for (const { button, handler } of tabListeners) {
        button.removeEventListener('click', handler);
      }
      tabListeners.length = 0;
    },
  };
}
